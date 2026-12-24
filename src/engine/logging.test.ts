import { describe, expect, it } from "vitest";
import { addDays, blockWeek, daysBetween, localDate, weekdayOf } from "./calendar";
import { LIBRARY_BY_ID } from "./library";
import { loadSpecFor } from "./loadspec";
import { bestKey, e1rm, findPrs, updateBests } from "./records";
import { chooseSplit } from "./split";
import { buildStarterPlan } from "./starter";
import { computeStreak } from "./streak";
import { isPaused, pausedDaysBetween, resumeEnd } from "./pauses";
import { TEMPLATES } from "./templates";

const lookup = (id: string) => LIBRARY_BY_ID[id];
const SPEEDIANCE = ["speediance_gym_monster", "speediance_barbell", "speediance_handles", "speediance_rope", "speediance_ankle_straps", "flat_bench"];

describe("calendar", () => {
  it("formats local dates in Monterrey time", () => {
    // 02:00 UTC on the 16th is still the evening of the 15th in Monterrey (UTC−6).
    expect(localDate(new Date("2026-12-16T02:00:00Z"), "America/Monterrey")).toBe("2026-12-15");
  });
  it("weekdays, adding days, block weeks", () => {
    expect(weekdayOf("2026-12-14")).toBe(1); // Monday
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(daysBetween("2026-12-14", "2026-12-28")).toBe(14);
    expect(blockWeek("2026-12-14", "2026-12-14")).toBe(1);
    expect(blockWeek("2026-12-14", "2026-12-20")).toBe(1);
    expect(blockWeek("2026-12-14", "2026-12-21")).toBe(2);
    expect(blockWeek("2026-12-14", "2027-06-01")).toBe(12);
  });
});

describe("load spec", () => {
  it("uses her Gym Monster settings for a cable exercise", () => {
    const spec = loadSpecFor(lookup("cable_goblet_squat"), [
      { equipmentId: "speediance_gym_monster", unit: "lb", loadMode: "per_arm", minLoad: 8, step: 1, maxLoad: 100 },
    ]);
    expect(spec).toMatchObject({ unit: "lb", loadMode: "per_arm", min: 8, step: 1, max: 100 });
  });
  it("Speediance barbell moves are loaded by the Gym Monster", () => {
    const spec = loadSpecFor(lookup("barbell_rdl"), [
      { equipmentId: "speediance_gym_monster", unit: "lb", loadMode: "per_arm", minLoad: 8, step: 1, maxLoad: 100 },
      { equipmentId: "speediance_barbell", unit: null, loadMode: null, minLoad: null, step: null, maxLoad: null },
    ]);
    expect(spec).toMatchObject({ unit: "lb", min: 8, step: 1, equipmentId: "speediance_gym_monster" });
  });
  it("falls back to catalogue defaults and is null for bodyweight", () => {
    const spec = loadSpecFor(lookup("cable_goblet_squat"), [
      { equipmentId: "cable_stack", unit: null, loadMode: null, minLoad: null, step: null, maxLoad: null },
    ]);
    expect(spec).toMatchObject({ unit: "lb", min: 5, step: 5 });
    expect(loadSpecFor(lookup("plank"), [])).toBeNull();
  });
  it("weighted dips and pull-ups log the added weight, even if the belt wasn't ticked, in your gym's unit", () => {
    for (const id of ["weighted_chest_dip", "weighted_pull_up"]) {
      expect(loadSpecFor(lookup(id), [])).toMatchObject({ equipmentId: "dip_belt", unit: "lb", min: 0, step: 5 });
    }
    const kgGym = [{ equipmentId: "dumbbells", unit: "kg" as const, loadMode: null, minLoad: 2, step: 2, maxLoad: null }];
    expect(loadSpecFor(lookup("weighted_chest_dip"), kgGym)).toMatchObject({ equipmentId: "dip_belt", unit: "kg", min: 0, step: 2.5 });
    expect(loadSpecFor(lookup("chest_dip"), [])).toBeNull(); // body weight only
  });
  it("chest dips count as chest work, triceps dips as triceps work", () => {
    expect(lookup("chest_dip").muscles).toMatchObject({ chest: 1, triceps: 0.5, front_delts: 0.5 });
    expect(lookup("weighted_chest_dip").muscles.chest).toBe(1);
    expect(lookup("dips").muscles).toMatchObject({ triceps: 1, chest: 0.5 });
    expect(lookup("weighted_pull_up").muscles).toMatchObject({ lats: 1, upper_back: 0.5, biceps: 0.5 });
  });
  it("custom exercises get a load from 0 in your gym's unit", () => {
    expect(loadSpecFor({ id: "custom:x", requires: [["belt_squat"]] }, [])).toMatchObject({ unit: "lb", min: 0, step: 5 });
    const kgGym = [{ equipmentId: "barbell", unit: "kg" as const, loadMode: null, minLoad: 20, step: 2.5, maxLoad: null }];
    expect(loadSpecFor({ id: "custom:y", requires: [] }, kgGym)).toMatchObject({ unit: "kg", step: 2.5 });
  });
});

