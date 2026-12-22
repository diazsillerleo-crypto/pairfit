import { buildStarterPlan, routineSchedule } from "./starter";
import { describe, expect, it } from "vitest";
import { LIBRARY, LIBRARY_BY_ID, availableExercises, canDo } from "./library";
import { TEMPLATES } from "./templates";
import { weeklyFractionalSets, weeklyFrequency, volumeTarget } from "./volume";
import { phaseForWeek, rirTarget, defaultRepRest, lighterWeekSets } from "./phases";
import { chooseSplit, spreadDays } from "./split";
import { nextLoad, snapLoad } from "./progression";
import { MUSCLES, type Phase } from "./types";
import { EQUIPMENT_BY_ID } from "@/data/equipment";

const lookup = (id: string) => LIBRARY_BY_ID[id];
const template = TEMPLATES[0];
const PHASES: Phase[] = [0, 1, 2, 3];

describe("exercise library", () => {
  it("has about 60+ exercises with unique ids", () => {
    expect(LIBRARY.length).toBeGreaterThanOrEqual(60);
    expect(new Set(LIBRARY.map((e) => e.id)).size).toBe(LIBRARY.length);
  });
  it("every entry is well formed", () => {
    for (const e of LIBRARY) {
      expect(e.cues.length, e.id).toBeGreaterThan(0);
      expect(e.mistakes.length, e.id).toBeGreaterThan(0);
      for (const s of e.swaps) expect(LIBRARY_BY_ID[s], `${e.id} swap ${s}`).toBeDefined();
      for (const [m, w] of Object.entries(e.muscles)) {
        expect(MUSCLES, `${e.id} muscle ${m}`).toContain(m);
        expect([0.5, 1], `${e.id} weight`).toContain(w);
      }
      // Hip abduction counts only 0.5 for glutes (spec), everything else has a prime mover.
      if (e.pattern !== "hip_abduction") {
        expect(Object.values(e.muscles).some((w) => w === 1), `${e.id} has a prime mover`).toBe(true);
      }
      for (const group of e.requires) {
        expect(group.length, `${e.id} empty requirement group`).toBeGreaterThan(0);
        for (const id of group) expect(EQUIPMENT_BY_ID[id], `${e.id} needs unknown ${id}`).toBeDefined();
      }
    }
  });
  it("includes every exercise the spec names", () => {
    const required = [
      "cable_goblet_squat", "speediance_back_squat", "barbell_hip_thrust", "glute_bridge", "barbell_rdl",
      "single_leg_rdl", "bulgarian_split_squat", "reverse_lunge", "seated_cable_leg_curl",
      "reclined_cable_leg_extension", "standing_calf_raise", "cable_pull_through", "cable_hip_abduction",
      "cable_kickback", "floor_seated_lat_pulldown", "half_kneeling_single_arm_pulldown", "seated_cable_row",
      "single_arm_cable_row", "bent_over_barbell_row", "speediance_bench_press", "standing_cable_chest_press",
      "push_up", "incline_push_up", "single_arm_cable_lateral_raise", "half_kneeling_cable_shoulder_press",
      "barbell_overhead_press", "face_pull", "cable_curl", "rope_pushdown", "pallof_press", "dead_bug",
      "side_plank", "kneeling_cable_crunch",
    ];
    for (const id of required) expect(LIBRARY_BY_ID[id], id).toBeDefined();
  });
  it("squats, deadlift variations, split squats and hip thrusts are never taken to failure", () => {
    for (const e of LIBRARY) {
      if (["squat", "hinge", "lunge", "hip_thrust"].includes(e.pattern)) expect(e.neverToFailure, e.id).toBe(true);
    }
  });
  it("filters by owned equipment", () => {
    const speediance = new Set(["speediance_gym_monster", "speediance_barbell", "flat_bench"]);
    expect(canDo(LIBRARY_BY_ID.barbell_hip_thrust, speediance)).toBe(true);
    expect(canDo(LIBRARY_BY_ID.leg_press, speediance)).toBe(false);
    expect(canDo(LIBRARY_BY_ID.push_up, new Set())).toBe(true);
    const ids = availableExercises(speediance).map((e) => e.id);
    for (const s of template.sessions) for (const p of s.exercises) expect(ids, p.exerciseId).toContain(p.exerciseId);
  });
});

