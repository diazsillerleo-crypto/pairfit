import { describe, expect, it } from "vitest";
import { defaultsIn, EQUIPMENT, EQUIPMENT_BY_ID } from "@/data/equipment";
import { LIBRARY_BY_ID } from "@/engine/library";
import { loadSpecFor, preferredUnit, type OwnedEquipment } from "@/engine/loadspec";
import { convertItem } from "./equipment-units";
import { loadLabel } from "./load-label";

const own = (equipmentId: string, unit: "kg" | "lb" | null = null): OwnedEquipment => ({
  equipmentId, unit, loadMode: null, minLoad: null, step: null, maxLoad: null,
});

describe("gym equipment defaults to lb", () => {
  it("every loaded gym item starts in lb, with a kg version", () => {
    for (const def of EQUIPMENT.filter((e) => e.loaded && e.defaults)) {
      expect(def.defaults!.unit, def.id).toBe("lb");
      const kg = defaultsIn(def, "kg")!;
      expect(kg.unit, def.id).toBe("kg");
      expect(kg.step, def.id).toBeGreaterThan(0);
    }
    expect(defaultsIn(EQUIPMENT_BY_ID.barbell, "kg")).toMatchObject({ min: 20, step: 2.5 });
    expect(defaultsIn(EQUIPMENT_BY_ID.barbell, "lb")).toMatchObject({ min: 45, step: 5 });
  });
  it("preferred unit is what most of your equipment uses, lb if unknown", () => {
    expect(preferredUnit([])).toBe("lb");
    expect(preferredUnit([own("a", "kg"), own("b", "kg"), own("c", "lb")])).toBe("kg");
    expect(preferredUnit([own("a", "kg"), own("b", "lb")])).toBe("lb");
  });
});

describe("switching an item's unit", () => {
  const def = EQUIPMENT_BY_ID.dumbbells;
  it("untouched defaults become the other unit's defaults", () => {
    const lb = { equipmentId: "dumbbells", unit: "lb" as const, loadMode: "per_dumbbell" as const, minLoad: 5, step: 5, maxLoad: null };
    expect(convertItem(def, lb, "kg")).toMatchObject({ unit: "kg", minLoad: 2, step: 2, maxLoad: null });
  });
  it("your own numbers are converted", () => {
    const kg = { equipmentId: "dumbbells", unit: "kg" as const, loadMode: "per_dumbbell" as const, minLoad: 4, step: 2, maxLoad: 40 };
    expect(convertItem(def, kg, "lb")).toMatchObject({ unit: "lb", minLoad: 9, step: 4.5, maxLoad: 88 });
  });
  it("same unit or unloaded items are left alone", () => {
    const item = { equipmentId: "flat_bench", unit: null, loadMode: null, minLoad: null, step: null, maxLoad: null };
    expect(convertItem(EQUIPMENT_BY_ID.flat_bench, item, "kg")).toBe(item);
  });
});

describe("load labels say the unit and what the number means", () => {
  const gym = [own("cable_stack", "lb"), own("dumbbells", "lb"), own("seated_row_machine", "lb"), own("dip_station")];
  const label = (id: string, owned = gym) => {
    const ex = LIBRARY_BY_ID[id];
    return loadLabel(loadSpecFor(ex, owned), { twoStacks: ex.twoStacks, fallbackUnit: "lb" });
  };
  it.each([
    ["cable_fly", "Weight on each stack (lb)"],
    ["low_to_high_cable_fly", "Weight on each stack (lb)"],
    ["rope_pushdown", "Weight on the stack (lb)"],
    ["hammer_curl", "Weight per dumbbell (lb)"],
    ["machine_row", "Total load (lb)"],
    ["weighted_chest_dip", "Added weight (lb)"],
  ])("%s → %s", (id, text) => expect(label(id)).toBe(text));
  it("follows a kg gym", () => {
    expect(label("weighted_chest_dip", [own("dip_belt", "kg")])).toBe("Added weight (kg)");
  });
  it("Gym Monster stays per arm", () => {
    const spec = loadSpecFor(LIBRARY_BY_ID.cable_fly, [{ equipmentId: "speediance_gym_monster", unit: "lb", loadMode: "per_arm", minLoad: 8, step: 1, maxLoad: 100 }]);
    expect(loadLabel(spec, { twoStacks: true, fallbackUnit: "lb" })).toBe("Load per arm (lb)");
  });
});

describe("body-weight moves you can add weight to", () => {
  const gym = [own("dumbbells", "lb"), own("barbell", "lb"), own("flat_bench")];
  it("Bulgarian split squat takes dumbbells, from 0 (body weight)", () => {
    const spec = loadSpecFor(LIBRARY_BY_ID.bulgarian_split_squat, gym);
    expect(spec).toMatchObject({ equipmentId: "dumbbells", unit: "lb", min: 0, step: 5 });
    expect(loadLabel(spec, { fallbackUnit: "lb" })).toBe("Weight per dumbbell (lb)");
  });
  it("uses a barbell when that's what you have", () => {
    expect(loadSpecFor(LIBRARY_BY_ID.bulgarian_split_squat, [own("barbell", "lb")])).toMatchObject({ equipmentId: "barbell", min: 0 });
  });
  it("still offers a load with nothing ticked", () => {
    expect(loadSpecFor(LIBRARY_BY_ID.bulgarian_split_squat, [])).toMatchObject({ equipmentId: "dumbbells", min: 0 });
    expect(loadSpecFor(LIBRARY_BY_ID.dips, [])).toMatchObject({ equipmentId: "dip_belt", min: 0 });
  });
  it("Gym Monster loads a split squat for a home setup", () => {
    const home = [{ equipmentId: "speediance_gym_monster", unit: "lb" as const, loadMode: "per_arm" as const, minLoad: 8, step: 1, maxLoad: 100 }];
    expect(loadSpecFor(LIBRARY_BY_ID.bulgarian_split_squat, home)).toMatchObject({ equipmentId: "speediance_gym_monster", min: 0, step: 1 });
  });
  it("every add-on is real loaded equipment, and squats/lunges/hinges are loadable", () => {
    for (const e of Object.values(LIBRARY_BY_ID)) {
      for (const id of e.addLoad ?? []) expect(EQUIPMENT_BY_ID[id]?.loaded, `${e.id} ${id}`).toBe(true);
      if (["squat", "lunge", "hinge", "hip_thrust"].includes(e.pattern) && !e.requires.flat().some((i) => i.startsWith("speediance_"))) expect(loadSpecFor(e, []), e.id).not.toBeNull();
    }
  });
  it("plain pull-ups and chest dips stay body weight (they have weighted versions)", () => {
    expect(loadSpecFor(LIBRARY_BY_ID.pull_up, [])).toBeNull();
    expect(loadSpecFor(LIBRARY_BY_ID.chest_dip, [])).toBeNull();
  });
});
