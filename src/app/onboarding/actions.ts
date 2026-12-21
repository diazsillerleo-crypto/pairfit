"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  basicsSchema,
  customExerciseSchema,
  dietSchema,
  goalsSchema,
  routineSchema,
  scheduleSchema,
  setupSchema,
  trainingSchema,
} from "@/lib/onboarding-schemas";
import { allowedGoals } from "@/engine/nutrition";
import { loadUserData, mapCustomExercise } from "@/lib/profile";
import { buildAndSaveStarterPlan } from "@/lib/plan";
import type { Exercise } from "@/engine/types";

export type ActionResult = { ok: true } | { ok: false; error: string };

async function session() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub as string | undefined;
  if (!uid) throw new Error("not_signed_in");
  return { supabase, uid };
}

async function bumpStep(step: number) {
  const { supabase, uid } = await session();
  // Only move forward; editing an earlier step later doesn't reset progress.
  const { data } = await supabase.from("profiles").select("onboarding_step").eq("id", uid).single();
  if ((data?.onboarding_step ?? 0) < step) {
    await supabase.from("profiles").update({ onboarding_step: step }).eq("id", uid);
  }
}

function fail(error: unknown): ActionResult {
  const msg = error && typeof error === "object" && "message" in error ? String(error.message) : "generic";
  return { ok: false, error: msg };
}

export async function saveBasics(input: unknown): Promise<ActionResult> {
  const p = basicsSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "invalid" };
  const { supabase, uid } = await session();
  const today = new Date().toISOString().slice(0, 10);
  const w = await supabase.from("body_metrics").upsert({ user_id: uid, measured_on: today, weight_kg: p.data.weightKg }, { onConflict: "user_id,measured_on" });
  if (w.error) return fail(w.error);
  const r = await supabase
    .from("profiles")
    .update({ display_name: p.data.displayName, sex: p.data.sex, birth_date: p.data.birthDate, height_cm: p.data.heightCm })
    .eq("id", uid);
  if (r.error) return fail(r.error);
  await bumpStep(1);
  return { ok: true };
}

export async function saveTraining(input: unknown): Promise<ActionResult> {
  const p = trainingSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "invalid" };
  const { supabase, uid } = await session();
  const r = await supabase
    .from("profiles")
    .update({ experience: p.data.experience, activity_level: p.data.activityLevel, injuries: p.data.injuries })
    .eq("id", uid);
  if (r.error) return fail(r.error);
  await bumpStep(2);
  return { ok: true };
}

export async function saveSchedule(input: unknown): Promise<ActionResult> {
  const p = scheduleSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "invalid" };
  const { supabase, uid } = await session();
  const days = [...new Set(p.data.trainingWeekdays)].sort();
  const r = await supabase
    .from("profiles")
    .update({ training_weekdays: days, max_sessions: p.data.maxSessions, session_minutes: p.data.sessionMinutes })
    .eq("id", uid);
  if (r.error) return fail(r.error);
  await bumpStep(3);
  return { ok: true };
}