describe("template: glute-priority beginner 4-day (reference test from the spec)", () => {
  const totals = PHASES.map((p) => weeklyFractionalSets(template.sessions, p, lookup));

  it("glutes: 11 / 13.5 / 14.5 / 16.5", () => {
    expect(totals.map((t) => t.glutes)).toEqual([11, 13.5, 14.5, 16.5]);
  });
  it("quads: 8 / 10 / 10 / 11", () => {
    expect(totals.map((t) => t.quads)).toEqual([8, 10, 10, 11]);
  });
  it("hamstrings: 7 / 8 / 9 / 10", () => {
    expect(totals.map((t) => t.hamstrings)).toEqual([7, 8, 9, 10]);
  });
  it("weeks 1–2 are 2 sets of everything", () => {
    for (const s of template.sessions) for (const p of s.exercises) expect(p.sets[0]).toBe(2);
  });
  it("glutes, quads and hamstrings sit inside the beginner volume targets", () => {
    PHASES.forEach((p) => {
      const g = volumeTarget("lt1", p, true);
      expect(totals[p].glutes!).toBeGreaterThanOrEqual(g.min);
      expect(totals[p].glutes!).toBeLessThanOrEqual(g.max);
      for (const m of ["quads", "hamstrings"] as const) {
        const t = volumeTarget("lt1", p, false);
        expect(totals[p][m]!, `${m} phase ${p}`).toBeGreaterThanOrEqual(t.min);
        expect(totals[p][m]!, `${m} phase ${p}`).toBeLessThanOrEqual(t.max);
      }
    });
  });
  it("every lower-body muscle is trained at least twice a week", () => {
    const f = weeklyFrequency(template.sessions, 0, lookup);
    for (const m of ["glutes", "quads", "hamstrings", "calves"] as const) expect(f[m]).toBeGreaterThanOrEqual(2);
  });
});

