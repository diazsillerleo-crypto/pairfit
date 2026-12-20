import { describe, expect, it } from "vitest";
import { LIBRARY, LIBRARY_BY_ID, searchExercises } from "./library";

// Leo's routine, typed the way he wrote it, and the library entry each should find.
const LEO: [string, string][] = [
  ["weighted dips", "weighted_chest_dip"],
  ["low-to-high cable chest flys", "low_to_high_cable_fly"],
  ["low rows machine", "machine_row"],
  ["cable lateral raises", "single_arm_cable_lateral_raise"],
  ["shoulder press", "machine_shoulder_press"],
  ["leg extensions", "leg_extension_machine"],
  ["bulgarian squats", "bulgarian_split_squat"],
  ["romanian deadlift", "barbell_rdl"],
  ["seated leg curl", "leg_curl_machine"],
  ["standing calf raises", "standing_calf_raise"],
  ["standing calf raises", "calf_raise_machine"],
  ["hack squat", "hack_squat"],
  ["leg press", "leg_press"],
  ["cable ab crunches", "kneeling_cable_crunch"],
  ["Mid / Conventional Cable Fly", "cable_fly"],
  ["High-to-Low Cable Fly", "high_to_low_cable_fly"],
  ["Kneeling High-to-Low Fly", "kneeling_high_to_low_cable_fly"],
  ["back extensions", "back_extension"],
  ["cable tricep overhead extension single handed", "single_arm_overhead_cable_extension"],
  ["cable tricep extension single handed", "single_arm_cable_pushdown"],
  ["dumbbell pullover", "db_pullover"],
  ["cable curls single handed", "single_arm_cable_curl"],
  ["reverse curl", "reverse_curl"],
  ["dumbbell hammer curl", "hammer_curl"],
  ["deadhangs", "dead_hang"],
];

describe("exercise search", () => {
  it.each(LEO)("“%s” finds %s", (query, id) => {
    expect(searchExercises(LIBRARY, query).map((e) => e.id)).toContain(id);
  });
  it("matches words in any order and ignores hyphens", () => {
    expect(searchExercises(LIBRARY, "pullup").map((e) => e.id)).toContain("pull_up");
    expect(searchExercises(LIBRARY, "fly cable").map((e) => e.id)).toContain("cable_fly");
  });
  it("still narrows results", () => {
    expect(searchExercises(LIBRARY, "dead hang").map((e) => e.id)).toEqual(["dead_hang"]);
    expect(searchExercises(LIBRARY, "zzz")).toEqual([]);
    expect(searchExercises(LIBRARY, "  ")).toHaveLength(LIBRARY.length);
  });
});

describe("exercises added for Leo's routine", () => {
  it("single-handed moves count each side", () => {
    for (const id of ["single_arm_overhead_cable_extension", "single_arm_cable_pushdown", "single_arm_cable_curl"]) {
      expect(LIBRARY_BY_ID[id].perSide, id).toBe(true);
    }
  });
  it("prime movers", () => {
    expect(LIBRARY_BY_ID.low_to_high_cable_fly.muscles.chest).toBe(1);
    expect(LIBRARY_BY_ID.high_to_low_cable_fly.muscles.chest).toBe(1);
    expect(LIBRARY_BY_ID.kneeling_high_to_low_cable_fly.muscles.chest).toBe(1);
    expect(LIBRARY_BY_ID.db_pullover.muscles).toEqual({ lats: 1, chest: 0.5 });
    expect(LIBRARY_BY_ID.reverse_curl.muscles).toEqual({ forearms: 1, biceps: 0.5 });
    expect(LIBRARY_BY_ID.dead_hang.muscles.forearms).toBe(1);
  });
  it("holds are timed in seconds", () => {
    for (const id of ["dead_hang", "plank", "side_plank"]) expect(LIBRARY_BY_ID[id].timed, id).toBe(true);
    expect(LIBRARY_BY_ID.pull_up.timed).toBeUndefined();
  });
});
