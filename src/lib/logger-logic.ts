import { blockWeek, localDate } from "@/engine/calendar";
import { phaseForWeek, rirTarget, type RirTarget } from "@/engine/phases";
import { nextLoad, snapLoad } from "@/engine/progression";
import { findPrs } from "@/engine/records";
import { computeStreak } from "@/engine/streak";
import { fromKg, toKg } from "@/engine/units";
import type { LocalSet, LocalWorkout, WorkoutSummary } from "@/lib/offline/db";
import { mergeLocal } from "@/lib/offline/merge";
import type { Pack, PackExercise, PackItem, PackSession } from "@/lib/pack-types";
import type { SyncSet, SyncWorkout } from "@/lib/sync-schema";

export function newWorkout(pack: Pack, session: PackSession, now: Date, id: string): LocalWorkout {
  const today = localDate(now, pack.timezone);
  return {
    id,
    userId: pack.userId,
    status: "active",
    sessionId: session.id,
    sessionName: session.name,
    localDate: today,
    blockWeek: blockWeek(pack.blockStart, today, pack.pauses),
    startedAt: now.toISOString(),
    finishedAt: null,
    swaps: {},
    currentItem: 0,
    sets: [],
    restEndsAt: null,
    restTotalS: null,
    summary: null,
  };
}

/** The exercise actually done for an item (after any swap). */
export function effectiveExercise(pack: Pack, w: LocalWorkout, index: number, item: PackItem): PackExercise | undefined {
  return pack.exercises[w.swaps[index] ?? item.exerciseId];
}

export interface Suggestion {
  sets: number;
  rir: RirTarget;
  /** Display unit; null for bodyweight. */
  load: number | null;
  decision: "start" | "hold" | "increase";
  last: { date: string; sets: { load: number | null; reps: number; rir: number | null }[] } | null;
}

/** Convert kg back to the equipment's own grid (e.g. whole lb on the Gym Monster). */
export function kgToDisplay(kg: number | null, ex: PackExercise): number | null {
  if (kg === null || !ex.load) return null;
  return snapLoad(fromKg(kg, ex.load.unit), ex.load, "nearest");
}

export function displayToKg(load: number | null, ex: PackExercise): number | null {
  if (load === null || !ex.load) return null;
  return Math.round(toKg(load, ex.load.unit) * 1000) / 1000;
}

export function suggest(pack: Pack, w: LocalWorkout, item: PackItem, ex: PackExercise): Suggestion {
  const phase = phaseForWeek(w.blockWeek);
  const rir = rirTarget(phase, ex.compound, ex.neverToFailure);
  const lastRaw = pack.last[ex.id] ?? null;
  const last = lastRaw
    ? { date: lastRaw.date, sets: lastRaw.sets.map((s) => ({ load: kgToDisplay(s.loadKg, ex), reps: s.reps, rir: s.rir })) }
    : null;
  if (!ex.load) {
    return { sets: item.setsByPhase[phase], rir, load: null, decision: last ? "hold" : "start", last };
  }
  // A swapped-in exercise doesn't inherit the planned exercise's starting load.
  const startLoad = ex.id === item.exerciseId ? item.startLoad : null;
  const d = nextLoad(
    (last?.sets ?? []).map((s) => ({ load: s.load ?? 0, reps: s.reps, rir: s.rir })),
    { repMin: item.repMin, repMax: item.repMax, rirMin: rir.min },
    ex.load,
    startLoad ?? undefined,
  );
  return { sets: item.setsByPhase[phase], rir, load: d.load, decision: d.action, last };
}

export function toSyncWorkout(w: LocalWorkout): SyncWorkout {
  return {
    id: w.id,
    planSessionId: w.sessionId,
    sessionName: w.sessionName,
    localDate: w.localDate,
    blockWeek: w.blockWeek,
    startedAt: w.startedAt,
    finishedAt: w.finishedAt,
    durationS: w.summary?.durationS ?? null,
    volumeKg: w.summary?.volumeKg ?? null,
  };
}

export function toSyncSet(w: LocalWorkout, s: LocalSet): SyncSet {
  return {
    id: s.id,
    workoutId: w.id,
    exerciseId: s.exerciseId,
    swappedFrom: s.swappedFrom,
    setIndex: s.setIndex,
    loadKg: s.loadKg,
    reps: s.reps,
    rir: s.rir,
    loggedAt: s.loggedAt,
  };
}

/** Finish: summary (computed on the phone, so it works offline) and the pack updated with this workout. */
export function finishWorkout(pack: Pack, w: LocalWorkout, now: Date): { workout: LocalWorkout; pack: Pack } {
  const durationS = Math.max(0, Math.round((now.getTime() - Date.parse(w.startedAt)) / 1000));
  const volumeKg = Math.round(w.sets.reduce((sum, s) => sum + (s.loadKg ?? 0) * s.reps, 0) * 10) / 10;
  const hits = findPrs(w.sets, pack.bests);
  const units = w.sets.flatMap((s) => (s.loadKg ? [pack.exercises[s.exerciseId]?.load?.unit ?? "kg"] : []));
  const volumeUnit: "kg" | "lb" = units.length > 0 && units.every((u) => u === "lb") ? "lb" : "kg";
  const volume = volumeUnit === "lb" ? Math.round(fromKg(volumeKg, "lb")) : volumeKg;
  const finished: LocalWorkout = { ...w, status: "finished", finishedAt: now.toISOString(), restEndsAt: null, restTotalS: null };
  const nextPack = mergeLocal(pack, [finished]);
  const streak = computeStreak(
    pack.sessions.map((s) => s.weekday),
    nextPack.workoutDates,
    localDate(now, pack.timezone),
    pack.pauses,
  );
  const summary: WorkoutSummary = {
    durationS,
    volumeKg,
    volume,
    volumeUnit,
    setCount: w.sets.length,
    prs: hits.map((h) => {
      const ex = pack.exercises[h.exerciseId];
      return {
        exerciseId: h.exerciseId,
        name: ex?.name ?? h.exerciseId,
        kind: h.kind,
        reps: h.reps,
        load: ex ? kgToDisplay(h.loadKg, ex) : h.loadKg,
        unit: ex?.load?.unit ?? null,
      };
    }),
    streak: streak.current,
  };
  return { workout: { ...finished, summary }, pack: nextPack };
}
