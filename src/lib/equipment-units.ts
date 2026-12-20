import { defaultsIn, type EquipmentDef, type WeightUnit } from "@/data/equipment";
import type { EquipmentItem } from "@/lib/onboarding-schemas";

const KG_PER_LB = 0.45359237;

/** Switch one item to another unit: untouched defaults become that unit's defaults, your own numbers are converted. */
export function convertItem(def: EquipmentDef, item: EquipmentItem, unit: WeightUnit): EquipmentItem {
  if (!def.loaded || !def.defaults || item.unit === unit) return item;
  const from = item.unit ?? def.defaults.unit;
  const oldD = defaultsIn(def, from)!;
  const newD = defaultsIn(def, unit)!;
  const f = unit === "kg" ? KG_PER_LB : 1 / KG_PER_LB;
  const conv = (v: number | null) => (v === null ? null : Math.round(v * f * 2) / 2);
  const untouched = item.minLoad === oldD.min && item.step === oldD.step;
  return {
    ...item,
    unit,
    minLoad: untouched ? newD.min : conv(item.minLoad),
    step: untouched ? newD.step : Math.max(0.5, conv(item.step) ?? newD.step),
    maxLoad: conv(item.maxLoad),
  };
}
