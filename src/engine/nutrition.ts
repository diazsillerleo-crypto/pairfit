import {
  ACTIVITY_FACTOR,
  CARBS_G_PER_KG,
  FAT_ENERGY_SHARE,
  GOAL_ADJUSTMENT,
  LOW_BMI,
  MEALS_PER_DAY,
  PROTEIN_G_PER_KG,
  PROTEIN_MIN_PER_MEAL_G,
  type ActivityLevel,
  type Goal,
} from "@/config/nutrition";

export type Sex = "female" | "male";

export interface NutritionInput {
  sex: Sex;
  ageYears: number;
  heightCm: number;
  weightKg: number;
  activity: ActivityLevel;
  /** Training sessions per week and minutes per session (for the carb band). */
  sessionsPerWeek: number;
  sessionMinutes: number;
  goal: Goal;
  /** Set by a dietitian; used instead of a computed number when BMI is low. */
  dietitianKcal?: number | null;
}

export interface Range {
  min: number;
  max: number;
}

export interface NutritionTargets {
  bmi: number;
  lowBmi: boolean;
  /** null when BMI < 18.5: the app never computes a calorie number then. */
  kcal: Range | null;
  maintenanceKcal: number | null;
  dietitianKcal: number | null;
  proteinG: { target: number; range: Range; perMealMin: number; meals: Range };
  carbsG: Range;
  /** Grams of fat; null when there is no calorie number to take a share of. */
  fatG: Range | null;
  flags: {
    showClinicianBanner: boolean;
    eatAtLeastMaintenance: boolean;
    /** Weight loss must never be celebrated or notified. */
    suppressWeightLossCelebration: boolean;
  };
}

export class GuardrailError extends Error {
  constructor(public code: "fat_loss_blocked_low_bmi") {
    super(code);
  }
}

export function bmi(weightKg: number, heightCm: number): number {
  const m = heightCm / 100;
  return weightKg / (m * m);
}

export function isLowBmi(weightKg: number, heightCm: number): boolean {
  return bmi(weightKg, heightCm) < LOW_BMI;
}

/** Mifflin–St Jeor resting energy expenditure (kcal/day). */
export function mifflinStJeor(sex: Sex, weightKg: number, heightCm: number, ageYears: number): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * ageYears + (sex === "male" ? 5 : -161);
}

/** Which goals may be chosen. Fat loss is blocked below BMI 18.5. */
export function allowedGoals(weightKg: number, heightCm: number): Goal[] {
  return isLowBmi(weightKg, heightCm) ? ["muscle_gain", "maintenance"] : ["muscle_gain", "maintenance", "fat_loss"];
}

const r5 = (n: number) => Math.round(n / 5) * 5;
const r10 = (n: number) => Math.round(n / 10) * 10;

export function nutritionTargets(input: NutritionInput): NutritionTargets {
  const b = bmi(input.weightKg, input.heightCm);
  const low = b < LOW_BMI;
  if (low && input.goal === "fat_loss") throw new GuardrailError("fat_loss_blocked_low_bmi");

  const w = input.weightKg;
  const proteinTarget = r5(PROTEIN_G_PER_KG.target * w);
  const protein = {
    target: proteinTarget,
    range: { min: r5(PROTEIN_G_PER_KG.min * w), max: r5(PROTEIN_G_PER_KG.max * w) },
    perMealMin: Math.max(PROTEIN_MIN_PER_MEAL_G, r5(proteinTarget / MEALS_PER_DAY.max)),
    meals: { ...MEALS_PER_DAY },
  };

  const weeklyMinutes = input.sessionsPerWeek * input.sessionMinutes;
  const moderate =
    input.activity === "moderate" || input.activity === "very" || input.activity === "extra" || weeklyMinutes >= 7 * 60;
  const band = moderate ? CARBS_G_PER_KG.moderate : CARBS_G_PER_KG.light;
  const bandG = { min: r5(band.min * w), max: r5(band.max * w) };
  // The g/kg band must also fit inside the day's calories once protein and minimum fat are counted.
  const fitCarbs = (kcalMax: number | null | undefined): Range => {
    if (!kcalMax) return bandG;
    const room = r5((kcalMax - proteinTarget * 4 - kcalMax * FAT_ENERGY_SHARE.min) / 4);
    const max = Math.max(0, Math.min(bandG.max, room));
    return { min: Math.min(bandG.min, max), max };
  };
  const carbsG = fitCarbs(input.dietitianKcal);

  if (low) {
    return {
      bmi: round1(b),
      lowBmi: true,
      kcal: null,
      maintenanceKcal: null,
      dietitianKcal: input.dietitianKcal ?? null,
      proteinG: protein,
      carbsG,
      fatG: input.dietitianKcal ? fatRange(input.dietitianKcal, input.dietitianKcal) : null,
      flags: { showClinicianBanner: true, eatAtLeastMaintenance: true, suppressWeightLossCelebration: true },
    };
  }

  const maintenance = mifflinStJeor(input.sex, w, input.heightCm, input.ageYears) * ACTIVITY_FACTOR[input.activity];
  const adj = GOAL_ADJUSTMENT[input.goal];
  const kcal = { min: r10(maintenance * (1 + adj.low)), max: r10(maintenance * (1 + adj.high)) };
  return {
    bmi: round1(b),
    lowBmi: false,
    kcal,
    maintenanceKcal: r10(maintenance),
    dietitianKcal: input.dietitianKcal ?? null,
    proteinG: protein,
    carbsG: input.dietitianKcal ? carbsG : fitCarbs(kcal.max),
    fatG: fatRange(kcal.min, kcal.max),
    flags: { showClinicianBanner: false, eatAtLeastMaintenance: false, suppressWeightLossCelebration: false },
  };
}

function fatRange(kcalMin: number, kcalMax: number): Range {
  return { min: r5((kcalMin * FAT_ENERGY_SHARE.min) / 9), max: r5((kcalMax * FAT_ENERGY_SHARE.max) / 9) };
}

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

export function ageOn(birthDate: string, today: Date = new Date()): number {
  const b = new Date(`${birthDate}T00:00:00Z`);
  let age = today.getUTCFullYear() - b.getUTCFullYear();
  const m = today.getUTCMonth() - b.getUTCMonth();
  if (m < 0 || (m === 0 && today.getUTCDate() < b.getUTCDate())) age--;
  return age;
}
