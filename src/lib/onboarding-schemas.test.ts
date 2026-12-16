import { describe, expect, it } from "vitest";
import { basicsSchema, routineSchema, setupSchema, stepFromReadings } from "./onboarding-schemas";

describe("onboarding schemas", () => {
  it("accepts sensible basics and rejects children", () => {
    expect(basicsSchema.safeParse({ displayName: "Leo", sex: "male", birthDate: "1995-03-02", heightCm: "178", weightKg: "80" }).success).toBe(true);
    expect(basicsSchema.safeParse({ displayName: "X", sex: "male", birthDate: "2020-01-01", heightCm: 120, weightKg: 25 }).success).toBe(false);
  });
  it("requires the Gym Monster for a Speediance setup", () => {
    const ok = setupSchema.safeParse({
      kind: "home_speediance",
      equipment: [{ equipmentId: "speediance_gym_monster", unit: "lb", loadMode: "per_arm", minLoad: 8, step: 1, maxLoad: 100 }],
      speediance: { model: "gym_monster_2", footboardLock: true, modes: ["standard"], comfortableMaxPerArm: 40 },
    });
    expect(ok.success).toBe(true);
    expect(setupSchema.safeParse({ kind: "home_speediance", equipment: [], speediance: null }).success).toBe(false);
  });
  it("rejects a max below the minimum", () => {
    expect(
      setupSchema.safeParse({
        kind: "commercial_gym",
        equipment: [{ equipmentId: "barbell", unit: "kg", loadMode: "total", minLoad: 20, step: 2.5, maxLoad: 10 }],
        speediance: null,
      }).success,
    ).toBe(false);
  });
  it("rejects an inverted rep range", () => {
    const r = routineSchema.safeParse({
      hasRoutine: true,
      days: [{ name: "Push", weekday: 1, exercises: [{ exerciseId: "push_up", sets: 3, repMin: 12, repMax: 8, rir: 2, load: null }] }],
    });
    expect(r.success).toBe(false);
  });
  it("derives the machine step from two readings", () => {
    expect(stepFromReadings(8, 9)).toBe(1);
    expect(stepFromReadings(3.5, 4)).toBe(0.5);
    expect(stepFromReadings(8, 8)).toBeNull();
  });
});
