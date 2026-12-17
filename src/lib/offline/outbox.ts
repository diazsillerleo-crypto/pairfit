import type { SyncBatch } from "@/lib/sync-schema";
import { db, type OutboxItem } from "./db";

/** Merge queued writes into one batch: the last write per id wins; deletes cancel earlier upserts. */
export function coalesce(items: OutboxItem[]): SyncBatch {
  const workouts = new Map<string, SyncBatch["workouts"][number]>();
  const sets = new Map<string, SyncBatch["sets"][number]>();
  const deletedSets = new Set<string>();
  const deletedWorkouts = new Set<string>();
  for (const it of items) {
    switch (it.kind) {
      case "workout":
        workouts.set(it.payload.id, it.payload);
        deletedWorkouts.delete(it.payload.id);
        break;
      case "set":
        sets.set(it.payload.id, it.payload);
        deletedSets.delete(it.payload.id);
        break;
      case "deleteSet":
        sets.delete(it.payload.id);
        deletedSets.add(it.payload.id);
        break;
      case "deleteWorkout":
        workouts.delete(it.payload.id);
        for (const [id, s] of sets) if (s.workoutId === it.payload.id) sets.delete(id);
        deletedWorkouts.add(it.payload.id);
        break;
    }
  }
  return {
    workouts: [...workouts.values()],
    sets: [...sets.values()],
    deletedSetIds: [...deletedSets],
    deletedWorkoutIds: [...deletedWorkouts],
  };
}

export async function enqueue(item: OutboxItem | OutboxItem[]) {
  const list = Array.isArray(item) ? item : [item];
  await db().outbox.bulkAdd(list);
  void flush();
}

export async function pendingCount(userId: string) {
  return db().outbox.where("userId").equals(userId).count();
}

export type FlushResult =
  | { status: "empty" }
  | { status: "synced"; count: number; response: SyncResponse }
  | { status: "offline" | "signed_out" | "error"; count: number };

export interface SyncResponse {
  ok: true;
  prs: unknown[];
  streak: { current: number; best: number } | null;
}

const CHUNK = 400;
let running: Promise<FlushResult> | null = null;

/** Send queued writes, oldest first. Safe to call often; only one flush runs at a time. */
export function flush(fetchImpl: typeof fetch = fetch): Promise<FlushResult> {
  running ??= doFlush(fetchImpl).finally(() => {
    running = null;
  });
  return running;
}

async function doFlush(fetchImpl: typeof fetch): Promise<FlushResult> {
  let last: FlushResult = { status: "empty" };
  for (;;) {
    const items = await db().outbox.orderBy("seq").limit(CHUNK).toArray();
    if (!items.length) return last;
    let res: Response;
    try {
      res = await fetchImpl("/api/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(coalesce(items)),
        credentials: "same-origin",
      });
    } catch {
      return { status: "offline", count: items.length };
    }
    const maxSeq = items[items.length - 1].seq!;
    if (res.ok) {
      await db().outbox.where("seq").belowOrEqual(maxSeq).delete();
      last = { status: "synced", count: items.length, response: (await res.json()) as SyncResponse };
      continue;
    }
    if (res.status === 401) return { status: "signed_out", count: items.length };
    if (res.status === 400 || res.status === 422) {
      // The server will never accept these: keep a copy aside instead of retrying forever.
      const error = await res.text().catch(() => String(res.status));
      await db().transaction("rw", db().outbox, db().failed, async () => {
        await db().failed.bulkAdd(items.map((it) => ({ ...withoutSeq(it), error, failedAt: new Date().toISOString() })));
        await db().outbox.where("seq").belowOrEqual(maxSeq).delete();
      });
      last = { status: "error", count: items.length };
      continue;
    }
    return { status: "error", count: items.length };
  }
}

function withoutSeq(it: OutboxItem): OutboxItem {
  const copy = { ...it };
  delete copy.seq;
  return copy;
}
