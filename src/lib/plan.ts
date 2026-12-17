import "server-only";
import { createClient } from "@/lib/supabase/server";
import { localDate, addDays, weekdayOf } from "@/engine/calendar";
import { LIBRARY_BY_ID } from "@/engine/library";
import { buildStarterPlan } from "@/engine/starter";
import { TEMPLATES } from "@/engine/templates";
import type { Exercise, SetsByPhase } from "@/engine/types";
import { splitFor } from "@/lib/coach";
import type { UserData } from "@/lib/profile";

export interface PlanExerciseRow {
  id: string;
  position: number;
  exerciseId: string;
  setsByPhase: SetsByPhase;
  repMin: number;
  repMax: number;
  restS: number;
  startLoad: number | null;
}
export interface PlanSessionRow {
  id: string;
  name: string;
  weekday: number;
  position: number;
  exercises: PlanExerciseRow[];
}
export interface ActivePlan {
  id: string;
  version: number;
  source: "ai" | "rules";
  basis: "template" | "routine" | "generated";
  blockStart: string;
  sessions: PlanSessionRow[];
}

export function lookupFor(data: UserData) {
  const custom = new Map(data.customExercises.map((c) => [c.id, c]));
  return (id: string): Exercise | undefined => custom.get(id) ?? LIBRARY_BY_ID[id];
}

/** Monday of the week containing `date` (blocks start on a Monday). */
function mondayOf(date: string) {
  return addDays(date, -((weekdayOf(date) + 6) % 7));
}

export async function loadActivePlan(): Promise<ActivePlan | null> {
  const supabase = await createClient();
  const { data: plan } = await supabase
    .from("plans")
    .select("id, version, source, basis, block_start, plan_sessions(id, name, weekday, position, plan_exercises(*))")
    .eq("status", "active")
    .maybeSingle();
  if (!plan) return null;
  type S = { id: string; name: string; weekday: number; position: number; plan_exercises: Record<string, unknown>[] };
  const sessions = ((plan.plan_sessions as S[]) ?? [])
    .map((s) => ({
      id: s.id,
      name: s.name,
      weekday: s.weekday,
      position: s.position,
      exercises: (s.plan_exercises ?? [])
        .map((e) => ({
          id: e.id as string,
          position: e.position as number,
          exerciseId: e.exercise_id as string,
          setsByPhase: (e.sets_by_phase as number[]).map(Number) as SetsByPhase,
          repMin: e.rep_min as number,
          repMax: e.rep_max as number,
          restS: e.rest_s as number,
          startLoad: e.start_load === null ? null : Number(e.start_load),
        }))
        .sort((a, b) => a.position - b.position),
    }))
    .sort((a, b) => a.position - b.position);
  return {
    id: plan.id,
    version: plan.version,
    source: plan.source,
    basis: plan.basis,
    blockStart: plan.block_start,
    sessions,
  };
}

/**
 * Build (or rebuild) the starter plan from the profile. A rebuild keeps the
 * current block's start date so week counting carries on. Only rules-based
 * plans are replaced; an accepted Claude plan (M6) is left alone.
 */
export async function buildAndSaveStarterPlan(data: UserData, opts: { rebuild: boolean }): Promise<void> {
  const supabase = await createClient();
  const uid = data.profile.id;
  const { data: current } = await supabase.from("plans").select("id, version, source, block_start").eq("status", "active").maybeSingle();
  if (current && (!opts.rebuild || current.source !== "rules")) return;

  const split = splitFor(data.profile);
  if (!split) return;
  const owned = data.setup?.equipment.map((e) => e.equipmentId) ?? [];
  const routine = data.routine && data.routine.days.length ? data.routine : null;
  const starter = buildStarterPlan({ split, routine, template: TEMPLATES[0], owned, lookup: lookupFor(data) });
  if (!starter.sessions.length) return;

  const today = localDate(new Date(), data.profile.timezone);
  const blockStart = current?.block_start ?? mondayOf(today);
  if (current) await supabase.from("plans").update({ status: "archived" }).eq("id", current.id);

  const { data: plan, error } = await supabase
    .from("plans")
    .insert({
      user_id: uid,
      version: (current?.version ?? 0) + 1,
      status: "active",
      source: "rules",
      basis: starter.basis,
      block_start: blockStart,
      accepted_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error || !plan) {
    // Put the previous plan back rather than leave the person with none.
    if (current) await supabase.from("plans").update({ status: "active" }).eq("id", current.id);
    throw error ?? new Error("plan_insert_failed");
  }

  for (const [i, s] of starter.sessions.entries()) {
    const { data: row, error: se } = await supabase
      .from("plan_sessions")
      .insert({ plan_id: plan.id, user_id: uid, name: s.name, weekday: s.weekday, position: i })
      .select("id")
      .single();
    if (se || !row) throw se ?? new Error("session_insert_failed");
    const { error: ee } = await supabase.from("plan_exercises").insert(
      s.exercises.map((e, j) => ({
        session_id: row.id,
        user_id: uid,
        position: j,
        exercise_id: e.exerciseId,
        sets_by_phase: e.sets,
        rep_min: e.repMin,
        rep_max: e.repMax,
        rest_s: e.restS,
        start_load: e.startLoad,
      })),
    );
    if (ee) throw ee;
  }
}
