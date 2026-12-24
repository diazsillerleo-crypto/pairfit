"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { LIBRARY } from "@/engine/library";
import { importProblems, parseRoutineText, type ParsedDay } from "@/engine/routine-text";
import { readRoutineWithCoach } from "@/lib/ai/routine-reader";
import { adoptRoutinePlan, DAILY_PLAN_LIMIT, logAiCall, plansToday } from "@/lib/coach-store";
import { lookupFor } from "@/lib/plan";
import { loadUserData } from "@/lib/profile";

export type ReadError = "empty" | "not_signed_in" | "nothing_found" | "limit" | "no_key" | "refused" | "error";
export type ReadResult = { ok: true; days: ParsedDay[]; by: "app" | "coach" } | { ok: false; error: ReadError };

const textSchema = z.object({ text: z.string().max(20_000), coach: z.boolean().default(false) });

/**
 * Read the pasted routine. The app reads tables and lists itself (free,
 * exact); the coach is asked only when the app can't place everything, or
 * when you tap "Ask the coach to read it".
 */
export async function readRoutine(input: unknown): Promise<ReadResult> {
  const p = textSchema.safeParse(input);
  if (!p.success || !p.data.text.trim()) return { ok: false, error: "empty" };
  const data = await loadUserData();
  if (!data) return { ok: false, error: "not_signed_in" };
  const pool = [...data.customExercises, ...LIBRARY];
  const mine = parseRoutineText(p.data.text, pool);
  if (!p.data.coach && mine.length && importProblems(mine).length === 0) return { ok: true, days: mine, by: "app" };
  if (!process.env.ANTHROPIC_API_KEY) return mine.length ? { ok: true, days: mine, by: "app" } : { ok: false, error: "no_key" };
  if ((await plansToday(data.profile.timezone, "routine_text")) >= DAILY_PLAN_LIMIT) {
    return mine.length ? { ok: true, days: mine, by: "app" } : { ok: false, error: "limit" };
  }
  const r = await readRoutineWithCoach(p.data.text, pool);
  await logAiCall(data.profile.id, r.ok, "routine_text");
  if (!r.ok) return mine.length ? { ok: true, days: mine, by: "app" } : { ok: false, error: r.reason };
  if (!r.days.length) return mine.length ? { ok: true, days: mine, by: "app" } : { ok: false, error: "nothing_found" };
  return { ok: true, days: r.days, by: "coach" };
}

const exercise = z.object({
  exerciseId: z.string().min(2).max(80),
  sets: z.number().int().min(1).max(10),
  repMin: z.number().int().min(1).max(180),
  repMax: z.number().int().min(1).max(180),
}).refine((e) => e.repMax >= e.repMin);
const saveSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  days: z
    .array(z.object({ name: z.string().trim().min(1).max(30), weekday: z.number().int().min(0).max(6), exercises: z.array(exercise).min(1).max(15) }))
    .min(1)
    .max(7)
    .refine((d) => new Set(d.map((x) => x.weekday)).size === d.length, { message: "duplicate_weekday" }),
});

export type SaveError = "invalid" | "unknown_exercise" | "not_signed_in" | "error";

/** One tap: this routine, exactly as shown, becomes your routine and your plan. */
export async function saveRoutinePlan(input: unknown): Promise<{ ok: true } | { ok: false; error: SaveError }> {
  const p = saveSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "invalid" };
  const data = await loadUserData();
  if (!data) return { ok: false, error: "not_signed_in" };
  const lookup = lookupFor(data);
  if (p.data.days.some((d) => d.exercises.some((e) => !lookup(e.exerciseId)))) return { ok: false, error: "unknown_exercise" };
  const ok = await adoptRoutinePlan(data, p.data.days, p.data.startDate, lookup);
  revalidatePath("/", "layout");
  return ok ? { ok: true } : { ok: false, error: "error" };
}
