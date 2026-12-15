import { defaultRepRest } from "./phases";
import type { Exercise } from "./types";

const WORK_S = 40; // one set of 8–15 reps
const SETUP_S = 60; // moving between exercises
const WARMUP_S = 5 * 60;

/** Rough session length in minutes from sets, rest and per-side work. */
export function estimateMinutes(
  items: { exercise: Pick<Exercise, "compound" | "pattern" | "repRange" | "perSide">; sets: number }[],
): number {
  let s = WARMUP_S;
  for (const { exercise, sets } of items) {
    if (sets <= 0) continue;
    const rr = defaultRepRest(exercise);
    const rest = (rr.restMinS + rr.restMaxS) / 2;
    const work = exercise.perSide ? WORK_S * 2 : WORK_S;
    s += SETUP_S + sets * work + (sets - 1) * rest;
  }
  return Math.round(s / 60);
}
