/**
 * Double progression on the equipment's real increments.
 * Hold the load until every working set reaches the top of the rep range at
 * (or above) the target RIR, then add the smallest step.
 */

export interface LoadSpec {
  /** Smallest settable load, in the equipment's display unit. */
  min: number;
  /** Smallest increment, same unit. */
  step: number;
  max?: number;
}

export interface LoggedSet {
  load: number;
  reps: number;
  rir: number | null;
}

export interface Prescription {
  repMin: number;
  repMax: number;
  rirMin: number;
}

export type ProgressionDecision =
  | { action: "increase"; load: number }
  | { action: "hold"; load: number }
  | { action: "start"; load: number };

const EPS = 1e-9;

/** Snap a load onto the equipment grid min + k·step, never below min or above max. */
export function snapLoad(load: number, spec: LoadSpec, mode: "down" | "nearest" | "up" = "nearest"): number {
  if (spec.step <= 0) throw new RangeError("step must be positive");
  const k = (load - spec.min) / spec.step;
  const r = mode === "down" ? Math.floor(k + EPS) : mode === "up" ? Math.ceil(k - EPS) : Math.round(k);
  let v = spec.min + Math.max(0, r) * spec.step;
  if (spec.max !== undefined && v > spec.max + EPS) {
    v = spec.min + Math.floor((spec.max - spec.min) / spec.step + EPS) * spec.step;
  }
  return Math.round(v * 1000) / 1000;
}

export function nextLoad(last: LoggedSet[], rx: Prescription, spec: LoadSpec, startLoad?: number): ProgressionDecision {
  const working = last.filter((s) => s.reps > 0);
  if (working.length === 0) {
    return { action: "start", load: snapLoad(startLoad ?? spec.min, spec) };
  }
  // Use the load most sets were done with (the working load).
  const load = mode(working.map((s) => s.load));
  const atLoad = working.filter((s) => Math.abs(s.load - load) < EPS);
  const allTop = atLoad.every((s) => s.reps >= rx.repMax && (s.rir === null || s.rir >= rx.rirMin));
  const current = snapLoad(load, spec, "down");
  if (allTop && atLoad.length === working.length) {
    const up = snapLoad(current + spec.step, spec, "down");
    if (up > current) return { action: "increase", load: up };
  }
  return { action: "hold", load: current };
}

function mode(xs: number[]): number {
  const counts = new Map<number, number>();
  for (const x of xs) counts.set(x, (counts.get(x) ?? 0) + 1);
  let best = xs[0];
  let n = 0;
  for (const [x, c] of counts) if (c > n || (c === n && x > best)) [best, n] = [x, c];
  return best;
}
