import type { Exercise, Experience, Muscle, MuscleVolume, Phase, PlannedSession } from "./types";
import { isBeginner, MUSCLES } from "./types";

type Lookup = (id: string) => Pick<Exercise, "muscles"> | undefined;

/**
 * Weekly fractional sets per muscle for one phase.
 * Each set counts 1 for a prime mover and 0.5 for a clear assistant,
 * using the exercise's `muscles` weights.
 */
export function weeklyFractionalSets(sessions: PlannedSession[], phase: Phase, lookup: Lookup): MuscleVolume {
  const out: MuscleVolume = {};
  for (const s of sessions) {
    for (const p of s.exercises) {
      const ex = lookup(p.exerciseId);
      if (!ex) throw new Error(`Unknown exercise ${p.exerciseId}`);
      const sets = p.sets[phase];
      for (const [m, w] of Object.entries(ex.muscles) as [Muscle, number][]) {
        out[m] = (out[m] ?? 0) + sets * w;
      }
    }
  }
  return out;
}

/** Number of sessions per week in which a muscle gets at least `minSets` (default 1) fractional set. */
export function weeklyFrequency(sessions: PlannedSession[], phase: Phase, lookup: Lookup, minSets = 1): MuscleVolume {
  const out: MuscleVolume = {};
  for (const s of sessions) {
    const perSession: MuscleVolume = {};
    for (const p of s.exercises) {
      const ex = lookup(p.exerciseId);
      if (!ex) continue;
      for (const [m, w] of Object.entries(ex.muscles) as [Muscle, number][]) {
        perSession[m] = (perSession[m] ?? 0) + p.sets[phase] * w;
      }
    }
    for (const m of MUSCLES) {
      if ((perSession[m] ?? 0) >= minSets) out[m] = (out[m] ?? 0) + 1;
    }
  }
  return out;
}

export interface VolumeTarget {
  min: number;
  max: number;
}

/**
 * Weekly fractional-set targets.
 * Beginner block: most muscles ~6–8 at the start ramping to ~10–11 by weeks 9–12;
 * priority muscles ~11 at the start ramping to ~16.5.
 * Intermediate and advanced: 10–20 (priority muscles in the upper half).
 */
export function volumeTarget(experience: Experience, phase: Phase, priority: boolean): VolumeTarget {
  if (isBeginner(experience)) {
    const base: VolumeTarget[] = [
      { min: 6, max: 8 },
      { min: 7, max: 10 },
      { min: 8, max: 10.5 },
      { min: 9.5, max: 11.5 },
    ];
    const prio: VolumeTarget[] = [
      { min: 10, max: 12 },
      { min: 12, max: 14 },
      { min: 13.5, max: 15.5 },
      { min: 15.5, max: 17.5 },
    ];
    return (priority ? prio : base)[phase];
  }
  return priority ? { min: 14, max: 20 } : { min: 10, max: 20 };
}

export function roundSets(n: number): number {
  return Math.round(n * 100) / 100;
}
