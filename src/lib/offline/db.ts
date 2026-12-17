import Dexie, { type EntityTable } from "dexie";
import type { Pack } from "@/lib/pack-types";
import type { SyncSet, SyncWorkout } from "@/lib/sync-schema";

/** A set as the logger keeps it on the phone. */
export interface LocalSet {
  id: string;
  itemIndex: number;
  exerciseId: string;
  swappedFrom: string | null;
  setIndex: number;
  /** In the equipment's display unit (what you typed); null for bodyweight. */
  load: number | null;
  loadKg: number | null;
  reps: number;
  rir: number | null;
  loggedAt: string;
}

export interface LocalWorkout {
  id: string;
  userId: string;
  status: "active" | "finished";
  sessionId: string | null;
  sessionName: string;
  localDate: string;
  blockWeek: number;
  startedAt: string;
  finishedAt: string | null;
  /** itemIndex → exercise id chosen through Swap. */
  swaps: Record<number, string>;
  currentItem: number;
  sets: LocalSet[];
  /** Rest timer: wall-clock end time, so it survives the app being closed. */
  restEndsAt: number | null;
  restTotalS: number | null;
  summary: WorkoutSummary | null;
}

export interface WorkoutSummary {
  durationS: number;
  volumeKg: number;
  /** For display, in the unit you load in (lb on the Gym Monster). */
  volume: number;
  volumeUnit: "kg" | "lb";
  setCount: number;
  prs: { exerciseId: string; name: string; kind: "e1rm" | "reps"; reps: number; load: number | null; unit: string | null }[];
  streak: number;
}

export type OutboxItem =
  | { seq?: number; userId: string; kind: "workout"; payload: SyncWorkout }
  | { seq?: number; userId: string; kind: "set"; payload: SyncSet }
  | { seq?: number; userId: string; kind: "deleteSet"; payload: { id: string } }
  | { seq?: number; userId: string; kind: "deleteWorkout"; payload: { id: string } };

export type FailedItem = OutboxItem & { error: string; failedAt: string };

export class PairFitDB extends Dexie {
  packs!: EntityTable<Pack, "userId">;
  workouts!: EntityTable<LocalWorkout, "id">;
  outbox!: EntityTable<OutboxItem, "seq">;
  failed!: EntityTable<FailedItem, "seq">;

  constructor(name = "pairfit") {
    super(name);
    this.version(1).stores({
      packs: "&userId",
      workouts: "&id, userId, status, localDate",
      outbox: "++seq, userId",
      failed: "++seq, userId",
    });
  }
}

let instance: PairFitDB | null = null;
export function db(): PairFitDB {
  instance ??= new PairFitDB();
  return instance;
}
/** Tests swap in a fresh database. */
export function setDb(d: PairFitDB) {
  instance = d;
}
