import { EQUIPMENT, type LoadMode, type WeightUnit } from "@/data/equipment";
import type { LoadSpec } from "./progression";
import type { Exercise } from "./types";

/** One owned item with the person's real settings (from onboarding). */
export interface OwnedEquipment {
  equipmentId: string;
  unit: WeightUnit | null;
  loadMode: LoadMode | null;
  minLoad: number | null;
  step: number | null;
  maxLoad: number | null;
}

export interface ExerciseLoad extends LoadSpec {
  unit: WeightUnit;
  loadMode: LoadMode;
  equipmentId: string;
}

const GYM_MONSTER = "speediance_gym_monster";
const DEF_BY_ID = new Map(EQUIPMENT.map((e) => [e.id, e]));

/** Fallback for a custom exercise on equipment we don't know (e.g. a gym machine). */
export const CUSTOM_DEFAULT: ExerciseLoad = { unit: "kg", loadMode: "total", min: 0, step: 2.5, equipmentId: "custom" };

/**
 * How load is set for this exercise with this person's equipment, or null for
 * bodyweight work (reps only). Uses the first owned, loaded item that meets a
 * requirement, with the person's own min/step/max over the catalogue defaults.
 */
/** Equipment whose load is added to your body weight (log only the added weight). */
export const ADDED_WEIGHT = new Set(["dip_belt"]);

export function loadSpecFor(ex: Pick<Exercise, "requires" | "id">, owned: OwnedEquipment[]): ExerciseLoad | null {
  const byId = new Map(owned.map((o) => [o.equipmentId, o]));
  for (const group of ex.requires) {
    for (const raw of group) {
      // Speediance accessories (barbell, handles, rope, straps) are loaded by the Gym Monster itself.
      const id = raw.startsWith("speediance_") && byId.has(raw) && byId.has(GYM_MONSTER) ? GYM_MONSTER : raw;
      const def = DEF_BY_ID.get(id);
      const mine = byId.get(id);
      if (!def?.loaded || !def.defaults || !mine) continue;
      const d = def.defaults;
      const step = mine.step && mine.step > 0 ? mine.step : d.step;
      return {
        equipmentId: id,
        unit: mine.unit ?? d.unit,
        loadMode: mine.loadMode ?? d.loadMode,
        min: mine.minLoad ?? d.min,
        step,
        max: mine.maxLoad ?? d.max,
      };
    }
  }
  // You do this exercise but didn't tick its loaded equipment (e.g. a dip belt): use the catalogue defaults.
  for (const group of ex.requires) {
    for (const id of group) {
      const def = DEF_BY_ID.get(id);
      if (!def?.loaded || !def.defaults || id.startsWith("speediance_")) continue;
      const d = def.defaults;
      return { equipmentId: id, unit: d.unit, loadMode: d.loadMode, min: d.min, step: d.step, max: d.max };
    }
  }
  // Your own exercises are almost always a machine or free weight: log a load (0 is fine).
  if (ex.id.startsWith("custom:")) return CUSTOM_DEFAULT;
  return null;
}
