import { describe, expect, it } from "vitest";
import { LIBRARY, LIBRARY_BY_ID } from "./library";
import { TEMPLATES } from "./templates";
import {
  allowedExercises,
  diffFromRoutine,
  fixedDays,
  lockedSlots,
  repBand,
  swapUnavailable,
  validatePlan,
  type DraftPlan,
  type GenerateContext,
} from "./generate";

const t = TEMPLATES[0];
const base: DraftPlan = {
  summary: "",
  sessions: t.sessions.map((s, i) => ({
    name: s.name,
    weekday: s.weekday ?? [1, 2, 4, 5][i],
    exercises: s.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: [...e.sets], repMin: e.repMin, repMax: e.repMax })),
  })),
};
const ctx = (over: Partial<GenerateContext> = {}): GenerateContext => ({
  experience: t.experience,
  priorityMuscles: t.priorityMuscles,
  sessionMinutes: 75,
  owned: [],
  lookup: (id) => LIBRARY_BY_ID[id],
  allowed: new Set(LIBRARY.map((e) => e.id)),
  days: base.sessions.map((s) => ({ name: s.name, weekday: s.weekday })),
  locked: [],
  ...over,
});
const clone = (p: DraftPlan): DraftPlan => JSON.parse(JSON.stringify(p));

describe("validatePlan", () => {
  it("accepts the spec's own template", () => {
    expect(validatePlan(base, ctx())).toEqual([]);
  });
  it("keeps the fixed days: same names, same weekdays, same count", () => {
    const p = clone(base);
    p.sessions[0].weekday = 3;
    expect(validatePlan(p, ctx())[0]).toMatch(/must be "Lower A" on weekday 1/);
    const q = clone(base);
    q.sessions.pop();
    expect(validatePlan(q, ctx())[0]).toMatch(/exactly 4 sessions/);
  });
  it("only allows exercises the person can do", () => {
    const p = clone(base);
    p.sessions[0].exercises[0].exerciseId = "made_up";
    expect(validatePlan(p, ctx()).join()).toMatch(/not an allowed exercise id/);
    const q = clone(base);
    const id = q.sessions[0].exercises[0].exerciseId;
    expect(validatePlan(q, ctx({ allowed: new Set(LIBRARY.map((e) => e.id).filter((x) => x !== id)) })).join()).toMatch(/not an allowed/);
  });
  it("checks sets: 1–6, never going down, at most +2 over the block", () => {
    const p = clone(base);
    p.sessions[0].exercises[0].sets = [3, 2, 3, 3];
    expect(validatePlan(p, ctx()).join()).toMatch(/must not go down/);
    p.sessions[0].exercises[0].sets = [2, 3, 4, 5];
    expect(validatePlan(p, ctx()).join()).toMatch(/at most 2 sets/);
    p.sessions[0].exercises[0].sets = [7, 7, 7, 7];
    expect(validatePlan(p, ctx()).join()).toMatch(/1 to 6/);
  });
  it("checks reps against the rules' range and needs room to progress", () => {
    const p = clone(base);
    p.sessions[0].exercises[0].repMin = 1;
    p.sessions[0].exercises[0].repMax = 3;
    expect(validatePlan(p, ctx()).join()).toMatch(/reps must be whole numbers within/);
    p.sessions[0].exercises[0].repMin = 10;
    p.sessions[0].exercises[0].repMax = 10;
    expect(validatePlan(p, ctx()).join()).toMatch(/at least 2 wide/);
  });
  it("keeps locked exercises on their day", () => {
    const p = clone(base);
    const day = p.sessions[1];
    const locked = day.exercises[0].exerciseId;
    expect(validatePlan(p, ctx({ locked: [{ exerciseId: locked, day: day.name }] }))).toEqual([]);
    day.exercises.shift();
    expect(validatePlan(p, ctx({ locked: [{ exerciseId: locked, day: day.name }] })).join()).toMatch(/locked by the person/);
  });
  it("caps volume and protects priority muscles", () => {
    const p = clone(base);
    for (const s of p.sessions) for (const e of s.exercises) e.sets = [6, 6, 6, 6];
    expect(validatePlan(p, ctx()).join()).toMatch(/the most allowed is/);
    const q = clone(base);
    for (const s of q.sessions) for (const e of s.exercises) if (LIBRARY_BY_ID[e.exerciseId].muscles.glutes) e.sets = [1, 1, 1, 1];
    expect(validatePlan(q, ctx()).join()).toMatch(/glutes is a priority muscle/);
  });
  it("keeps sessions inside the time limit", () => {
    expect(validatePlan(base, ctx({ sessionMinutes: 30 })).join()).toMatch(/would take about \d+ min/);
  });
});

