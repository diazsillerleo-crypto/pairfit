export const MUSCLES = [
  "chest",
  "lats",
  "upper_back",
  "front_delts",
  "side_delts",
  "rear_delts",
  "biceps",
  "triceps",
  "forearms",
  "quads",
  "hamstrings",
  "glutes",
  "adductors",
  "calves",
  "abs",
  "obliques",
  "lower_back",
] as const;
export type Muscle = (typeof MUSCLES)[number];

/** Muscles the engine plans volume for (others are trained indirectly). */
export const PLANNED_MUSCLES: Muscle[] = [
  "chest",
  "lats",
  "upper_back",
  "side_delts",
  "rear_delts",
  "biceps",
  "triceps",
  "quads",
  "hamstrings",
  "glutes",
  "calves",
  "abs",
];

export const EXPERIENCE = ["none", "lt1", "1to3", "3plus"] as const;
export type Experience = (typeof EXPERIENCE)[number];
export const isBeginner = (e: Experience) => e === "none" || e === "lt1";

export type Phase = 0 | 1 | 2 | 3; // weeks 1–2, 3–4, 5–8, 9–12

/** Equipment requirement: every inner group needs at least one item. Empty = bodyweight. */
export type Requirement = string[][];

export interface Exercise {
  id: string;
  name: string;
  /** Other names people search for (e.g. "low row machine"). */
  aliases?: string[];
  requires: Requirement;
  /** Weight you can optionally add, best first (e.g. dumbbells on a split squat). Logged from 0. */
  addLoad?: string[];
  /** Fractional set counting: 1 = prime mover, 0.5 = clear assistant. */
  muscles: Partial<Record<Muscle, number>>;
  pattern: string;
  compound: boolean;
  neverToFailure: boolean;
  perSide: boolean;
  /** On a gym cable crossover, one handle on each of two weight stacks (flys): log one stack. */
  twoStacks?: boolean;
  /** Holds (plank, dead hang): the "reps" are seconds. */
  timed?: boolean;
  repRange?: [number, number];
  speedianceSetup?: string;
  cues: string[];
  mistakes: string[];
  swaps: string[];
}

/** Sets per phase: weeks 1–2 / 3–4 / 5–8 / 9–12. */
export type SetsByPhase = [number, number, number, number];

export interface PrescribedExercise {
  exerciseId: string;
  sets: SetsByPhase;
  repMin: number;
  repMax: number;
}

export interface PlannedSession {
  name: string;
  weekday?: number; // 0 = Sunday … 6 = Saturday
  exercises: PrescribedExercise[];
}

export type MuscleVolume = Partial<Record<Muscle, number>>;
