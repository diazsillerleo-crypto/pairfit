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