describe("phases and RIR", () => {
  it("maps weeks to phases", () => {
    expect([1, 2, 3, 4, 5, 8, 9, 12].map(phaseForWeek)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    expect(() => phaseForWeek(0)).toThrow();
    expect(() => phaseForWeek(13)).toThrow();
  });
  it("follows the RIR table", () => {
    expect(rirTarget(0, true, false)).toMatchObject({ min: 3, max: 4 });
    expect(rirTarget(1, true, false)).toMatchObject({ min: 2, max: 3 });
    expect(rirTarget(2, true, false)).toMatchObject({ min: 2, max: 2 });
    expect(rirTarget(2, false, false)).toMatchObject({ min: 1, max: 2 });
    expect(rirTarget(3, true, false)).toMatchObject({ min: 1, max: 2, lastSetMayReachZero: false });
    expect(rirTarget(3, false, false)).toMatchObject({ min: 1, max: 1, lastSetMayReachZero: true });
  });
  it("never lets no-failure lifts reach 0", () => {
    for (const p of PHASES) {
      const t = rirTarget(p, false, true);
      expect(t.min).toBeGreaterThanOrEqual(1);
      expect(t.lastSetMayReachZero).toBe(false);
    }
  });
  it("uses the spec's reps and rest", () => {
    expect(defaultRepRest(LIBRARY_BY_ID.barbell_rdl)).toEqual({ repMin: 8, repMax: 12, restMinS: 120, restMaxS: 180 });
    expect(defaultRepRest(LIBRARY_BY_ID.seated_cable_leg_curl)).toEqual({ repMin: 10, repMax: 15, restMinS: 60, restMaxS: 90 });
    for (const id of ["single_arm_cable_lateral_raise", "cable_hip_abduction", "cable_kickback"]) {
      expect(defaultRepRest(LIBRARY_BY_ID[id])).toMatchObject({ repMin: 12, repMax: 15 });
    }
  });
  it("halves sets in a lighter week", () => {
    expect([1, 2, 3, 4].map(lighterWeekSets)).toEqual([1, 1, 2, 2]);
  });
});

describe("split selection", () => {
  const all = [0, 1, 2, 3, 4, 5, 6];
  it("beginner with 3 days → full body", () => {
    expect(chooseSplit({ experience: "none", trainingWeekdays: [1, 3, 5], maxSessions: 3 })).toMatchObject({
      kind: "full_body",
      sessionsPerWeek: 3,
      weekdays: [1, 3, 5],
    });
  });
  it("beginner with 4 days → upper/lower", () => {
    expect(chooseSplit({ experience: "lt1", trainingWeekdays: [1, 2, 4, 5], maxSessions: 4 }).kind).toBe("upper_lower");
  });
  it("beginner wanting 5 is capped at 4", () => {
    const s = chooseSplit({ experience: "none", trainingWeekdays: all, maxSessions: 5 });
    expect(s.sessionsPerWeek).toBe(4);
    expect(s.notes).toContain("capped_for_beginner");
  });
  it("beginner gets a 5th day after a block with good recovery", () => {
    const s = chooseSplit({ experience: "lt1", trainingWeekdays: all, maxSessions: 5, completedBlocks: 1, lastBlockRecoveryOk: true });
    expect(s.sessionsPerWeek).toBe(5);
    expect(s.notes).toContain("fifth_day_unlocked");
  });
  it("intermediate can do 5", () => {
    expect(chooseSplit({ experience: "1to3", trainingWeekdays: all, maxSessions: 6 }).sessionsPerWeek).toBe(5);
  });
  it("flags one day as too few", () => {
    expect(chooseSplit({ experience: "3plus", trainingWeekdays: [1], maxSessions: 3 }).notes).toContain("too_few_days");
  });
  it("spreads sessions across the week", () => {
    expect(spreadDays(all, 3)).toEqual([0, 2, 4]);
    expect(spreadDays([1, 2, 3, 4, 5], 3)).toEqual([1, 3, 5]);
  });
});

describe("double progression", () => {
  const speediance = { min: 8, step: 1, max: 100 }; // lb per arm
  const plates = { min: 20, step: 2.5 };
  const rx = { repMin: 8, repMax: 12, rirMin: 2 };

  it("holds until every set hits the top of the range", () => {
    expect(nextLoad([{ load: 30, reps: 12, rir: 2 }, { load: 30, reps: 11, rir: 2 }], rx, speediance)).toEqual({ action: "hold", load: 30 });
  });
  it("adds the smallest step when all sets are at the top at target RIR", () => {
    expect(nextLoad([{ load: 30, reps: 12, rir: 2 }, { load: 30, reps: 12, rir: 3 }], rx, speediance)).toEqual({ action: "increase", load: 31 });
    expect(nextLoad([{ load: 60, reps: 12, rir: 2 }, { load: 60, reps: 12, rir: 2 }], rx, plates)).toEqual({ action: "increase", load: 62.5 });
  });
  it("holds if the top reps came below the target RIR", () => {
    expect(nextLoad([{ load: 30, reps: 12, rir: 0 }, { load: 30, reps: 12, rir: 1 }], rx, speediance).action).toBe("hold");
  });
  it("never goes past the machine maximum", () => {
    expect(nextLoad([{ load: 100, reps: 12, rir: 2 }], rx, speediance)).toEqual({ action: "hold", load: 100 });
  });
  it("starts at the minimum when there's no history", () => {
    expect(nextLoad([], rx, speediance)).toEqual({ action: "start", load: 8 });
    expect(nextLoad([], rx, plates, 41)).toEqual({ action: "start", load: 40 });
  });
  it("snaps loads to the equipment grid", () => {
    expect(snapLoad(7, speediance)).toBe(8);
    expect(snapLoad(23.7, plates, "down")).toBe(22.5);
    expect(snapLoad(0.3, { min: 0, step: 0.5 })).toBe(0.5);
  });
});

describe("routineSchedule (review screen = saved plan)", () => {
  const ex = [{ exerciseId: "pull_up", sets: 3, repMin: 6, repMax: 10, rir: 2, load: null }];
  const leo = {
    days: [
      { name: "Upper", weekday: 1, exercises: ex },
      { name: "Lower", weekday: 2, exercises: ex },
      { name: "Push", weekday: 3, exercises: ex },
      { name: "Pull", weekday: 4, exercises: ex },
      { name: "Legs", weekday: 5, exercises: ex },
    ],
  };
  it("keeps a 5-day routine on its own days, even when the split would pick others", () => {
    expect(routineSchedule(leo as never, [1, 2, 4, 5])).toEqual([
      { name: "Upper", weekday: 1 },
      { name: "Lower", weekday: 2 },
      { name: "Push", weekday: 3 },
      { name: "Pull", weekday: 4 },
      { name: "Legs", weekday: 5 },
    ]);
  });
  it("matches what the starter plan saves", () => {
    const split = { kind: "upper_lower_plus", sessionsPerWeek: 4, sessionNames: [], weekdays: [1, 2, 4, 5], notes: [] };
    const plan = buildStarterPlan({ split: split as never, routine: leo as never, template: { sessions: [] } as never, owned: [], lookup: () => undefined });
    expect(plan.sessions.map((s) => ({ name: s.name, weekday: s.weekday }))).toEqual(routineSchedule(leo as never, split.weekdays));
    expect(plan.sessions.every((s) => s.exercises[0].exerciseId === "pull_up")).toBe(true);
  });
});