describe("personal records", () => {
  it("Epley e1rm, capped at 12 reps", () => {
    expect(e1rm(100, 5)).toBeCloseTo(116.7, 1);
    expect(e1rm(50, 20)).toBe(e1rm(50, 12));
    expect(e1rm(0, 10)).toBe(0);
  });
  it("first time is a baseline, not a PR; then only real improvements count", () => {
    const sets = [{ exerciseId: "squat", loadKg: 60, reps: 8 }];
    expect(findPrs(sets, {})).toEqual([]);
    const bests = updateBests({}, sets);
    expect(findPrs([{ exerciseId: "squat", loadKg: 60, reps: 8 }], bests)).toEqual([]);
    const prs = findPrs(
      [
        { exerciseId: "squat", loadKg: 60, reps: 9 },
        { exerciseId: "squat", loadKg: 62.5, reps: 9 },
      ],
      bests,
    );
    expect(prs).toHaveLength(1);
    expect(prs[0]).toMatchObject({ kind: "e1rm", loadKg: 62.5, reps: 9 });
  });
  it("bodyweight lifts track reps", () => {
    const bests = { [bestKey("push_up", "reps")]: 10 };
    expect(findPrs([{ exerciseId: "push_up", loadKg: null, reps: 12 }], bests)).toMatchObject([{ kind: "reps", value: 12, previous: 10 }]);
  });
});

describe("streak", () => {
  // Mon/Wed/Fri plan. 2026-12-07 is a Monday.
  const plan = [1, 3, 5];
  it("counts planned days done in a row", () => {
    expect(computeStreak(plan, ["2026-12-07", "2026-12-09", "2026-12-11"], "2026-12-12")).toEqual({ current: 3, best: 3 });
  });
  it("a make-up session before the next planned day keeps it alive", () => {
    // Wednesday missed, done Thursday instead.
    expect(computeStreak(plan, ["2026-12-07", "2026-12-10", "2026-12-11"], "2026-12-12").current).toBe(3);
  });
  it("a missed planned day resets it; best is kept", () => {
    const r = computeStreak(plan, ["2026-12-07", "2026-12-09", "2026-12-14"], "2026-12-15");
    expect(r).toEqual({ current: 1, best: 2 });
  });
  it("today not yet trained doesn't break it", () => {
    expect(computeStreak(plan, ["2026-12-07", "2026-12-09", "2026-12-11"], "2026-12-14").current).toBe(3);
  });
  it("no plan or no workouts → 0", () => {
    expect(computeStreak([], ["2026-12-07"], "2026-12-08")).toEqual({ current: 0, best: 0 });
    expect(computeStreak(plan, [], "2026-12-08")).toEqual({ current: 0, best: 0 });
  });
});

