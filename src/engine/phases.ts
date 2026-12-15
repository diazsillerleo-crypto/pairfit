import type { Phase } from "./types";

export const BLOCK_WEEKS = 12;

/** Week 1–12 → phase index. */
export function phaseForWeek(week: number): Phase {
  if (!Number.isInteger(week) || week < 1 || week > BLOCK_WEEKS) {
    throw new RangeError(`week must be 1–${BLOCK_WEEKS}, got ${week}`);
  }
  if (week <= 2) return 0;
  if (week <= 4) return 1;
  if (week <= 8) return 2;
  return 3;
}

export interface RirTarget {
  min: number;
  max: number;
  /** Isolation only, weeks 9–12: the last set may go to 0. */
  lastSetMayReachZero: boolean;
}

/**
 * Target reps in reserve.
 * W1–2: 3–4 everything. W3–4: 2–3. W5–8: compounds 2, isolation 1–2.
 * W9–12: compounds 1–2, isolation 1 (last set may be 0).
 * Exercises flagged never-to-failure (squats, deadlift variations, split squats,
 * hip thrusts) never go below RIR 1, and never get the 0 allowance.
 */
export function rirTarget(phase: Phase, compound: boolean, neverToFailure: boolean): RirTarget {
  let t: RirTarget;
  switch (phase) {
    case 0:
      t = { min: 3, max: 4, lastSetMayReachZero: false };
      break;
    case 1:
      t = { min: 2, max: 3, lastSetMayReachZero: false };
      break;
    case 2:
      t = compound ? { min: 2, max: 2, lastSetMayReachZero: false } : { min: 1, max: 2, lastSetMayReachZero: false };
      break;
    case 3:
      t = compound ? { min: 1, max: 2, lastSetMayReachZero: false } : { min: 1, max: 1, lastSetMayReachZero: true };
      break;
  }
  if (neverToFailure) {
    t = { min: Math.max(1, t.min), max: Math.max(1, t.max), lastSetMayReachZero: false };
  }
  return t;
}

/** Lighter week: halve sets (round up, at least 1), same loads, RIR 3–4. */
export function lighterWeekSets(sets: number): number {
  return Math.max(1, Math.ceil(sets / 2));
}
export const LIGHTER_WEEK_RIR: RirTarget = { min: 3, max: 4, lastSetMayReachZero: false };

export interface RepRest {
  repMin: number;
  repMax: number;
  restMinS: number;
  restMaxS: number;
}

const HIGH_REP_PATTERNS = new Set(["lateral_raise", "hip_abduction", "hip_extension"]);

/** Compounds 8–12 reps, 2–3 min rest. Isolation 10–15 (12–15 for laterals, abductions, kickbacks), 60–90 s. */
export function defaultRepRest(ex: { compound: boolean; pattern: string; repRange?: [number, number] }): RepRest {
  if (ex.compound) return { repMin: 8, repMax: 12, restMinS: 120, restMaxS: 180 };
  if (ex.repRange) return { repMin: ex.repRange[0], repMax: ex.repRange[1], restMinS: 60, restMaxS: 90 };
  if (HIGH_REP_PATTERNS.has(ex.pattern)) return { repMin: 12, repMax: 15, restMinS: 60, restMaxS: 90 };
  return { repMin: 10, repMax: 15, restMinS: 60, restMaxS: 90 };
}
