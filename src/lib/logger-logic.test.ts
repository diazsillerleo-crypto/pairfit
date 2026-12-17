import { describe, expect, it } from "vitest";
import type { Pack } from "@/lib/pack-types";
import { displayToKg, finishWorkout, kgToDisplay, newWorkout, suggest } from "./logger-logic";

const gm = { unit: "lb" as const, loadMode: "per_arm" as const, min: 8, step: 1, max: 100, equipmentId: "speediance_gym_monster" };
const pack: Pack = {
  userId: "u",
  timezone: "America/Monterrey",
  planId: "p",
  blockStart: "2026-12-14",
  sessions: [
    {
      id: "s1",
      name: "Lower A",
      weekday: 3,
      items: [
        { planExerciseId: "pe1", exerciseId: "squat", setsByPhase: [2, 3, 3, 3], repMin: 8, repMax: 12, restS: 150, startLoad: null, swaps: ["press"] },
        { planExerciseId: "pe2", exerciseId: "plank", setsByPhase: [2, 2, 2, 2], repMin: 10, repMax: 12, restS: 60, startLoad: null, swaps: [] },
      ],
    },
  ],
  exercises: {
    squat: { id: "squat", name: "Cable squat", perSide: false, timed: false, compound: true, neverToFailure: true, cues: [], mistakes: [], setup: null, load: gm },
    press: { id: "press", name: "Leg press", perSide: false, timed: false, compound: true, neverToFailure: false, cues: [], mistakes: [], setup: null, load: gm },
    plank: { id: "plank", name: "Plank", perSide: false, timed: false, compound: false, neverToFailure: false, cues: [], mistakes: [], setup: null, load: null },
  },
  last: {},
  bests: {},
  workoutDates: [],
  savedAt: "",
};
const now = new Date("2026-12-16T18:00:00Z"); // Wednesday in Monterrey, week 1

describe("logger logic", () => {
  it("whole pounds survive the kg round trip", () => {
    for (const lb of [8, 9, 21, 37, 100]) expect(kgToDisplay(displayToKg(lb, pack.exercises.squat), pack.exercises.squat)).toBe(lb);
  });
  it("first session starts at the machine minimum with week-1 RIR", () => {
    const w = newWorkout(pack, pack.sessions[0], now, "w1");
    expect(w.localDate).toBe("2026-12-16");
    expect(w.blockWeek).toBe(1);
    const s = suggest(pack, w, pack.sessions[0].items[0], pack.exercises.squat);
    expect(s).toMatchObject({ sets: 2, load: 8, decision: "start", last: null });
    expect(s.rir).toMatchObject({ min: 3, max: 4 });
  });
  it("adds one step after hitting the top of the range at the target RIR", () => {
    const kg = displayToKg(20, pack.exercises.squat);
    const p = { ...pack, last: { squat: { date: "2026-12-14", sets: [1, 2].map(() => ({ loadKg: kg, reps: 12, rir: 3 })) } } };
    const w = newWorkout(p, p.sessions[0], now, "w1");
    expect(suggest(p, w, p.sessions[0].items[0], p.exercises.squat)).toMatchObject({ load: 21, decision: "increase" });
  });
  it("bodyweight has no load", () => {
    const w = newWorkout(pack, pack.sessions[0], now, "w1");
    expect(suggest(pack, w, pack.sessions[0].items[1], pack.exercises.plank).load).toBeNull();
  });
  it("finishing computes volume, PRs against history, and the streak", () => {
    const kg20 = displayToKg(20, pack.exercises.squat)!;
    const p = { ...pack, bests: { "squat|e1rm": 10 } };
    const w = newWorkout(p, p.sessions[0], now, "w1");
    w.sets = [
      { id: "a", itemIndex: 0, exerciseId: "squat", swappedFrom: null, setIndex: 0, load: 20, loadKg: kg20, reps: 10, rir: 3, loggedAt: now.toISOString() },
      { id: "b", itemIndex: 1, exerciseId: "plank", swappedFrom: null, setIndex: 0, load: null, loadKg: null, reps: 12, rir: null, loggedAt: now.toISOString() },
    ];
    const { workout, pack: next } = finishWorkout(p, w, new Date(now.getTime() + 45 * 60_000));
    expect(workout.status).toBe("finished");
    expect(workout.summary).toMatchObject({ durationS: 2700, setCount: 2, streak: 1 });
    expect(workout.summary!.volumeKg).toBeCloseTo(90.7, 1);
    expect(workout.summary).toMatchObject({ volume: 200, volumeUnit: "lb" }); // 20 lb × 10
    expect(workout.summary!.prs).toEqual([expect.objectContaining({ exerciseId: "squat", load: 20, unit: "lb", reps: 10 })]);
    expect(next.workoutDates).toContain("2026-12-16");
    expect(next.last.squat.sets[0].reps).toBe(10);
    expect(next.bests["plank|reps"]).toBe(12);
  });
});
