/**
 * Plan generation rules (M6). Claude proposes a plan; these pure functions
 * decide what it may propose and check every number it returns. Nothing
 * Claude says can get past `validatePlan`.
 */
import type { Routine } from "./audit";
import { estimateMinutes } from "./duration";
import { canDo } from "./library";
import { defaultRepRest } from "./phases";
import { volumeTarget, weeklyFractionalSets, weeklyFrequency } from "./volume";
import type { Exercise, Experience, Muscle, Phase, PlannedSession, SetsByPhase } from "./types";
import { PLANNED_MUSCLES } from "./types";

export const PHASES: Phase[] = [0, 1, 2, 3];
export const MAX_SETS_PER_EXERCISE = 6;
export const MAX_EXERCISES_PER_SESSION = 10;

/** A day the plan must use: name and weekday are fixed. */
export interface FixedDay {
  name: string;
  weekday: number;
}

export interface GenerateContext {
  experience: Experience;
  priorityMuscles: Muscle[];
  sessionMinutes: number;
  owned: string[];
  lookup: (id: string) => Exercise | undefined;
  /** Exercise ids the person may use (library they can do + their custom ones). */
  allowed: Set<string>;
  /** The days, in order. The plan must have exactly these. */
  days: FixedDay[];
  /** Exercises that must stay, on the day(s) of the routine where they are. */
  locked: { exerciseId: string; day: string }[];
}

export interface DraftExercise {
  exerciseId: string;
  sets: number[]; // weeks 1–2, 3–4, 5–8, 9–12
  repMin: number;
  repMax: number;
  reason?: string;
}
export interface DraftSession {
  name: string;
  weekday: number;
  exercises: DraftExercise[];
}
export interface DraftPlan {
  summary: string;
  sessions: DraftSession[];
}

/** Reps a plan may prescribe for an exercise: the rules' range, with a little room. */
export function repBand(ex: Pick<Exercise, "compound" | "pattern" | "repRange" | "timed">): { min: number; max: number } {
  if (ex.timed && ex.repRange) return { min: ex.repRange[0], max: ex.repRange[1] };
  const r = defaultRepRest(ex);
  return { min: Math.max(3, r.repMin - 3), max: r.repMax + 5 };
}

/** The exercises someone can choose from: what their equipment allows, minus what they said isn't available. */
export function allowedExercises(
  library: Exercise[],
  custom: Exercise[],
  owned: string[],
  unavailable: string[],
): Exercise[] {
  const have = new Set(owned);
  const no = new Set(unavailable);
  return [...library.filter((e) => canDo(e, have)), ...custom].filter((e) => !no.has(e.id));
}

/** Fixed days: your routine's days when you keep them, else the split's sessions. */
export function fixedDays(routine: Routine | null, keepDays: boolean, split: FixedDay[]): FixedDay[] {
  if (keepDays && routine) {
    const days = routine.days.filter((d) => d.exercises.length && d.weekday !== null && d.weekday !== undefined);
    if (days.length) return days.map((d) => ({ name: d.name, weekday: d.weekday as number }));
  }
  return split;
}

/** Locked exercises with the routine days they sit on. */
export function lockedSlots(routine: Routine | null, lockedIds: string[]): { exerciseId: string; day: string }[] {
  if (!routine) return [];
  const ids = new Set(lockedIds);
  return routine.days.flatMap((d) => d.exercises.filter((e) => ids.has(e.exerciseId)).map((e) => ({ exerciseId: e.exerciseId, day: d.name })));
}

export function toPlanned(plan: DraftPlan): PlannedSession[] {
  return plan.sessions.map((s) => ({
    name: s.name,
    weekday: s.weekday,
    exercises: s.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets as SetsByPhase, repMin: e.repMin, repMax: e.repMax })),
  }));
}

/**
 * Every rule a generated plan must meet. Returns plain-English problems
 * (they are sent back to Claude to fix), or an empty list.
 */
