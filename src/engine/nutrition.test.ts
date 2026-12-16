import { describe, expect, it } from "vitest";
import { ageOn, allowedGoals, bmi, GuardrailError, mifflinStJeor, nutritionTargets, type NutritionInput } from "./nutrition";

const base: NutritionInput = {
  sex: "female",
  ageYears: 28,
  heightCm: 165,
  weightKg: 60,
  activity: "light",
  sessionsPerWeek: 4,
  sessionMinutes: 60,
  goal: "maintenance",
};

describe("energy", () => {
  it("Mifflin–St Jeor matches the published formula", () => {
    // 10·60 + 6.25·165 − 5·28 − 161 = 1330.25
    expect(mifflinStJeor("female", 60, 165, 28)).toBeCloseTo(1330.25);
    // 10·80 + 6.25·180 − 5·30 + 5 = 1780
    expect(mifflinStJeor("male", 80, 180, 30)).toBeCloseTo(1780);
  });
  it("applies activity factor and goal adjustment", () => {
    const t = nutritionTargets(base);
    expect(t.maintenanceKcal).toBe(1830); // 1330.25 × 1.375 = 1829.1
    expect(t.kcal).toEqual({ min: 1830, max: 1830 });
    const gain = nutritionTargets({ ...base, goal: "muscle_gain" });
    expect(gain.kcal).toEqual({ min: 1920, max: 2010 });
    const loss = nutritionTargets({ ...base, goal: "fat_loss" });
    expect(loss.kcal).toEqual({ min: 1460, max: 1650 });
  });
});

describe("macros", () => {
  it("protein 1.6 g/kg with a 1.6–2.2 range and ≥20 g meals", () => {
    const t = nutritionTargets(base);
    expect(t.proteinG.target).toBe(95); // 96 → nearest 5
    expect(t.proteinG.range).toEqual({ min: 95, max: 130 });
    expect(t.proteinG.perMealMin).toBeGreaterThanOrEqual(20);
    expect(t.proteinG.meals).toEqual({ min: 3, max: 5 });
  });
  it("carbs 3–5 g/kg for light activity, 5–7 for ~1 h/day moderate", () => {
    expect(nutritionTargets({ ...base, sessionsPerWeek: 3, sessionMinutes: 45 }).carbsG).toEqual({ min: 180, max: 270 }); // 3–5 g/kg = 180–300, capped by 1830 kcal
    // 5–7 g/kg = 300–420 g, trimmed so it fits the day's calories (see below).
    const mod = nutritionTargets({ ...base, activity: "moderate" }).carbsG;
    expect(mod.min).toBe(300);
    expect(mod.max).toBeLessThan(420);
  });
  it("protein + carbs + minimum fat never add up to more than the calorie target", () => {
    for (const weightKg of [62, 70, 80, 95])
      for (const activity of ["light", "moderate", "very"] as const)
        for (const goal of ["muscle_gain", "maintenance", "fat_loss"] as const) {
          const t = nutritionTargets({ ...base, sex: "male", heightCm: 178, weightKg, activity, goal, sessionsPerWeek: 6, sessionMinutes: 75 });
          const kcal = t.proteinG.target * 4 + t.carbsG.max * 4 + t.fatG!.min * 9;
          expect(kcal).toBeLessThanOrEqual(t.kcal!.max + 20); // rounding to 5 g
          expect(t.carbsG.min).toBeLessThanOrEqual(t.carbsG.max);
        }
  });
  it("fat 20–35 % of energy", () => {
    const t = nutritionTargets(base);
    expect(t.fatG).toEqual({ min: 40, max: 70 }); // 1830·0.2/9 = 40.7, 1830·0.35/9 = 71.2
  });
});

describe("low-BMI guardrails (BMI < 18.5)", () => {
  const thin = { ...base, weightKg: 48 }; // BMI 17.6
  it("computes BMI", () => {
    expect(bmi(48, 165)).toBeCloseTo(17.63, 1);
  });
  it("never allows a fat-loss goal", () => {
    expect(allowedGoals(48, 165)).not.toContain("fat_loss");
    expect(() => nutritionTargets({ ...thin, goal: "fat_loss" })).toThrow(GuardrailError);
  });
  it("gives no automatic calorie number", () => {
    const t = nutritionTargets(thin);
    expect(t.kcal).toBeNull();
    expect(t.maintenanceKcal).toBeNull();
    expect(t.fatG).toBeNull();
  });
  it("still gives protein, and raises the banner + maintenance message", () => {
    const t = nutritionTargets(thin);
    expect(t.proteinG.target).toBeGreaterThan(0);
    expect(t.flags).toEqual({ showClinicianBanner: true, eatAtLeastMaintenance: true, suppressWeightLossCelebration: true });
  });
  it("uses the dietitian's number when set", () => {
    const t = nutritionTargets({ ...thin, dietitianKcal: 2200 });
    expect(t.kcal).toBeNull();
    expect(t.dietitianKcal).toBe(2200);
    expect(t.fatG).toEqual({ min: 50, max: 85 });
  });
  it("normal BMI allows every goal", () => {
    expect(allowedGoals(60, 165)).toEqual(["muscle_gain", "maintenance", "fat_loss"]);
  });
});

describe("age", () => {
  it("counts birthdays", () => {
    expect(ageOn("1998-06-15", new Date("2026-06-14T12:00:00Z"))).toBe(27);
    expect(ageOn("1998-06-15", new Date("2026-06-15T12:00:00Z"))).toBe(28);
  });
});
