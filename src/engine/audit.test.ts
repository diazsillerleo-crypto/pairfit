import { describe, expect, it } from "vitest";
import { auditRoutine, type Routine } from "./audit";
import { LIBRARY_BY_ID } from "./library";
import { TEMPLATES } from "./templates";
import { estimateMinutes } from "./duration";

const ctx = { experience: "1to3" as const, priorityMuscles: [], sessionMinutes: 75, lookup: (id: string) => LIBRARY_BY_ID[id] };

// A typical "bro split": each muscle once a week.
const broSplit: Routine = {
  days: [
    { name: "Chest", exercises: [
      { exerciseId: "barbell_bench_press", sets: 4, repMin: 6, repMax: 10, rir: 1 },
      { exerciseId: "incline_db_press", sets: 4, repMin: 8, repMax: 12, rir: 1 },
      { exerciseId: "pec_deck", sets: 3, repMin: 12, repMax: 15, rir: 0 },
      { exerciseId: "rope_pushdown", sets: 4, repMin: 10, repMax: 15, rir: 0 },
    ] },
    { name: "Back", exercises: [
      { exerciseId: "lat_pulldown_machine", sets: 4, repMin: 8, repMax: 12 },
      { exerciseId: "machine_row", sets: 4, repMin: 8, repMax: 12 },
      { exerciseId: "ez_bar_curl", sets: 4, repMin: 10, repMax: 12 },
    ] },
    { name: "Legs", exercises: [
      { exerciseId: "barbell_back_squat", sets: 4, repMin: 5, repMax: 8, rir: 0 },
      { exerciseId: "leg_press", sets: 4, repMin: 10, repMax: 15 },
      { exerciseId: "leg_curl_machine", sets: 3, repMin: 10, repMax: 15 },
      { exerciseId: "calf_raise_machine", sets: 4, repMin: 10, repMax: 15 },
    ] },
  ],
};

describe("routine audit", () => {
  const a = auditRoutine(broSplit, ctx);
  const codes = (code: string) => a.findings.filter((f) => f.code === code);

  it("counts fractional weekly sets", () => {
    expect(a.weeklySets.chest).toBe(4 + 4 + 3);
    expect(a.weeklySets.quads).toBe(8);
    expect(a.weeklySets.glutes).toBe(4 + 2);
  });
  it("flags muscles trained only once a week", () => {
    expect(codes("muscle_low_frequency").map((f) => f.muscle)).toEqual(expect.arrayContaining(["chest", "quads", "lats"]));
  });
  it("flags untrained muscles", () => {
    expect(codes("muscle_untrained").map((f) => f.muscle)).toEqual(expect.arrayContaining(["side_delts", "abs"]));
  });
  it("flags failure on squats but not on isolation", () => {
    expect(codes("failure_on_no_failure_lift").map((f) => f.exerciseId)).toEqual(["barbell_back_squat"]);
  });
  it("reps outside the usual range are advice only", () => {
    const r = codes("reps_outside_range");
    expect(r.map((f) => f.exerciseId)).toContain("barbell_back_squat");
    expect(r.every((f) => f.severity === "info")).toBe(true);
  });
  it("does not pass", () => {
    expect(a.passes).toBe(false);
  });
  it("the spec's template only gets volume notes it was designed around", () => {
    const t = TEMPLATES[0];
    const res = auditRoutine(
      { days: t.sessions.map((s) => ({ name: s.name, exercises: s.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets[0], repMin: e.repMin, repMax: e.repMax })) })) },
      { ...ctx, experience: "lt1", priorityMuscles: ["glutes"], sessionMinutes: 60 },
    );
    expect(res.findings.filter((f) => f.code === "muscle_low_frequency" && ["glutes", "quads", "hamstrings"].includes(f.muscle!))).toEqual([]);
    expect(res.findings.filter((f) => f.code === "session_too_long")).toEqual([]);
  });
});

describe("duration estimate", () => {
  it("is in a sensible range for a 6-exercise session", () => {
    const items = TEMPLATES[0].sessions[0].exercises.map((e) => ({ exercise: LIBRARY_BY_ID[e.exerciseId], sets: e.sets[0] }));
    const m = estimateMinutes(items);
    expect(m).toBeGreaterThanOrEqual(25); // 12 working sets in weeks 1–2
    expect(m).toBeLessThan(60);
  });
});