export function validatePlan(plan: DraftPlan, ctx: GenerateContext): string[] {
  const errors: string[] = [];
  const name = (id: string) => ctx.lookup(id)?.name ?? id;

  // Days are fixed.
  if (plan.sessions.length !== ctx.days.length) {
    errors.push(`The plan must have exactly ${ctx.days.length} sessions: ${ctx.days.map((d) => `${d.name} (weekday ${d.weekday})`).join(", ")}.`);
  }
  ctx.days.forEach((d, i) => {
    const s = plan.sessions[i];
    if (s && (s.name !== d.name || s.weekday !== d.weekday)) {
      errors.push(`Session ${i + 1} must be "${d.name}" on weekday ${d.weekday}, not "${s.name}" on weekday ${s.weekday}.`);
    }
  });

  // Exercises, sets and reps.
  for (const s of plan.sessions) {
    if (s.exercises.length < 2 || s.exercises.length > MAX_EXERCISES_PER_SESSION) {
      errors.push(`"${s.name}" needs 2 to ${MAX_EXERCISES_PER_SESSION} exercises (has ${s.exercises.length}).`);
    }
    const seen = new Set<string>();
    for (const e of s.exercises) {
      const ex = ctx.lookup(e.exerciseId);
      if (!ex || !ctx.allowed.has(e.exerciseId)) {
        errors.push(`"${e.exerciseId}" in "${s.name}" is not an allowed exercise id. Use only ids from the list.`);
        continue;
      }
      if (seen.has(e.exerciseId)) errors.push(`${ex.name} appears twice in "${s.name}".`);
      seen.add(e.exerciseId);
      if (e.sets.length !== 4 || e.sets.some((n) => !Number.isInteger(n) || n < 1 || n > MAX_SETS_PER_EXERCISE)) {
        errors.push(`${ex.name} in "${s.name}": sets must be 4 whole numbers from 1 to ${MAX_SETS_PER_EXERCISE} (weeks 1–2, 3–4, 5–8, 9–12).`);
      } else {
        if (e.sets.some((n, i) => i > 0 && n < e.sets[i - 1])) errors.push(`${ex.name} in "${s.name}": sets must not go down across the block.`);
        if (e.sets[3] - e.sets[0] > 2) errors.push(`${ex.name} in "${s.name}": add at most 2 sets from week 1 to week 12.`);
      }
      const band = repBand(ex);
      if (!Number.isInteger(e.repMin) || !Number.isInteger(e.repMax) || e.repMin > e.repMax || e.repMin < band.min || e.repMax > band.max) {
        errors.push(`${ex.name} in "${s.name}": reps must be whole numbers within ${band.min}–${band.max}${ex.timed ? " seconds" : ""}.`);
      } else if (!ex.timed && e.repMax - e.repMin < 2) {
        errors.push(`${ex.name} in "${s.name}": give a rep range at least 2 wide (e.g. 8–12) so progression works.`);
      }
    }
  }

  // Locked exercises stay on their day.
  for (const l of ctx.locked) {
    const s = plan.sessions.find((x) => x.name === l.day);
    if (!s?.exercises.some((e) => e.exerciseId === l.exerciseId)) {
      errors.push(`${name(l.exerciseId)} is locked by the person and must stay in "${l.day}".`);
    }
  }
  if (errors.length) return errors;

  // Weekly volume, every phase. Hard limits: priority muscles inside their
  // range (trained on 2+ days), and no muscle far above its maximum. Other
  // muscles' targets are guidance (see volumeNotes), as in the spec's templates.
  const sessions = toPlanned(plan);
  for (const phase of PHASES) {
    const sets = weeklyFractionalSets(sessions, phase, ctx.lookup);
    const freq = weeklyFrequency(sessions, phase, ctx.lookup);
    for (const m of PLANNED_MUSCLES) {
      const priority = ctx.priorityMuscles.includes(m);
      const t = volumeTarget(ctx.experience, phase, priority);
      const v = Math.round((sets[m] ?? 0) * 10) / 10;
      const weeks = ["1–2", "3–4", "5–8", "9–12"][phase];
      if (v > t.max + 2) errors.push(`Weeks ${weeks}: ${m} gets ${v} weekly sets; the most allowed is ${t.max + 2}.`);
      if (priority && v < t.min - 1) errors.push(`Weeks ${weeks}: ${m} is a priority muscle and needs at least ${t.min - 1} weekly sets (has ${v}).`);
      if (priority && phase === 2 && (freq[m] ?? 0) < 2) errors.push(`${m} is a priority muscle: train it on at least 2 days a week (now ${freq[m] ?? 0}).`);
    }
  }

  // Session length at the block's peak.
  for (const s of plan.sessions) {
    const minutes = estimateMinutes(
      s.exercises.map((e) => ({ exercise: ctx.lookup(e.exerciseId)!, sets: e.sets[3] })),
    );
    if (minutes > ctx.sessionMinutes + 10) {
      errors.push(`"${s.name}" would take about ${minutes} min in weeks 9–12; the limit is ${ctx.sessionMinutes + 10}. Use fewer sets or exercises.`);
    }
  }
  return errors;
}

