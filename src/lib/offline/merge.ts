import { updateBests } from "@/engine/records";
import type { Pack } from "@/lib/pack-types";
import type { LocalWorkout } from "./db";

/**
 * A pack from the server may not include workouts that are still waiting to
 * sync. Fold finished local workouts back in so suggestions, PRs and streaks
 * stay right. Safe to apply more than once.
 */
export function mergeLocal(pack: Pack, local: LocalWorkout[]): Pack {
  const done = local.filter((w) => w.status === "finished" && w.userId === pack.userId);
  if (!done.length) return pack;
  const out: Pack = { ...pack, last: { ...pack.last }, workoutDates: [...pack.workoutDates] };
  for (const w of [...done].sort((a, b) => (a.finishedAt ?? "").localeCompare(b.finishedAt ?? ""))) {
    if (!out.workoutDates.includes(w.localDate)) out.workoutDates.push(w.localDate);
    const byEx = new Map<string, LocalWorkout["sets"]>();
    for (const s of w.sets) byEx.set(s.exerciseId, [...(byEx.get(s.exerciseId) ?? []), s]);
    for (const [ex, sets] of byEx) {
      const prev = out.last[ex];
      if (!prev || prev.date <= w.localDate) {
        out.last[ex] = {
          date: w.localDate,
          sets: [...sets].sort((a, b) => a.setIndex - b.setIndex).map((s) => ({ loadKg: s.loadKg, reps: s.reps, rir: s.rir })),
        };
      }
    }
    out.bests = updateBests(out.bests, w.sets);
  }
  out.workoutDates.sort().reverse();
  return out;
}
