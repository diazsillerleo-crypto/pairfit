import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Experience, Exercise, Muscle } from "@/engine/types";
import type { ActivityLevel, Goal } from "@/config/nutrition";
import type { Routine } from "@/engine/audit";
import type { SetupKind } from "@/data/equipment";
import type { Pause } from "@/engine/pauses";
import type { EquipmentItem } from "@/lib/onboarding-schemas";

export interface Profile {
  id: string;
  displayName: string;
  sex: "female" | "male" | null;
  birthDate: string | null;
  heightCm: number | null;
  experience: Experience | null;
  activityLevel: ActivityLevel | null;
  injuries: string;
  trainingWeekdays: number[];
  maxSessions: number | null;
  sessionMinutes: number | null;
  goal: Goal | null;
  focus: string[];
  priorityMuscles: Muscle[];
  dietPattern: string | null;
  dietRestrictions: string[];
  dietNotes: string;
  worksWithClinician: boolean;
  dietitianKcal: number | null;
  onboardingStep: number;
  onboardedAt: string | null;
  timezone: string;
}

export interface SetupData {
  id: string;
  kind: SetupKind;
  details: Record<string, unknown>;
  equipment: EquipmentItem[];
}

export interface UserData {
  profile: Profile;
  weightKg: number | null;
  setup: SetupData | null;
  routine: (Routine & { mode: string }) | null;
  customExercises: Exercise[];
  /** Breaks, oldest first. */
  pauses: Pause[];
}

type Row = Record<string, unknown>;
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export function mapProfile(r: Row): Profile {
  return {
    id: r.id as string,
    displayName: (r.display_name as string) ?? "",
    sex: (r.sex as Profile["sex"]) ?? null,
    birthDate: (r.birth_date as string) ?? null,
    heightCm: num(r.height_cm),
    experience: (r.experience as Experience) ?? null,
    activityLevel: (r.activity_level as ActivityLevel) ?? null,
    injuries: (r.injuries as string) ?? "",
    trainingWeekdays: ((r.training_weekdays as number[]) ?? []).map(Number),
    maxSessions: num(r.max_sessions),
    sessionMinutes: num(r.session_minutes),
    goal: (r.goal as Goal) ?? null,
    focus: (r.focus as string[]) ?? [],
    priorityMuscles: (r.priority_muscles as Muscle[]) ?? [],
    dietPattern: (r.diet_pattern as string) ?? null,
    dietRestrictions: (r.diet_restrictions as string[]) ?? [],
    dietNotes: (r.diet_notes as string) ?? "",
    worksWithClinician: Boolean(r.works_with_clinician),
    dietitianKcal: num(r.dietitian_kcal),
    onboardingStep: Number(r.onboarding_step ?? 0),
    onboardedAt: (r.onboarded_at as string) ?? null,
    timezone: (r.timezone as string) || "America/Monterrey",
  };
}

/** Custom exercises are addressed as "custom:<uuid>" everywhere else. */
export function mapCustomExercise(r: Row): Exercise {
  return {
    id: `custom:${r.id as string}`,
    name: r.name as string,
    // Its equipment (if any) decides whether you log a load for it.
    requires: r.equipment_id ? [[r.equipment_id as string]] : [],
    muscles: r.muscles as Exercise["muscles"],
    pattern: (r.pattern as string) ?? "other",
    compound: Boolean(r.compound),
    neverToFailure: false,
    perSide: false,
    cues: [],
    mistakes: [],
    swaps: [],
  };
}

export async function loadUserData(): Promise<UserData | null> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub as string | undefined;
  if (!uid) return null;

  const [profile, weight, setup, routine, custom, pauses] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", uid).single(),
    supabase.from("body_metrics").select("weight_kg").eq("user_id", uid).not("weight_kg", "is", null).order("measured_on", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("training_setups").select("id, kind, details, user_equipment(*)").eq("is_primary", true).maybeSingle(),
    supabase.from("baseline_routines").select("mode, body").maybeSingle(),
    supabase.from("user_exercises").select("*").order("created_at"),
    supabase.from("pauses").select("start_date, end_date").eq("user_id", uid).order("start_date"),
  ]);
  if (profile.error || !profile.data) return null;

  const s = setup.data as Row | null;
  return {
    profile: mapProfile(profile.data),
    weightKg: num(weight.data?.weight_kg),
    setup: s
      ? {
          id: s.id as string,
          kind: s.kind as SetupKind,
          details: (s.details as Record<string, unknown>) ?? {},
          equipment: ((s.user_equipment as Row[]) ?? []).map((e) => ({
            equipmentId: e.equipment_id as string,
            unit: (e.unit as EquipmentItem["unit"]) ?? null,
            loadMode: (e.load_mode as EquipmentItem["loadMode"]) ?? null,
            minLoad: num(e.min_load),
            step: num(e.step),
            maxLoad: num(e.max_load),
          })),
        }
      : null,
    routine: routine.data ? { ...(routine.data.body as Routine), mode: routine.data.mode as string } : null,
    customExercises: (custom.data ?? []).map(mapCustomExercise),
    // Before the pauses migration is pushed, this is simply empty.
    pauses: (pauses.data ?? []).map((p) => ({ from: p.start_date as string, to: (p.end_date as string | null) ?? null })),
  };
}