export type ChangeKind = "kept" | "changed" | "added" | "removed";

export interface PlanChange {
  day: string;
  kind: ChangeKind;
  exerciseId: string;
  /** What it was in the routine (changed/removed). */
  before?: { sets: number; repMin: number; repMax: number };
  /** What it is now (kept/changed/added): weeks 1–2 numbers. */
  after?: { sets: number; repMin: number; repMax: number };
  reason?: string;
  /** Not in the routine at all: ask if the gym has it. */
  newToYou?: boolean;
}

/** What changed from the routine, day by day, computed here (not trusted from Claude). */
export function diffFromRoutine(routine: Routine | null, plan: DraftPlan): PlanChange[] {
  const inRoutine = new Set(routine?.days.flatMap((d) => d.exercises.map((e) => e.exerciseId)) ?? []);
  const out: PlanChange[] = [];
  for (const s of plan.sessions) {
    const before = routine?.days.find((d) => d.name === s.name)?.exercises ?? [];
    for (const e of s.exercises) {
      const b = before.find((x) => x.exerciseId === e.exerciseId);
      const after = { sets: e.sets[0], repMin: e.repMin, repMax: e.repMax };
      if (!b) {
        out.push({ day: s.name, kind: "added", exerciseId: e.exerciseId, after, reason: e.reason, newToYou: routine ? !inRoutine.has(e.exerciseId) : false });
      } else if (b.sets !== after.sets || b.repMin !== e.repMin || b.repMax !== e.repMax) {
        out.push({ day: s.name, kind: "changed", exerciseId: e.exerciseId, before: { sets: b.sets, repMin: b.repMin, repMax: b.repMax }, after, reason: e.reason });
      } else {
        out.push({ day: s.name, kind: "kept", exerciseId: e.exerciseId, after, reason: e.reason });
      }
    }
    for (const b of before) {
      if (!s.exercises.some((e) => e.exerciseId === b.exerciseId)) {
        out.push({ day: s.name, kind: "removed", exerciseId: b.exerciseId, before: { sets: b.sets, repMin: b.repMin, repMax: b.repMax } });
      }
    }
  }
  return out;
}

/**
 * "Not at my gym": put the first doable swap in its place (same sets and
 * reps, adjusted to the swap's rep band). Returns null when there's none.
 */
export function swapUnavailable(plan: DraftPlan, exerciseId: string, ctx: Pick<GenerateContext, "lookup" | "allowed">): DraftPlan | null {
  const ex = ctx.lookup(exerciseId);
  if (!ex) return null;
  let changed = false;
  const sessions = plan.sessions.map((s) => {
    const i = s.exercises.findIndex((e) => e.exerciseId === exerciseId);
    if (i < 0) return s;
    const alt = ex.swaps.map((id) => ctx.lookup(id)).find((a) => a && ctx.allowed.has(a.id) && !s.exercises.some((e) => e.exerciseId === a.id));
    if (!alt) return s;
    const band = repBand(alt);
    const old = s.exercises[i];
    const repMin = Math.min(Math.max(old.repMin, band.min), band.max);
    const repMax = Math.max(Math.min(old.repMax, band.max), Math.min(repMin + 2, band.max));
    changed = true;
    const exercises = [...s.exercises];
    exercises[i] = { ...old, exerciseId: alt.id, repMin, repMax, reason: old.reason };
    return { ...s, exercises };
  });
  if (!changed || sessions.some((s) => s.exercises.some((e) => e.exerciseId === exerciseId))) return null;
  return { ...plan, sessions };
}

/** Soft targets the plan misses (shown as advice, and given to Claude as guidance). */
export function volumeNotes(plan: DraftPlan, ctx: Pick<GenerateContext, "experience" | "priorityMuscles" | "lookup">): { muscle: Muscle; sets: number; min: number }[] {
  const sets = weeklyFractionalSets(toPlanned(plan), 2, ctx.lookup);
  return PLANNED_MUSCLES.filter((m) => !ctx.priorityMuscles.includes(m))
    .map((m) => ({ muscle: m, sets: Math.round((sets[m] ?? 0) * 10) / 10, min: volumeTarget(ctx.experience, 2, false).min }))
    .filter((n) => n.sets < n.min);
}
