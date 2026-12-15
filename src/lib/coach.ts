import { ageOn, isLowBmi, nutritionTargets, type NutritionTargets } from "@/engine/nutrition";
import { chooseSplit, type SplitChoice } from "@/engine/split";
import type { Profile } from "@/lib/profile";

/** Nutrition targets for a profile, or null until the needed fields exist. */
export function targetsFor(p: Profile, weightKg: number | null): NutritionTargets | null {
  if (!p.sex || !p.birthDate || !p.heightCm || !weightKg || !p.activityLevel || !p.goal) return null;
  return nutritionTargets({
    sex: p.sex,
    ageYears: ageOn(p.birthDate),
    heightCm: p.heightCm,
    weightKg,
    activity: p.activityLevel,
    sessionsPerWeek: p.maxSessions ?? p.trainingWeekdays.length,
    sessionMinutes: p.sessionMinutes ?? 60,
    // A stored fat-loss goal with a now-low BMI is treated as maintenance (DB resets it too).
    goal: p.goal === "fat_loss" && isLowBmi(weightKg, p.heightCm) ? "maintenance" : p.goal,
    dietitianKcal: p.dietitianKcal,
  });
}

export function splitFor(p: Profile): SplitChoice | null {
  if (!p.experience || !p.trainingWeekdays.length || !p.maxSessions) return null;
  return chooseSplit({ experience: p.experience, trainingWeekdays: p.trainingWeekdays, maxSessions: p.maxSessions });
}
