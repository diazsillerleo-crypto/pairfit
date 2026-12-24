import type { Pause } from "@/engine/pauses";
/** The data the phone keeps for logging offline (stored in IndexedDB). */
import type { ExerciseLoad } from "@/engine/loadspec";
import type { Bests } from "@/engine/records";
import type { SetsByPhase } from "@/engine/types";

export interface PackExercise {
  id: string;
  name: string;
  perSide: boolean;
  /** Holds (planks): the "reps" are seconds. */
  timed: boolean;
  /** Flys on a cable crossover: one handle on each of two stacks. Missing in packs saved before it existed. */
  twoStacks?: boolean;
  compound: boolean;
  neverToFailure: boolean;
  cues: string[];
  mistakes: string[];
  setup: string | null;
  /** null = bodyweight (reps only). */
  load: ExerciseLoad | null;
}

export interface PackItem {
  planExerciseId: string;
  exerciseId: string;
  setsByPhase: SetsByPhase;
  repMin: number;
  repMax: number;
  restS: number;
  startLoad: number | null;
  /** Alternatives you can do with your equipment. */
  swaps: string[];
}

export interface PackSession {
  id: string;
  name: string;
  weekday: number;
  items: PackItem[];
}

export interface LastSet {
  loadKg: number | null;
  reps: number;
  rir: number | null;
}

export interface Pack {
  userId: string;
  timezone: string;
  planId: string;
  blockStart: string;
  sessions: PackSession[];
  exercises: Record<string, PackExercise>;
  /** Your most recent sets per exercise, with the date they were done. */
  last: Record<string, { date: string; sets: LastSet[] }>;
  bests: Bests;
  /** Local dates with a finished workout (for streaks). */
  workoutDates: string[];
  /** Breaks (older cached packs don't have it). */
  pauses?: Pause[];
  savedAt: string;
}
