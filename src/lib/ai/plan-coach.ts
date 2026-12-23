import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { Routine } from "@/engine/audit";
import { auditRoutine } from "@/engine/audit";
import {
  allowedExercises,
  fixedDays,
  lockedSlots,
  PHASES,
  repBand,
  validatePlan,
  type DraftPlan,
  type FixedDay,
  type GenerateContext,
} from "@/engine/generate";
import { LIBRARY } from "@/engine/library";
import { ageOn } from "@/engine/nutrition";
import { volumeTarget } from "@/engine/volume";
import { PLANNED_MUSCLES } from "@/engine/types";
import { splitFor } from "@/lib/coach";
import { lookupFor } from "@/lib/plan";
import type { UserData } from "@/lib/profile";

export const DEFAULT_MODEL = "claude-sonnet-5-5";
/** First try plus up to two fixes with the validator's errors fed back. */
export const MAX_ATTEMPTS = 3;

export interface PlanPreferences {
  keepDays: boolean;
  locked: string[];
  unavailable: string[];
}

const planSchema = z.object({
  summary: z.string().describe("2–4 plain sentences: the main changes and why."),
  sessions: z.array(
    z.object({
      name: z.string(),
      weekday: z.number().int(),
      exercises: z.array(
        z.object({
          exerciseId: z.string(),
          sets: z.array(z.number().int()).describe("Exactly 4 numbers: sets in weeks 1–2, 3–4, 5–8, 9–12."),
          repMin: z.number().int(),
          repMax: z.number().int(),
          reason: z.string().describe("Empty if unchanged from the routine; else one short sentence why."),
        }),
      ),
    }),
  ),
});

const SYSTEM = `You are the exercise-selection part of a strength-training app, working like a careful, evidence-based strength coach.
A deterministic rules engine owns the limits. You choose exercises from the given list and set sets and reps inside those limits. The app checks every number you return and sends back anything that breaks a rule.

Hard rules:
- Use exactly the given days, in the given order, with the same names and weekdays.
- Use only exercise ids from the "exercises" list. Never invent ids.
- Locked exercises must stay on their day.
- Sets: 4 whole numbers (weeks 1–2, 3–4, 5–8, 9–12), each 1–6, never decreasing, adding at most 2 over the block.
- Reps: inside each exercise's repBand, at least 2 wide for progression (e.g. 8–12). Timed holds use seconds.
- Weekly fractional sets per muscle (an exercise counts its weight per set: 1 prime mover, 0.5 assistant) must stay at or below max + 2; priority muscles must reach at least min - 1 and be trained on 2+ days.
- Keep each session within the person's session length.

How to coach:
- If there is a routine, it is the starting point: keep the person's exercises where they work and change only what improves the plan for their goal. Explain each change in one short sentence in "reason"; leave "reason" empty for anything unchanged.
- Aim every muscle at its target range when the days allow it, train muscles at least twice a week, and favour exercises the person already does over new ones.
- Respect injuries: avoid exercises that obviously load an injured area, and say so in the summary.
- No medical claims, no supplement advice, no talk about body weight or weight loss. Plain, friendly English.`;

export interface CoachResult {
  ok: true;
  plan: DraftPlan;
  attempts: number;
}
export interface CoachFailure {
  ok: false;
  reason: "no_key" | "invalid" | "refused" | "error" | "not_ready";
  errors?: string[];
}

export function contextFor(data: UserData, prefs: PlanPreferences): { ctx: GenerateContext; routine: Routine | null } | null {
  const p = data.profile;
  const split = splitFor(p);
  if (!split || !p.experience) return null;
  const owned = data.setup?.equipment.map((e) => e.equipmentId) ?? [];
  const routine = data.routine && data.routine.days.some((d) => d.exercises.length) ? data.routine : null;
  const lookup = lookupFor(data);
  const pool = allowedExercises(LIBRARY, data.customExercises, owned, prefs.unavailable);
  const splitDays: FixedDay[] = split.sessionNames.map((name, i) => ({ name, weekday: split.weekdays[i] })).filter((d) => d.weekday !== undefined);
  const locked = lockedSlots(routine, prefs.locked);
  const allowed = new Set([...pool.map((e) => e.id), ...locked.map((l) => l.exerciseId)]);
  return {
    routine,
    ctx: {
      experience: p.experience,
      priorityMuscles: p.priorityMuscles,
      sessionMinutes: p.sessionMinutes ?? 60,
      owned,
      lookup,
      allowed,
      days: fixedDays(routine, prefs.keepDays, splitDays),
      locked,
    },
  };
}

