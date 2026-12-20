import type { LoadMode, WeightUnit } from "@/data/equipment";
import { ADDED_WEIGHT } from "@/engine/loadspec";
import { t } from "@/i18n";

/**
 * What the load number means, with its unit, e.g. "Load per arm (lb)" or
 * "Weight on each stack (lb)". Shared by the routine screen and the logger.
 */
export function loadLabel(
  load: { equipmentId: string; loadMode: LoadMode; unit: WeightUnit } | null,
  opts: { twoStacks?: boolean; fallbackUnit: WeightUnit },
): string {
  const unit = load?.unit ?? opts.fallbackUnit;
  if (!load) return t("load.bodyweight", { unit });
  if (ADDED_WEIGHT.has(load.equipmentId)) return t("load.added", { unit });
  if (load.equipmentId === "cable_stack") return t(opts.twoStacks ? "load.eachStack" : "load.stack", { unit });
  if (load.loadMode === "per_arm") return t("load.perArm", { unit });
  if (load.loadMode === "per_dumbbell") return t("load.perDumbbell", { unit });
  return t("load.total", { unit });
}