describe("fixed days and locks", () => {
  const ex = (id: string) => ({ exerciseId: id, sets: 3, repMin: 6, repMax: 10 });
  const routine = {
    days: [
      { name: "Upper", weekday: 1, exercises: [ex("pull_up"), ex("dips")] },
      { name: "Lower", weekday: 2, exercises: [ex("leg_press")] },
      { name: "Push", weekday: 3, exercises: [ex("dips")] },
    ],
  };
  it("uses the routine's days when keeping them", () => {
    expect(fixedDays(routine, true, [{ name: "Lower A", weekday: 1 }])).toEqual([
      { name: "Upper", weekday: 1 },
      { name: "Lower", weekday: 2 },
      { name: "Push", weekday: 3 },
    ]);
    expect(fixedDays(routine, false, [{ name: "Lower A", weekday: 1 }])).toEqual([{ name: "Lower A", weekday: 1 }]);
  });
  it("locks an exercise on every day it's in", () => {
    expect(lockedSlots(routine, ["dips", "pull_up"])).toEqual([
      { exerciseId: "pull_up", day: "Upper" },
      { exerciseId: "dips", day: "Upper" },
      { exerciseId: "dips", day: "Push" },
    ]);
  });
  it("leaves out exercises marked not available", () => {
    const ids = allowedExercises(LIBRARY, [], ["pull_up_bar", "dip_station", "dumbbells"], ["pull_up"]).map((e) => e.id);
    expect(ids).not.toContain("pull_up");
    expect(ids).not.toContain("barbell_back_squat");
  });
});

describe("diffFromRoutine", () => {
  it("labels kept, changed, added (new to you) and removed", () => {
    const routine = { days: [{ name: "Upper", weekday: 1, exercises: [
      { exerciseId: "pull_up", sets: 3, repMin: 6, repMax: 10 },
      { exerciseId: "dips", sets: 3, repMin: 6, repMax: 10 },
      { exerciseId: "barbell_curl", sets: 3, repMin: 8, repMax: 12 },
    ] }, { name: "Lower", weekday: 2, exercises: [{ exerciseId: "face_pull", sets: 3, repMin: 12, repMax: 15 }] }] };
    const plan: DraftPlan = { summary: "", sessions: [{ name: "Upper", weekday: 1, exercises: [
      { exerciseId: "pull_up", sets: [3, 3, 4, 4], repMin: 6, repMax: 10 },
      { exerciseId: "dips", sets: [4, 4, 4, 4], repMin: 8, repMax: 12, reason: "more chest volume" },
      { exerciseId: "face_pull", sets: [2, 2, 3, 3], repMin: 12, repMax: 15 },
      { exerciseId: "cable_lateral_raise", sets: [3, 3, 3, 3], repMin: 12, repMax: 15, reason: "side delts" },
    ] }] };
    const d = diffFromRoutine(routine, plan);
    expect(d.map((c) => `${c.kind}:${c.exerciseId}${c.newToYou ? "*" : ""}`)).toEqual([
      "kept:pull_up", "changed:dips", "added:face_pull", "added:cable_lateral_raise*", "removed:barbell_curl",
    ]);
    expect(d[1]).toMatchObject({ before: { sets: 3, repMin: 6, repMax: 10 }, after: { sets: 4, repMin: 8, repMax: 12 }, reason: "more chest volume" });
  });
});

describe("swapUnavailable", () => {
  it("replaces an exercise with its first doable swap, keeping the plan valid", () => {
    const p = clone(base);
    const target = p.sessions.flatMap((s) => s.exercises).find((e) => LIBRARY_BY_ID[e.exerciseId].swaps.length)!.exerciseId;
    const allowed = new Set(LIBRARY.map((e) => e.id).filter((x) => x !== target));
    const out = swapUnavailable(p, target, { lookup: (id) => LIBRARY_BY_ID[id], allowed });
    expect(out).not.toBeNull();
    expect(JSON.stringify(out)).not.toContain(`"${target}"`);
    for (const s of out!.sessions) for (const e of s.exercises) {
      const b = repBand(LIBRARY_BY_ID[e.exerciseId]);
      expect(e.repMin).toBeGreaterThanOrEqual(b.min);
      expect(e.repMax).toBeLessThanOrEqual(b.max);
    }
  });
  it("returns null when nothing can replace it", () => {
    const p = clone(base);
    const target = p.sessions[0].exercises[0].exerciseId;
    expect(swapUnavailable(p, target, { lookup: (id) => LIBRARY_BY_ID[id], allowed: new Set() })).toBeNull();
  });
});
