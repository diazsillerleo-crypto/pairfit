import { z } from "zod";
import { ACTIVITY_LEVELS, GOALS } from "@/config/nutrition";
import { EXPERIENCE, MUSCLES } from "@/engine/types";

export const SEXES = ["female", "male"] as const;
export const FOCUS = ["build_muscle", "get_stronger", "glute_growth", "health", "consistency", "body_composition"] as const;
export const DIET_PATTERNS = ["omnivore", "vegetarian", "vegan", "pescatarian", "other"] as const;
export const DIET_RESTRICTIONS = ["lactose", "gluten", "nuts", "shellfish", "eggs", "soy", "pork", "spicy"] as const;
export const SESSION_LENGTHS = [30, 45, 60, 75, 90] as const;
export const SETUP_KINDS = ["commercial_gym", "home_speediance", "home_other"] as const;
export const SPEEDIANCE_MODELS = ["gym_monster", "gym_monster_2", "gym_monster_2s", "gym_monster_max", "not_sure"] as const;
export const SPEEDIANCE_MODES = ["standard", "eccentric", "chains", "spotter", "constant"] as const;

const muscle = z.enum(MUSCLES);

export const basicsSchema = z.object({
  displayName: z.string().trim().min(1).max(40),
  sex: z.enum(SEXES),
  birthDate: z.iso.date().refine((d) => {
    const age = (Date.now() - new Date(d).getTime()) / (365.25 * 24 * 3600 * 1000);
    return age >= 14 && age <= 100;
  }, "age"),
  heightCm: z.coerce.number().min(100).max(250),
  weightKg: z.coerce.number().min(25).max(350),
});

export const trainingSchema = z.object({
  experience: z.enum(EXPERIENCE),
  activityLevel: z.enum(ACTIVITY_LEVELS),
  injuries: z.string().trim().max(1000).default(""),
});

export const scheduleSchema = z.object({
  trainingWeekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  maxSessions: z.number().int().min(1).max(7),
  sessionMinutes: z.number().int().min(20).max(150),
});

export const goalsSchema = z.object({
  goal: z.enum(GOALS),
  focus: z.array(z.enum(FOCUS)).max(6),
  priorityMuscles: z.array(muscle).max(3),
});

export const equipmentItemSchema = z.object({
  equipmentId: z.string().regex(/^[a-z0-9_]{2,40}$/),
  unit: z.enum(["kg", "lb"]).nullable(),
  loadMode: z.enum(["per_arm", "total", "per_dumbbell", "bodyweight"]).nullable(),
  minLoad: z.number().min(0).max(1000).nullable(),
  step: z.number().positive().max(100).nullable(),
  maxLoad: z.number().positive().max(2000).nullable(),
});

export const speedianceDetailsSchema = z.object({
  model: z.enum(SPEEDIANCE_MODELS),
  footboardLock: z.boolean(),
  modes: z.array(z.enum(SPEEDIANCE_MODES)).max(5),
  comfortableMaxPerArm: z.number().positive().max(500).nullable(),
});

export const setupSchema = z
  .object({
    kind: z.enum(SETUP_KINDS),
    equipment: z.array(equipmentItemSchema).max(60),
    speediance: speedianceDetailsSchema.nullable(),
  })
  .refine((s) => s.kind !== "home_speediance" || s.equipment.some((e) => e.equipmentId === "speediance_gym_monster"), {
    message: "speediance_missing",
  })
  .refine(
    (s) => s.equipment.every((e) => e.minLoad === null || e.maxLoad === null || e.maxLoad >= e.minLoad),
    { message: "max_below_min" },
  );

export const routineExerciseSchema = z.object({
  exerciseId: z.string().min(2).max(60),
  sets: z.number().int().min(1).max(10),
  // Holds (dead hang, plank) are entered in seconds, up to 3 minutes.
  repMin: z.number().int().min(1).max(180),
  repMax: z.number().int().min(1).max(180),
  rir: z.number().int().min(0).max(5).nullable(),
  load: z.number().min(0).max(1000).nullable(),
}).refine((e) => e.repMax >= e.repMin, { message: "rep_range" });

export const routineSchema = z.object({
  hasRoutine: z.boolean(),
  days: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(30),
        weekday: z.number().int().min(0).max(6).nullable(),
        exercises: z.array(routineExerciseSchema).max(15),
      }),
    )
    .max(7),
});

export const customExerciseSchema = z.object({
  name: z.string().trim().min(2).max(60),
  primary: muscle,
  secondary: z.array(muscle).max(3),
  compound: z.boolean(),
  equipmentId: z.string().regex(/^[a-z0-9_]{2,40}$/).nullable(),
});

export const dietSchema = z.object({
  dietPattern: z.enum(DIET_PATTERNS),
  dietRestrictions: z.array(z.enum(DIET_RESTRICTIONS)).max(DIET_RESTRICTIONS.length),
  dietNotes: z.string().trim().max(500).default(""),
  worksWithClinician: z.boolean(),
  dietitianKcal: z.number().int().min(800).max(6000).nullable(),
});

export type Basics = z.infer<typeof basicsSchema>;
export type Training = z.infer<typeof trainingSchema>;
export type Schedule = z.infer<typeof scheduleSchema>;
export type Goals = z.infer<typeof goalsSchema>;
export type EquipmentItem = z.infer<typeof equipmentItemSchema>;
export type SetupInput = z.infer<typeof setupSchema>;
export type RoutineInput = z.infer<typeof routineSchema>;
export type CustomExerciseInput = z.infer<typeof customExerciseSchema>;
export type Diet = z.infer<typeof dietSchema>;

/** Step for the Gym Monster interview: two readings on the screen give the real minimum and step. */
export function stepFromReadings(lowest: number, afterOneTap: number): number | null {
  const step = Math.round((afterOneTap - lowest) * 100) / 100;
  return step > 0 && step <= 20 ? step : null;
}
