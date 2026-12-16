export const LB_PER_KG = 2.2046226218;

export function toKg(value: number, unit: "kg" | "lb"): number {
  return unit === "kg" ? value : value / LB_PER_KG;
}
export function fromKg(kg: number, unit: "kg" | "lb"): number {
  return unit === "kg" ? kg : kg * LB_PER_KG;
}
/** Display rounding: kg to 0.5, lb to whole numbers. */
export function roundForDisplay(value: number, unit: "kg" | "lb"): number {
  return unit === "kg" ? Math.round(value * 2) / 2 : Math.round(value);
}