export async function saveGoals(input: unknown): Promise<ActionResult> {
  const p = goalsSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "invalid" };
  const { supabase, uid } = await session();
  // Guardrail in code (the database enforces it too).
  const [{ data: prof }, { data: w }] = await Promise.all([
    supabase.from("profiles").select("height_cm").eq("id", uid).single(),
    supabase.from("body_metrics").select("weight_kg").eq("user_id", uid).not("weight_kg", "is", null).order("measured_on", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (prof?.height_cm && w?.weight_kg && !allowedGoals(Number(w.weight_kg), Number(prof.height_cm)).includes(p.data.goal)) {
    return { ok: false, error: "fat_loss_blocked_low_bmi" };
  }
  const r = await supabase
    .from("profiles")
    .update({ goal: p.data.goal, focus: p.data.focus, priority_muscles: p.data.priorityMuscles })
    .eq("id", uid);
  if (r.error) return fail(r.error);
  await bumpStep(4);
  return { ok: true };
}

export async function saveSetup(input: unknown): Promise<ActionResult> {
  const p = setupSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "invalid" };
  const { supabase, uid } = await session();

  const existing = await supabase.from("training_setups").select("id").eq("is_primary", true).maybeSingle();
  let setupId = existing.data?.id as string | undefined;
  const details = p.data.speediance ? { speediance: p.data.speediance } : {};
  if (setupId) {
    const u = await supabase.from("training_setups").update({ kind: p.data.kind, details }).eq("id", setupId);
    if (u.error) return fail(u.error);
  } else {
    const ins = await supabase.from("training_setups").insert({ user_id: uid, kind: p.data.kind, details, is_primary: true }).select("id").single();
    if (ins.error) return fail(ins.error);
    setupId = ins.data.id as string;
  }

  // Replace the equipment list for this setup.
  const del = await supabase.from("user_equipment").delete().eq("setup_id", setupId);
  if (del.error) return fail(del.error);
  if (p.data.equipment.length) {
    const rows = p.data.equipment.map((e) => ({
      user_id: uid,
      setup_id: setupId,
      equipment_id: e.equipmentId,
      unit: e.unit,
      load_mode: e.loadMode,
      min_load: e.minLoad,
      step: e.step,
      max_load: e.maxLoad,
    }));
    const ins = await supabase.from("user_equipment").insert(rows);
    if (ins.error) return fail(ins.error);
  }
  await bumpStep(5);
  return { ok: true };
}

export async function saveRoutine(input: unknown): Promise<ActionResult> {
  const p = routineSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "invalid" };
  const { supabase, uid } = await session();
  if (!p.data.hasRoutine || p.data.days.length === 0) {
    const d = await supabase.from("baseline_routines").delete().eq("user_id", uid);
    if (d.error) return fail(d.error);
  } else {
    const r = await supabase
      .from("baseline_routines")
      .upsert({ user_id: uid, source: "manual", mode: "baseline", body: { days: p.data.days } });
    if (r.error) return fail(r.error);
  }
  await bumpStep(6);
  return { ok: true };
}

export async function createCustomExercise(input: unknown): Promise<{ ok: true; exercise: Exercise } | { ok: false; error: string }> {
  const p = customExerciseSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "invalid" };
  const { supabase, uid } = await session();
  const muscles: Record<string, number> = { [p.data.primary]: 1 };
  for (const m of p.data.secondary) if (m !== p.data.primary) muscles[m] = 0.5;
  const r = await supabase
    .from("user_exercises")
    .insert({ user_id: uid, name: p.data.name, compound: p.data.compound, equipment_id: p.data.equipmentId, muscles })
    .select("*")
    .single();
  if (r.error) return { ok: false, error: r.error.message };
  return { ok: true, exercise: mapCustomExercise(r.data) };
}

export async function saveDiet(input: unknown): Promise<ActionResult> {
  const p = dietSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "invalid" };
  const { supabase, uid } = await session();
  const r = await supabase
    .from("profiles")
    .update({
      diet_pattern: p.data.dietPattern,
      diet_restrictions: p.data.dietRestrictions,
      diet_notes: p.data.dietNotes,
      works_with_clinician: p.data.worksWithClinician,
      dietitian_kcal: p.data.dietitianKcal,
    })
    .eq("id", uid);
  if (r.error) return fail(r.error);
  await bumpStep(7);
  return { ok: true };
}

export async function finishOnboarding(): Promise<ActionResult> {
  const { supabase, uid } = await session();
  const { data } = await supabase.from("profiles").select("onboarding_step, onboarded_at").eq("id", uid).single();
  if ((data?.onboarding_step ?? 0) < 7) return { ok: false, error: "incomplete" };
  if (!data?.onboarded_at) {
    const r = await supabase.from("profiles").update({ onboarded_at: new Date().toISOString(), onboarding_step: 8 }).eq("id", uid);
    if (r.error) return fail(r.error);
  }
  // Your training plan follows your answers: (re)build the starter plan now.
  try {
    const fresh = await loadUserData();
    if (fresh) await buildAndSaveStarterPlan(fresh, { rebuild: true });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
