import { defaultsIn, EQUIPMENT, type LoadMode, type WeightUnit } from "@/data/equipment";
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

/** The unit most of your equipment uses (lb when there's nothing to go on: most gyms are in lb). */
export function preferredUnit(owned: Pick<OwnedEquipment, "unit">[]): WeightUnit {
  let kg = 0;
  let lb = 0;
  for (const o of owned) {
    if (o.unit === "kg") kg++;
    else if (o.unit === "lb") lb++;
  }
  return kg > lb ? "kg" : "lb";
}

/** Fallback for a custom exercise on equipment we don't know (e.g. a gym machine). */
export function customDefault(unit: WeightUnit): ExerciseLoad {
  return { unit, loadMode: "total", min: 0, step: unit === "lb" ? 5 : 2.5, equipmentId: "custom" };
}

/**
 * How load is set for this exercise with this person's equipment, or null for
 * bodyweight work (reps only). Uses the first owned, loaded item that meets a
 * requirement, with the person's own min/step/max over the catalogue defaults.
 */
/** Equipment whose load is added to your body weight (log only the added weight). */
export const ADDED_WEIGHT = new Set(["dip_belt"]);

export function loadSpecFor(ex: Pick<Exercise, "requires" | "id" | "addLoad">, owned: OwnedEquipment[]): ExerciseLoad | null {
  const byId = new Map(owned.map((o) => [o.equipmentId, o]));
  // Required equipment first, then the weight you can optionally add (dumbbells on a split squat, a belt on dips).
  const candidates: { id: string; optional: boolean }[] = [
    ...ex.requires.flat().map((id) => ({ id, optional: false })),
    ...(ex.addLoad ?? []).map((id) => ({ id, optional: true })),
  ];
  // Optional weight can always be 0: you may do the move with body weight only.
  const floor = (optional: boolean, min: number) => (optional ? 0 : min);
  for (const { id: raw, optional } of candidates) {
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
      min: floor(optional, mine.minLoad ?? d.min),
      step,
      max: mine.maxLoad ?? d.max,
    };
  }
  // You do this exercise but didn't tick its loaded equipment (e.g. a dip belt): use the catalogue defaults.
  for (const { id, optional } of candidates) {
    const def = DEF_BY_ID.get(id);
    if (!def?.loaded || !def.defaults || id.startsWith("speediance_")) continue;
    const d = defaultsIn(def, preferredUnit(owned))!;
    return { equipmentId: id, unit: d.unit, loadMode: d.loadMode, min: floor(optional, d.min), step: d.step, max: d.max };
  }
  // Your own exercises are almost always a machine or free weight: log a load (0 is fine).
  if (ex.id.startsWith("custom:")) return customDefault(preferredUnit(owned));
  return null;
}
