/**
 * Nutrition constants. Goal adjustments are adjustable starting points,
 * not research findings. Change them here, nowhere else.
 */
export const ACTIVITY_LEVELS = ["sedentary", "light", "moderate", "very", "extra"] as const;
export type ActivityLevel = (typeof ACTIVITY_LEVELS)[number];

/** Multipliers on Mifflin–St Jeor resting energy. */
export const ACTIVITY_FACTOR: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very: 1.725,
  extra: 1.9,
};

export const GOALS = ["muscle_gain", "maintenance", "fat_loss"] as const;
export type Goal = (typeof GOALS)[number];

/** Energy adjustment range as a fraction of maintenance. */
export const GOAL_ADJUSTMENT: Record<Goal, { low: number; high: number }> = {
  muscle_gain: { low: 0.05, high: 0.1 },
  maintenance: { low: 0, high: 0 },
  fat_loss: { low: -0.2, high: -0.1 },
};

export const PROTEIN_G_PER_KG = { target: 1.6, min: 1.6, max: 2.2 };
export const PROTEIN_MIN_PER_MEAL_G = 20;
export const MEALS_PER_DAY = { min: 3, max: 5 };
/** g/kg/day. "light" = light activity; "moderate" ≈ 1 h/day of moderate exercise. */
export const CARBS_G_PER_KG = { light: { min: 3, max: 5 }, moderate: { min: 5, max: 7 } };
export const FAT_ENERGY_SHARE = { min: 0.2, max: 0.35 };
export const LOW_BMI = 18.5;
