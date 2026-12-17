import { z } from "zod";

const iso = z.iso.datetime({ offset: true });

export const syncWorkoutSchema = z.object({
  id: z.uuid(),
  planSessionId: z.uuid().nullable(),
  sessionName: z.string().max(40),
  localDate: z.iso.date(),
  blockWeek: z.number().int().min(1).max(12).nullable(),
  startedAt: iso,
  finishedAt: iso.nullable(),
  durationS: z.number().int().min(0).max(86_400).nullable(),
  volumeKg: z.number().min(0).max(1_000_000).nullable(),
});

export const syncSetSchema = z.object({
  id: z.uuid(),
  workoutId: z.uuid(),
  exerciseId: z.string().min(1).max(80),
  swappedFrom: z.string().max(80).nullable(),
  setIndex: z.number().int().min(0).max(30),
  loadKg: z.number().min(0).max(1000).nullable(),
  reps: z.number().int().min(0).max(200),
  rir: z.number().int().min(0).max(5).nullable(),
  loggedAt: iso,
});

export const syncBatchSchema = z.object({
  workouts: z.array(syncWorkoutSchema).max(50),
  sets: z.array(syncSetSchema).max(1000),
  deletedSetIds: z.array(z.uuid()).max(1000),
  deletedWorkoutIds: z.array(z.uuid()).max(50).default([]),
});

export type SyncWorkout = z.infer<typeof syncWorkoutSchema>;
export type SyncSet = z.infer<typeof syncSetSchema>;
export type SyncBatch = z.infer<typeof syncBatchSchema>;
