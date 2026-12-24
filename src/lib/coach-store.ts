import "server-only";
import { addDays, localDate, weekdayOf } from "@/engine/calendar";
import type { DraftPlan, PlanChange } from "@/engine/generate";
import { defaultRepRest } from "@/engine/phases";
import type { Exercise } from "@/engine/types";
import type { PlanPreferences } from "@/lib/ai/plan-coach";
import { createClient } from "@/lib/supabase/server";
import type { UserData } from "@/lib/profile";

/** Plan generations per person per day (cost guardrail). */
export const DAILY_PLAN_LIMIT = 5;

type AiKind = "plan" | "routine_text";

export type StoredChange = PlanChange & { confirmed?: boolean };

export interface Draft {
  id: string;
  summary: string;
  changes: StoredChange[];
  plan: DraftPlan;
}

export async function loadPreferences(): Promise<PlanPreferences> {
  const supabase = await createClient();
  const { data } = await supabase.from("plan_preferences").select("keep_days, locked_exercises, unavailable_exercises").maybeSingle();
  return {
    keepDays: data?.keep_days ?? true,
    locked: data?.locked_exercises ?? [],
    unavailable: data?.unavailable_exercises ?? [],
  };
}

export async function savePreferences(uid: string, p: PlanPreferences): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase.from("plan_preferences").upsert(
    {
      user_id: uid,
      keep_days: p.keepDays,
      locked_exercises: [...new Set(p.locked)],
      unavailable_exercises: [...new Set(p.unavailable)],
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  return !error;
}

/** How many plan generations were started today (the person's local day). */
export async function plansToday(timeZone: string, kind: AiKind = "plan"): Promise<number> {
  const supabase = await createClient();
  const since = new Date(Date.now() - 36 * 3600_000).toISOString();
  const { data } = await supabase.from("ai_calls").select("created_at").eq("kind", kind).gte("created_at", since);
  const today = localDate(new Date(), timeZone);
  return (data ?? []).filter((r) => localDate(new Date(r.created_at), timeZone) === today).length;
}

export async function logAiCall(uid: string, ok: boolean, kind: AiKind = "plan") {
  const supabase = await createClient();
  await supabase.from("ai_calls").insert({ user_id: uid, kind, ok });
}

export async function loadDraft(): Promise<Draft | null> {
  const supabase = await createClient();
  const { data: plan } = await supabase
    .from("plans")
    .select("id, summary, changes, plan_sessions(name, weekday, position, plan_exercises(position, exercise_id, sets_by_phase, rep_min, rep_max, note))")
    .eq("status", "draft")
    .maybeSingle();
  if (!plan) return null;
  type E = { position: number; exercise_id: string; sets_by_phase: number[]; rep_min: number; rep_max: number; note: string | null };
  type S = { name: string; weekday: number; position: number; plan_exercises: E[] };
  const sessions = ((plan.plan_sessions as S[]) ?? [])
    .sort((a, b) => a.position - b.position)
    .map((s) => ({
      name: s.name,
      weekday: s.weekday,
      exercises: (s.plan_exercises ?? [])
        .sort((a, b) => a.position - b.position)
        .map((e) => ({
          exerciseId: e.exercise_id,
          sets: e.sets_by_phase.map(Number),
          repMin: e.rep_min,
          repMax: e.rep_max,
          reason: e.note ?? "",
        })),
    }));
  return { id: plan.id, summary: plan.summary ?? "", changes: (plan.changes as StoredChange[]) ?? [], plan: { summary: plan.summary ?? "", sessions } };
}

const restFor = (ex: Exercise | undefined) => {
  if (!ex) return 90;
  const r = defaultRepRest(ex);
  return Math.round((r.restMinS + r.restMaxS) / 2 / 15) * 15;
};

/** Replace the draft (one per person) with this plan. */
export async function saveDraft(
  data: UserData,
  plan: DraftPlan,
  changes: StoredChange[],
  lookup: (id: string) => Exercise | undefined,
): Promise<void> {
  const supabase = await createClient();
  const uid = data.profile.id;
  await supabase.from("plans").delete().eq("user_id", uid).eq("status", "draft");
  // Starting loads carry over from the routine for exercises you already do.
  const loads = new Map<string, number>();
  for (const d of data.routine?.days ?? []) for (const e of d.exercises) if (e.load != null) loads.set(e.exerciseId, e.load);
  const { data: active } = await supabase.from("plans").select("version").eq("status", "active").maybeSingle();
  const { data: row, error } = await supabase
    .from("plans")
    .insert({
      user_id: uid,
      version: (active?.version ?? 0) + 1,
      status: "draft",
      source: "ai",
      basis: "generated",
      block_start: localDate(new Date(), data.profile.timezone),
      summary: plan.summary.slice(0, 2000),
      changes,
    })
    .select("id")
    .single();
  if (error || !row) throw error ?? new Error("draft_insert_failed");
  await insertSessions(uid, row.id, plan.sessions, loads, lookup);
}

type SessionIn = { name: string; weekday: number; exercises: { exerciseId: string; sets: number[]; repMin: number; repMax: number; reason?: string }[] };

async function insertSessions(
  uid: string,
  planId: string,
  sessions: SessionIn[],
  loads: Map<string, number>,
  lookup: (id: string) => Exercise | undefined,
) {
  const supabase = await createClient();
  for (const [i, s] of sessions.entries()) {
    const { data: srow, error: se } = await supabase
      .from("plan_sessions")
      .insert({ plan_id: planId, user_id: uid, name: s.name, weekday: s.weekday, position: i })
      .select("id")
      .single();
    if (se || !srow) throw se ?? new Error("session_insert_failed");
    const { error: ee } = await supabase.from("plan_exercises").insert(
      s.exercises.map((e, j) => ({
        session_id: srow.id,
        user_id: uid,
        position: j,
        exercise_id: e.exerciseId,
        sets_by_phase: e.sets,
        rep_min: e.repMin,
        rep_max: e.repMax,
        rest_s: restFor(lookup(e.exerciseId)),
        start_load: loads.get(e.exerciseId) ?? null,
        note: e.reason ? e.reason.slice(0, 300) : null,
      })),
    );
    if (ee) throw ee;
  }
}

export async function updateDraftChanges(draftId: string, changes: StoredChange[]) {
  const supabase = await createClient();
  await supabase.from("plans").update({ changes }).eq("id", draftId).eq("status", "draft");
}

const mondayOf = (date: string) => addDays(date, -((weekdayOf(date) + 6) % 7));

/**
 * Your own routine, exactly as written, becomes your routine and your plan:
 * same days, exercises, sets and reps in every week of a new 12-week block
 * that starts on the Monday of the week you begin. Loads you already logged
 * in your routine carry over.
 */
export async function adoptRoutinePlan(
  data: UserData,
  days: { name: string; weekday: number; exercises: { exerciseId: string; sets: number; repMin: number; repMax: number }[] }[],
  startDate: string,
  lookup: (id: string) => Exercise | undefined,
): Promise<boolean> {
  const supabase = await createClient();
  const uid = data.profile.id;
  const loads = new Map<string, number>();
  for (const d of data.routine?.days ?? []) for (const e of d.exercises) if (e.load != null) loads.set(e.exerciseId, e.load);
  const sorted = [...days].sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7));
  const r = await supabase.from("baseline_routines").upsert({
    user_id: uid,
    source: "pasted",
    mode: "keep_as_is",
    body: {
      days: sorted.map((d) => ({
        name: d.name,
        weekday: d.weekday,
        exercises: d.exercises.map((e) => ({ ...e, rir: null, load: loads.get(e.exerciseId) ?? null })),
      })),
    },
    updated_at: new Date().toISOString(),
  });
  if (r.error) return false;
  const { data: current } = await supabase.from("plans").select("id, version").eq("status", "active").maybeSingle();
  const { data: last } = await supabase.from("plans").select("version").order("version", { ascending: false }).limit(1).maybeSingle();
  // Built aside first (archived), so a failure halfway never leaves you without a plan.
  const { data: row, error } = await supabase
    .from("plans")
    .insert({
      user_id: uid,
      version: Math.max(current?.version ?? 0, last?.version ?? 0) + 1,
      status: "archived",
      source: "rules",
      basis: "routine",
      block_start: mondayOf(startDate),
      summary: null,
      changes: [],
    })
    .select("id")
    .single();
  if (error || !row) return false;
  try {
    await insertSessions(
      uid,
      row.id,
      sorted.map((d) => ({ ...d, exercises: d.exercises.map((e) => ({ ...e, sets: [e.sets, e.sets, e.sets, e.sets] })) })),
      loads,
      lookup,
    );
  } catch {
    await supabase.from("plans").delete().eq("id", row.id);
    return false;
  }
  if (current) {
    const a = await supabase.from("plans").update({ status: "archived" }).eq("id", current.id);
    if (a.error) return false;
  }
  const act = await supabase.from("plans").update({ status: "active", accepted_at: new Date().toISOString() }).eq("id", row.id);
  if (act.error) {
    if (current) await supabase.from("plans").update({ status: "active" }).eq("id", current.id);
    return false;
  }
  return true;
}

/** Accept: the draft becomes the active plan and a new 12-week block starts this Monday. */
export async function acceptDraft(draftId: string, timeZone: string): Promise<boolean> {
  const supabase = await createClient();
  const today = localDate(new Date(), timeZone);
  const monday = addDays(today, -((weekdayOf(today) + 6) % 7));
  const { data: current } = await supabase.from("plans").select("id").eq("status", "active").maybeSingle();
  if (current) {
    const { error } = await supabase.from("plans").update({ status: "archived" }).eq("id", current.id);
    if (error) return false;
  }
  const { error } = await supabase
    .from("plans")
    .update({ status: "active", block_start: monday, accepted_at: new Date().toISOString() })
    .eq("id", draftId)
    .eq("status", "draft");
  if (error && current) await supabase.from("plans").update({ status: "active" }).eq("id", current.id);
  return !error;
}

export async function discardDraft(uid: string) {
  const supabase = await createClient();
  await supabase.from("plans").delete().eq("user_id", uid).eq("status", "draft");
}