/** What Claude sees. No name, email or exact birth date. */
export function briefFor(data: UserData, ctx: GenerateContext, routine: Routine | null): string {
  const p = data.profile;
  const ex = [...ctx.allowed].map((id) => ctx.lookup(id)!).filter(Boolean);
  const audit = routine && p.experience
    ? auditRoutine(routine, { experience: p.experience, priorityMuscles: p.priorityMuscles, sessionMinutes: ctx.sessionMinutes, lookup: ctx.lookup })
    : null;
  return JSON.stringify({
    person: {
      experience: p.experience,
      goal: p.goal,
      sex: p.sex,
      age: p.birthDate ? ageOn(p.birthDate) : null,
      sessionMinutes: ctx.sessionMinutes,
      priorityMuscles: p.priorityMuscles,
      focus: p.focus,
      injuries: p.injuries || "none",
      trainsAt: data.setup?.kind ?? null,
    },
    days: ctx.days,
    locked: ctx.locked,
    routine: routine?.days.map((d) => ({
      name: d.name,
      weekday: d.weekday ?? null,
      exercises: d.exercises.map((e) => ({ id: e.exerciseId, sets: e.sets, reps: `${e.repMin}-${e.repMax}`, rir: e.rir ?? null })),
    })) ?? null,
    routineCheck: audit?.findings.filter((f) => f.severity === "warn") ?? [],
    weeklySetTargets: Object.fromEntries(
      PLANNED_MUSCLES.map((m) => [
        m,
        PHASES.map((ph) => volumeTarget(p.experience!, ph, p.priorityMuscles.includes(m))),
      ]),
    ),
    exercises: ex.map((e) => ({ id: e.id, name: e.name, muscles: e.muscles, compound: e.compound, repBand: repBand(e), timed: Boolean(e.timed) })),
  });
}

/**
 * Ask Claude for a plan, check it, and feed problems back (up to 3 tries in
 * all). Returns a plan that passed every rule, or a failure.
 */
export async function generatePlan(data: UserData, prefs: PlanPreferences): Promise<CoachResult | CoachFailure> {
  if (!process.env.ANTHROPIC_API_KEY) return { ok: false, reason: "no_key" };
  const built = contextFor(data, prefs);
  if (!built) return { ok: false, reason: "not_ready" };
  const { ctx, routine } = built;
  const client = new Anthropic({ timeout: 120_000, maxRetries: 1 });
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: briefFor(data, ctx, routine) }];
  let errors: string[] = [];
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let response;
    try {
      response = await client.messages.parse({
        model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
        max_tokens: 16000,
        system: SYSTEM,
        messages,
        output_config: { format: zodOutputFormat(planSchema), effort: "medium" },
      });
    } catch (e) {
      console.error("plan generation call failed", (e as Error).message);
      return { ok: false, reason: "error" };
    }
    if (response.stop_reason === "refusal") return { ok: false, reason: "refused" };
    const plan = response.parsed_output;
    if (!plan) {
      errors = ["The answer was not valid JSON for the schema."];
    } else {
      errors = validatePlan(plan, ctx);
      if (!errors.length) return { ok: true, plan, attempts: attempt };
    }
    messages.push({ role: "assistant", content: response.content.filter((b) => b.type === "text") });
    messages.push({ role: "user", content: `That plan breaks these rules. Fix all of them and return the whole plan again:\n- ${errors.join("\n- ")}` });
  }
  return { ok: false, reason: "invalid", errors };
}
