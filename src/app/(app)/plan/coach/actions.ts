"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { diffFromRoutine, swapUnavailable, validatePlan } from "@/engine/generate";
import { contextFor, generatePlan } from "@/lib/ai/plan-coach";
import {
  acceptDraft,
  DAILY_PLAN_LIMIT,
  discardDraft,
  loadDraft,
  loadPreferences,
  logAiCall,
  plansToday,
  saveDraft,
  savePreferences,
  updateDraftChanges,
  type StoredChange,
} from "@/lib/coach-store";
import { lookupFor } from "@/lib/plan";
import { loadUserData } from "@/lib/profile";

export type GenerateError = "no_key" | "invalid" | "refused" | "error" | "not_ready" | "limit" | "not_signed_in";
type Result<E extends string = string> = { ok: true } | { ok: false; error: E; detail?: string[] };

const genSchema = z.object({ keepDays: z.boolean(), locked: z.array(z.string().max(80)).max(30) });

/** Ask the coach for a plan. The result is saved as a draft to review; nothing changes until you accept. */
export async function generateDraft(input: unknown): Promise<Result<GenerateError>> {
  const p = genSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "error" };
  const data = await loadUserData();
  if (!data) return { ok: false, error: "not_signed_in" };
  const prefs = { ...(await loadPreferences()), keepDays: p.data.keepDays, locked: p.data.locked };
  await savePreferences(data.profile.id, prefs);
  if (!process.env.ANTHROPIC_API_KEY) return { ok: false, error: "no_key" };
  if ((await plansToday(data.profile.timezone)) >= DAILY_PLAN_LIMIT) return { ok: false, error: "limit" };

  const r = await generatePlan(data, prefs);
  await logAiCall(data.profile.id, r.ok);
  if (!r.ok) return { ok: false, error: r.reason, detail: r.errors };
  const built = contextFor(data, prefs)!;
  const changes: StoredChange[] = diffFromRoutine(built.routine, r.plan);
  // Only a gym needs asking; a home setup's equipment list is exact.
  if (data.setup?.kind !== "commercial_gym") for (const c of changes) if (c.newToYou) c.confirmed = true;
  await saveDraft(data, r.plan, changes, lookupFor(data));
  revalidatePath("/plan");
  return { ok: true };
}

const gymSchema = z.object({ exerciseId: z.string().max(80), has: z.boolean() });

export type GymAnswerError = "no_draft" | "no_swap" | "breaks_rules" | "not_signed_in" | "error";

/**
 * "Is this at your gym?" Yes confirms it. No remembers that, and puts its
 * closest alternative in its place (which is asked about in turn).
 */
export async function answerGym(input: unknown): Promise<Result<GymAnswerError>> {
  const p = gymSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "error" };
  const data = await loadUserData();
  if (!data) return { ok: false, error: "not_signed_in" };
  const draft = await loadDraft();
  if (!draft) return { ok: false, error: "no_draft" };
  const { exerciseId, has } = p.data;

  if (has) {
    const changes = draft.changes.map((c) => (c.exerciseId === exerciseId ? { ...c, confirmed: true } : c));
    await updateDraftChanges(draft.id, changes);
    revalidatePath("/plan");
    return { ok: true };
  }

  const prefs = await loadPreferences();
  prefs.unavailable = [...prefs.unavailable, exerciseId];
  await savePreferences(data.profile.id, prefs);
  const built = contextFor(data, prefs);
  if (!built) return { ok: false, error: "error" };
  const swapped = swapUnavailable(draft.plan, exerciseId, built.ctx);
  if (!swapped) return { ok: false, error: "no_swap" };
  const problems = validatePlan(swapped, built.ctx);
  if (problems.length) return { ok: false, error: "breaks_rules", detail: problems };

  // Recompute what changed; keep earlier "yes" answers.
  const yes = new Set(draft.changes.filter((c) => c.confirmed).map((c) => c.exerciseId));
  const changes: StoredChange[] = diffFromRoutine(built.routine, swapped).map((c) => (yes.has(c.exerciseId) ? { ...c, confirmed: true } : c));
  const swapInto = swapped.sessions.flatMap((s) => s.exercises).find((e) => !draft.plan.sessions.some((d) => d.exercises.some((x) => x.exerciseId === e.exerciseId)));
  if (swapInto) {
    for (const c of changes) if (c.exerciseId === swapInto.exerciseId && !c.reason) c.reason = `In place of ${built.ctx.lookup(exerciseId)?.name ?? exerciseId}, which your gym doesn't have.`;
  }
  await saveDraft(data, { ...swapped, summary: draft.summary }, changes, lookupFor(data));
  revalidatePath("/plan");
  return { ok: true };
}

export type AcceptError = "no_draft" | "unanswered" | "not_signed_in" | "error";

export async function acceptPlan(): Promise<Result<AcceptError>> {
  const data = await loadUserData();
  if (!data) return { ok: false, error: "not_signed_in" };
  const draft = await loadDraft();
  if (!draft) return { ok: false, error: "no_draft" };
  if (draft.changes.some((c) => c.newToYou && !c.confirmed)) return { ok: false, error: "unanswered" };
  const ok = await acceptDraft(draft.id, data.profile.timezone);
  revalidatePath("/", "layout");
  return ok ? { ok: true } : { ok: false, error: "error" };
}

export async function discardPlan(): Promise<Result> {
  const data = await loadUserData();
  if (!data) return { ok: false, error: "not_signed_in" };
  await discardDraft(data.profile.id);
  revalidatePath("/plan");
  return { ok: true };
}