describe("starter plan", () => {
  const template = TEMPLATES[0];
  it("Speediance, 4 days: the template on the split's days, all doable", () => {
    const split = chooseSplit({ experience: "none", trainingWeekdays: [1, 2, 4, 5, 6], maxSessions: 5 });
    const plan = buildStarterPlan({ split, routine: null, template, owned: SPEEDIANCE, lookup });
    expect(plan.basis).toBe("template");
    expect(plan.sessions.map((s) => s.name)).toEqual(["Lower A", "Upper A", "Lower B", "Upper B"]);
    expect(plan.sessions.map((s) => s.weekday)).toEqual(split.weekdays);
    for (const s of plan.sessions) expect(s.exercises.length).toBeGreaterThanOrEqual(4);
  });
  it("3 days: full-body sessions", () => {
    const split = chooseSplit({ experience: "none", trainingWeekdays: [1, 3, 5], maxSessions: 3 });
    const plan = buildStarterPlan({ split, routine: null, template, owned: SPEEDIANCE, lookup });
    expect(plan.sessions.map((s) => s.name)).toEqual(["Full body A", "Full body B", "Full body C"]);
  });
  it("your routine is used as-is, with your loads and days", () => {
    const split = chooseSplit({ experience: "1to3", trainingWeekdays: [1, 2, 4, 5], maxSessions: 4 });
    const plan = buildStarterPlan({
      split,
      template,
      owned: [],
      lookup,
      routine: {
        days: [
          { name: "Pull", weekday: 4, exercises: [{ exerciseId: "seated_cable_row", sets: 3, repMin: 8, repMax: 12, load: 50 }] },
          { name: "Push", weekday: null, exercises: [{ exerciseId: "barbell_bench_press", sets: 4, repMin: 6, repMax: 10, load: 70 }] },
          { name: "Empty", exercises: [] },
        ],
      },
    });
    expect(plan.basis).toBe("routine");
    expect(plan.sessions.map((s) => [s.name, s.weekday])).toEqual([
      ["Push", 1],
      ["Pull", 4],
    ]);
    expect(plan.sessions[0].exercises[0]).toMatchObject({ sets: [4, 4, 4, 4], startLoad: 70, repMin: 6 });
  });
});

describe("pauses", () => {
  // Mon/Wed/Fri plan.
  const plan = [1, 3, 5];
  it("planned days in a break are skipped, not missed", () => {
    // Trained Mon 7, Wed 9, Fri 11 Dec; break 14–20 Dec; back Mon 21.
    const dates = ["2026-12-07", "2026-12-09", "2026-12-11", "2026-12-21"];
    expect(computeStreak(plan, dates, "2026-12-21").current).toBe(1);
    expect(computeStreak(plan, dates, "2026-12-21", [{ from: "2026-12-14", to: "2026-12-20" }]).current).toBe(4);
    // Still on the break (open): the streak holds at 3.
    expect(computeStreak(plan, dates.slice(0, 3), "2026-12-18", [{ from: "2026-12-14", to: null }]).current).toBe(3);
  });
  it("a day missed before the break can't be made up after it", () => {
    const dates = ["2026-12-07", "2026-12-09", "2026-12-21"]; // missed Fri 11
    expect(computeStreak(plan, dates, "2026-12-21", [{ from: "2026-12-12", to: "2026-12-20" }]).current).toBe(1);
  });
  it("the plan week stays put during a break", () => {
    expect(blockWeek("2026-12-07", "2026-12-21")).toBe(3);
    expect(blockWeek("2026-12-07", "2026-12-21", [{ from: "2026-12-14", to: "2026-12-20" }])).toBe(2);
    expect(blockWeek("2026-12-07", "2026-12-30", [{ from: "2026-12-14", to: null }])).toBe(2);
    expect(blockWeek("2027-01-04", "2026-12-30", [{ from: "2026-12-21", to: null }])).toBe(1);
  });
  it("counts paused days and where a resume ends", () => {
    expect(pausedDaysBetween("2026-12-01", "2026-12-31", [{ from: "2026-12-24", to: "2027-01-03" }])).toBe(8);
    expect(resumeEnd({ from: "2026-12-21", to: null }, "2027-01-05")).toBe("2027-01-04");
    expect(resumeEnd({ from: "2027-01-05", to: null }, "2027-01-05")).toBeNull();
    expect(isPaused("2026-12-25", [{ from: "2026-12-21", to: null }])).toBe(true);
  });
});
