/**
 * Equipment catalogue: defaults only. Each user's real minimum load and
 * smallest step are stored per user (user_equipment) after onboarding.
 * Loads are in the item's display unit; `kg` conversions happen in engine/units.ts.
 */
export type LoadMode = "per_arm" | "total" | "per_dumbbell" | "bodyweight";
export type WeightUnit = "kg" | "lb";
export type SetupKind = "commercial_gym" | "home_speediance" | "home_other";

export interface EquipmentDef {
  id: string;
  name: string;
  group: "speediance" | "speediance_accessory" | "free_weights" | "cables" | "machines" | "benches_racks" | "small";
  /** Whether you set a load on it at all. */
  loaded: boolean;
  defaults?: { unit: WeightUnit; loadMode: LoadMode; min: number; step: number; max?: number };
  /** Which setups show it in the onboarding checklist. */
  setups: SetupKind[];
}

const GYM: SetupKind[] = ["commercial_gym"];
const HOME: SetupKind[] = ["home_speediance", "home_other"];
const ALL: SetupKind[] = ["commercial_gym", "home_speediance", "home_other"];

export const EQUIPMENT: EquipmentDef[] = [
  {
    id: "speediance_gym_monster",
    name: "Speediance Gym Monster",
    group: "speediance",
    loaded: true,
    // Spec: starts at 8 lb per arm, 1 lb steps. Replaced by her own answers in onboarding.
    defaults: { unit: "lb", loadMode: "per_arm", min: 8, step: 1, max: 100 },
    setups: ["home_speediance"],
  },
  { id: "speediance_barbell", name: "Speediance adjustable barbell", group: "speediance_accessory", loaded: false, setups: ["home_speediance"] },
  { id: "speediance_handles", name: "Speediance handles", group: "speediance_accessory", loaded: false, setups: ["home_speediance"] },
  { id: "speediance_rope", name: "Speediance tricep rope", group: "speediance_accessory", loaded: false, setups: ["home_speediance"] },
  { id: "speediance_ankle_straps", name: "Speediance ankle straps", group: "speediance_accessory", loaded: false, setups: ["home_speediance"] },

  { id: "barbell", name: "Barbell and plates", group: "free_weights", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 45, step: 5 }, setups: ALL },
  { id: "ez_bar", name: "EZ curl bar", group: "free_weights", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 20, step: 5 }, setups: GYM },
  { id: "dumbbells", name: "Dumbbells", group: "free_weights", loaded: true, defaults: { unit: "lb", loadMode: "per_dumbbell", min: 5, step: 5 }, setups: ALL },
  { id: "kettlebells", name: "Kettlebells", group: "free_weights", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 10, step: 5 }, setups: ALL },

  { id: "cable_stack", name: "Cable machine (weight stack)", group: "cables", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 5, step: 5 }, setups: GYM },
  { id: "lat_pulldown_machine", name: "Lat pulldown", group: "cables", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 10, step: 10 }, setups: GYM },
  { id: "seated_row_machine", name: "Seated row machine", group: "machines", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 10, step: 10 }, setups: GYM },
  { id: "chest_press_machine", name: "Chest press machine", group: "machines", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 10, step: 10 }, setups: GYM },
  { id: "shoulder_press_machine", name: "Shoulder press machine", group: "machines", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 10, step: 10 }, setups: GYM },
  { id: "pec_deck", name: "Pec deck / rear delt machine", group: "machines", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 10, step: 10 }, setups: GYM },
  { id: "lateral_raise_machine", name: "Lateral raise machine", group: "machines", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 5, step: 5 }, setups: GYM },
  { id: "leg_press", name: "Leg press", group: "machines", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 0, step: 10 }, setups: GYM },
  { id: "hack_squat", name: "Hack squat", group: "machines", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 0, step: 10 }, setups: GYM },
  { id: "smith_machine", name: "Smith machine", group: "machines", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 0, step: 5 }, setups: GYM },
  { id: "leg_extension_machine", name: "Leg extension", group: "machines", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 10, step: 10 }, setups: GYM },
  { id: "leg_curl_machine", name: "Seated leg curl", group: "machines", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 10, step: 10 }, setups: GYM },
  { id: "lying_leg_curl", name: "Lying leg curl", group: "machines", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 10, step: 10 }, setups: GYM },
  { id: "hip_thrust_machine", name: "Hip thrust machine", group: "machines", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 0, step: 10 }, setups: GYM },
  { id: "hip_abduction_machine", name: "Hip abduction machine", group: "machines", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 10, step: 10 }, setups: GYM },
  { id: "hip_adduction_machine", name: "Hip adduction machine", group: "machines", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 10, step: 10 }, setups: GYM },
  { id: "calf_raise_machine", name: "Calf raise machine", group: "machines", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 10, step: 10 }, setups: GYM },
  { id: "assisted_pullup", name: "Assisted pull-up machine", group: "machines", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 10, step: 10 }, setups: GYM },
  { id: "back_extension_bench", name: "Back extension bench", group: "benches_racks", loaded: false, setups: GYM },
  { id: "dip_station", name: "Dip station", group: "benches_racks", loaded: false, setups: GYM },

  { id: "flat_bench", name: "Flat bench", group: "benches_racks", loaded: false, setups: ALL },
  { id: "adjustable_bench", name: "Adjustable bench", group: "benches_racks", loaded: false, setups: ALL },
  { id: "rack", name: "Squat rack", group: "benches_racks", loaded: false, setups: ALL },
  { id: "pull_up_bar", name: "Pull-up bar", group: "benches_racks", loaded: false, setups: ALL },
  // Added weight for dips and pull-ups (the load you log is what hangs from the belt).
  { id: "dip_belt", name: "Dip belt or weight vest", group: "small", loaded: true, defaults: { unit: "lb", loadMode: "total", min: 0, step: 5 }, setups: ALL },
  { id: "bands", name: "Resistance bands", group: "small", loaded: false, setups: HOME },
  { id: "step", name: "Step / box", group: "small", loaded: false, setups: HOME },
];

