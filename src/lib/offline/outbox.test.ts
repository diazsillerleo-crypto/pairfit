import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PairFitDB, setDb, db } from "./db";
import { coalesce, flush } from "./outbox";
import type { SyncSet, SyncWorkout } from "@/lib/sync-schema";

const W = "00000000-0000-4000-8000-000000000001";
const workout = (over: Partial<SyncWorkout> = {}): SyncWorkout => ({
  id: W,
  planSessionId: null,
  sessionName: "Lower A",
  localDate: "2026-12-16",
  blockWeek: 1,
  startedAt: "2026-12-16T12:00:00Z",
  finishedAt: null,
  durationS: null,
  volumeKg: null,
  ...over,
});
const set = (n: number, over: Partial<SyncSet> = {}): SyncSet => ({
  id: `00000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`,
  workoutId: W,
  exerciseId: "cable_goblet_squat",
  swappedFrom: null,
  setIndex: n,
  loadKg: 10,
  reps: 10,
  rir: 3,
  loggedAt: "2026-12-16T12:05:00Z",
  ...over,
});
const u = "user-1";

describe("coalesce", () => {
  it("keeps the last write per id and lets deletes cancel upserts", () => {
    const b = coalesce([
      { userId: u, kind: "workout", payload: workout() },
      { userId: u, kind: "set", payload: set(0) },
      { userId: u, kind: "set", payload: set(1) },
      { userId: u, kind: "set", payload: set(0, { reps: 12 }) },
      { userId: u, kind: "deleteSet", payload: { id: set(1).id } },
      { userId: u, kind: "workout", payload: workout({ finishedAt: "2026-12-16T13:00:00Z" }) },
    ]);
    expect(b.workouts).toHaveLength(1);
    expect(b.workouts[0].finishedAt).toBe("2026-12-16T13:00:00Z");
    expect(b.sets.map((s) => s.reps)).toEqual([12]);
    expect(b.deletedSetIds).toEqual([set(1).id]);
  });
  it("deleting a workout drops its queued sets", () => {
    const b = coalesce([
      { userId: u, kind: "workout", payload: workout() },
      { userId: u, kind: "set", payload: set(0) },
      { userId: u, kind: "deleteWorkout", payload: { id: W } },
    ]);
    expect(b).toEqual({ workouts: [], sets: [], deletedSetIds: [], deletedWorkoutIds: [W] });
  });
});

describe("flush", () => {
  beforeEach(async () => {
    const d = new PairFitDB(`test-${Math.random()}`);
    setDb(d);
    await d.outbox.bulkAdd([
      { userId: u, kind: "workout", payload: workout() },
      { userId: u, kind: "set", payload: set(0) },
    ]);
  });
  const ok = () => new Response(JSON.stringify({ ok: true, prs: [], streak: null }), { status: 200 });

  it("keeps everything while offline, then sends it once online", async () => {
    const offline = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    expect((await flush(offline)).status).toBe("offline");
    expect(await db().outbox.count()).toBe(2);

    const online = vi.fn().mockResolvedValue(ok());
    expect((await flush(online)).status).toBe("synced");
    expect(await db().outbox.count()).toBe(0);
    const body = JSON.parse(online.mock.calls[0][1].body);
    expect(body.workouts).toHaveLength(1);
    expect(body.sets).toHaveLength(1);
  });
  it("keeps items on a server error and when signed out", async () => {
    expect((await flush(vi.fn().mockResolvedValue(new Response("", { status: 500 })))).status).toBe("error");
    expect((await flush(vi.fn().mockResolvedValue(new Response("", { status: 401 })))).status).toBe("signed_out");
    expect(await db().outbox.count()).toBe(2);
  });
  it("sets rejected data aside instead of retrying forever", async () => {
    await flush(vi.fn().mockResolvedValue(new Response("bad", { status: 422 })));
    expect(await db().outbox.count()).toBe(0);
    expect(await db().failed.count()).toBe(2);
  });
  it("writes made during a flush are sent next time, not lost", async () => {
    let release!: () => void;
    const slow = vi.fn().mockImplementation(
      () =>
        new Promise<Response>((r) => {
          release = () => r(ok());
        }),
    );
    const p = flush(slow);
    await vi.waitFor(() => expect(slow).toHaveBeenCalled());
    await db().outbox.add({ userId: u, kind: "set", payload: set(1) });
    release();
    // The same flush loops and picks up the new item.
    slow.mockResolvedValue(ok());
    await p;
    expect(await db().outbox.count()).toBe(0);
    expect(slow).toHaveBeenCalledTimes(2);
  });
});
