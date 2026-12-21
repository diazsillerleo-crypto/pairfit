import { describe, expect, it } from "vitest";
import { keysForDeletedWorkout, prEvent, streakEvents, topSet, workoutEvent, type ExerciseInfo } from "./feed";
import { describeEvent } from "@/components/partner/event-text";

const info = (id: string): ExerciseInfo =>
  ({ leg_press: { name: "Leg press", unit: "lb", timed: false }, pull_up: { name: "Pull-up", unit: null, timed: false }, dead_hang: { name: "Dead hang", unit: null, timed: true } } as Record<string, ExerciseInfo>)[id] ?? { name: id, unit: null, timed: false };

describe("feed events", () => {
  it("top set prefers the heaviest estimated max, then reps", () => {
    expect(topSet([{ exerciseId: "pull_up", loadKg: null, reps: 15 }, { exerciseId: "leg_press", loadKg: 90.7, reps: 10 }])?.exerciseId).toBe("leg_press");
    expect(topSet([{ exerciseId: "pull_up", loadKg: null, reps: 8 }, { exerciseId: "pull_up", loadKg: null, reps: 12 }])?.reps).toBe(12);
    expect(topSet([])).toBeNull();
  });
  it("workout done shows time, sets and the top set in the lifter's unit, never body weight", () => {
    const e = workoutEvent({ id: "w1", sessionName: "Legs", durationS: 3120 }, [
      { exerciseId: "leg_press", loadKg: 90.718, reps: 10 },
      { exerciseId: "leg_press", loadKg: 90.718, reps: 8 },
    ], info);
    expect(e).toMatchObject({ type: "workout_done", category: "workouts", dedupeKey: "workout:w1" });
    expect(e.payload).toEqual({ sessionName: "Legs", durationS: 3120, sets: 2, top: { exerciseId: "leg_press", name: "Leg press", reps: 10, timed: false, load: 200, unit: "lb" } });
    expect(JSON.stringify(e.payload)).not.toMatch(/weight|bodyweight|bmi/i);
    const d = describeEvent(e.type, e.payload as unknown as Record<string, unknown>, "Leo");
    expect(d.title).toBe("Leo finished Legs");
    expect(d.lines).toEqual(["52 min · 2 sets", "Top set: Leg press 200 lb × 10"]);
  });
  it("timed holds read in seconds", () => {
    const e = workoutEvent({ id: "w2", sessionName: "Pull", durationS: null }, [{ exerciseId: "dead_hang", loadKg: null, reps: 45 }], info);
    expect(describeEvent(e.type, e.payload as unknown as Record<string, unknown>, "You").lines).toEqual(["1 set", "Top set: Dead hang 45 s"]);
  });
  it("PR events", () => {
    const e = prEvent({ exerciseId: "pull_up", kind: "reps", value: 12, previous: 10, loadKg: null, reps: 12, workoutId: "w3" }, info);
    expect(e.dedupeKey).toBe("pr:w3:pull_up:reps");
    expect(describeEvent(e.type, e.payload as unknown as Record<string, unknown>, "Ana")).toEqual({ title: "Ana set a PR", lines: ["Pull-up 12 reps"] });
  });
  it("streak milestones fire once when crossed", () => {
    expect(streakEvents(2, 3, "2026-12-21").map((e) => (e.payload as { days: number }).days)).toEqual([3]);
    expect(streakEvents(3, 4, "2026-12-21")).toEqual([]);
    expect(streakEvents(6, 14, "2026-12-21").map((e) => (e.payload as { days: number }).days)).toEqual([7, 14]);
    expect(streakEvents(0, 1, "2026-12-21")).toEqual([]);
  });
  it("deleting a workout removes its events", () => {
    expect(keysForDeletedWorkout("w1")).toEqual({ exact: "workout:w1", prefix: "pr:w1:" });
  });
});