export const EQUIPMENT_BY_ID: Record<string, EquipmentDef> = Object.fromEntries(EQUIPMENT.map((e) => [e.id, e]));

/** Sensible starting checklist per setup (user edits it). */
export const DEFAULT_SELECTION: Record<SetupKind, string[]> = {
  commercial_gym: EQUIPMENT.filter((e) => e.setups.includes("commercial_gym")).map((e) => e.id),
  home_speediance: [
    "speediance_gym_monster",
    "speediance_barbell",
    "speediance_handles",
    "speediance_rope",
    "speediance_ankle_straps",
    "flat_bench",
  ],
  home_other: ["dumbbells", "flat_bench", "bands"],
};

/** The same defaults for people whose gym uses kg (gym items above default to lb). */
const KG_DEFAULTS: Record<string, { min: number; step: number }> = {
  barbell: { min: 20, step: 2.5 },
  ez_bar: { min: 10, step: 2.5 },
  dumbbells: { min: 2, step: 2 },
  kettlebells: { min: 8, step: 4 },
  cable_stack: { min: 2.5, step: 2.5 },
  lat_pulldown_machine: { min: 5, step: 5 },
  seated_row_machine: { min: 5, step: 5 },
  chest_press_machine: { min: 5, step: 5 },
  shoulder_press_machine: { min: 5, step: 5 },
  pec_deck: { min: 5, step: 5 },
  lateral_raise_machine: { min: 5, step: 2.5 },
  leg_press: { min: 0, step: 5 },
  hack_squat: { min: 0, step: 5 },
  smith_machine: { min: 0, step: 2.5 },
  leg_extension_machine: { min: 5, step: 5 },
  leg_curl_machine: { min: 5, step: 5 },
  lying_leg_curl: { min: 5, step: 5 },
  hip_thrust_machine: { min: 0, step: 5 },
  hip_abduction_machine: { min: 5, step: 5 },
  hip_adduction_machine: { min: 5, step: 5 },
  calf_raise_machine: { min: 5, step: 5 },
  assisted_pullup: { min: 5, step: 5 },
  dip_belt: { min: 0, step: 2.5 },
};

/** Catalogue defaults in the unit the person picked. */
export function defaultsIn(def: EquipmentDef, unit: WeightUnit): EquipmentDef["defaults"] {
  const d = def.defaults;
  if (!d || d.unit === unit) return d;
  const kg = KG_DEFAULTS[def.id];
  if (unit === "kg" && kg) return { ...d, unit, min: kg.min, step: kg.step, max: undefined };
  // No table entry (e.g. the Gym Monster): convert and round to a usable step.
  const f = unit === "kg" ? 0.45359237 : 1 / 0.45359237;
  const r = (v: number) => Math.round(v * f * 2) / 2;
  return { ...d, unit, min: r(d.min), step: Math.max(0.5, r(d.step)), max: d.max === undefined ? undefined : r(d.max) };
}
