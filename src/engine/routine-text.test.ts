import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LIBRARY } from "./library";
import { importProblems, parseRoutineText } from "./routine-text";
import type { Exercise } from "./types";

const legRaise: Exercise = { ...LIBRARY.find((e) => e.id === "kneeling_cable_crunch")!, id: "custom_abc", name: "Leg raises", aliases: [] };
const pool = [legRaise, ...LIBRARY];

const TABLE = `# My week

## Monday: Upper

| Exercise | Sets × reps | First week back | RIR | Rest | App ID |
|---|---|---|---|---|---|
| Weighted chest dip (lean forward) | 4 × 5–8 | 3 × 5–8 | 1–2 | 2–3 min | weighted_chest_dip |
| Incline dumbbell press | 3 × 8–12 | 2 × 8–12 | 1–2 | 2–3 min | incline_db_press |

## Wednesday: Push

| Exercise | Sets × reps | First week back | RIR | Rest | App ID |
|---|---|---|---|---|---|
| Leg raises | 4 × 10–15 | 3 × 10–15 | 1–2 | 60–90 s | his existing custom exercise |
| Dead hang | 2 × 20–45 s | 2 × 20–45 s | Stop | 60–90 s | dead_hang |

## Notes
- After 4 good weeks, abs can go from 12 to about 14 sets a week.
- Wednesday chest dips and Thursday pull-ups are the lighter day.
`;

describe("parseRoutineText", () => {
  it("reads a markdown table exactly: first sets column, ids, custom names", () => {
    const days = parseRoutineText(TABLE, pool);
    expect(days.map((d) => [d.name, d.weekday])).toEqual([["Upper", 1], ["Push", 3]]);
    expect(days[0].exercises.map((e) => [e.exerciseId, e.match, e.sets, e.repMin, e.repMax])).toEqual([
      ["weighted_chest_dip", "id", 4, 5, 8],
      ["incline_db_press", "id", 3, 8, 12],
    ]);
    expect(days[1].exercises.map((e) => [e.exerciseId, e.match, e.sets, e.repMin, e.repMax])).toEqual([
      ["custom_abc", "name", 4, 10, 15],
      ["dead_hang", "id", 2, 20, 45],
    ]);
    expect(importProblems(days)).toEqual([]);
  });

  it("reads plain lists in other spellings", () => {
    const days = parseRoutineText("Mon - Push\n- Chest dip (lean forward) 3x8-12\n- Machine shoulder press: 3 sets of 10\nTue legs\nHack squat 4 x 6 to 10\nBlorp machine 3x10", pool);
    expect(days.map((d) => [d.name, d.weekday, d.exercises.length])).toEqual([["Push", 1, 2], ["legs", 2, 2]]);
    expect(days[0].exercises[1]).toMatchObject({ exerciseId: "machine_shoulder_press", sets: 3, repMin: 10, repMax: 10 });
    expect(days[1].exercises[0]).toMatchObject({ exerciseId: "hack_squat", sets: 4, repMin: 6, repMax: 10 });
    expect(days[1].exercises[1]).toMatchObject({ exerciseId: null, match: "none" });
    expect(importProblems(days)).toEqual(["unmatched:legs:Blorp machine"]);
  });

  it("flags days without a weekday and repeated weekdays", () => {
    const days = parseRoutineText("Day 1: Push\nHack squat 3x10\nDay 2: Pull\nPull-up 3x8\nMonday\nLeg press 3x10\nMon\nLeg press 3x10", pool);
    expect(importProblems(days)).toEqual(["weekday:Push", "weekday:Pull", "duplicate:Mon"]);
  });

  it("returns nothing for text without sets and reps", () => {
    expect(parseRoutineText("I go to the gym on Mondays", pool)).toEqual([]);
    expect(importProblems([])).toEqual(["no_days"]);
  });

  const file = "/mnt/project-files/pairfit/leo-new-week.md";
  it.runIf(existsSync(file))("reads the approved week file exactly", () => {
    const days = parseRoutineText(readFileSync(file, "utf8"), pool);
    expect(days.map((d) => `${d.weekday}:${d.name}:${d.exercises.length}`)).toEqual(["1:Upper:7", "2:Lower:5", "3:Push:8", "4:Pull:9", "5:Legs:8"]);
    expect(importProblems(days)).toEqual([]);
    const thu = days[3].exercises.map((e) => `${e.exerciseId} ${e.sets}x${e.repMin}-${e.repMax}`);
    expect(thu).toContain("single_arm_cable_lateral_raise 3x12-20");
    expect(thu).toContain("dead_hang 2x20-45");
    expect(days[2].exercises[7]).toMatchObject({ exerciseId: "custom_abc", sets: 4, repMin: 10, repMax: 15 });
  });
});
