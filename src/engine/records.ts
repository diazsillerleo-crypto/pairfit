/**
 * Personal records. Loaded lifts use estimated 1-rep max (Epley), bodyweight
 * lifts use most reps in a set. The first time you do an exercise sets the
 * baseline and is not a PR (otherwise day one is all "PRs").
 */

export interface SetForRecord {
  exerciseId: string;
  loadKg: number | null;
  reps: number;
}

export type RecordKind = "e1rm" | "reps";

export interface PrHit {
  exerciseId: string;
  kind: RecordKind;
  value: number;
  previous: number;
  loadKg: number | null;
  reps: number;
}

/** Epley: load × (1 + reps / 30). Only meaningful up to ~12 reps; capped there. */
export function e1rm(loadKg: number, reps: number): number {
  if (reps <= 0 || loadKg <= 0) return 0;
  return Math.round(loadKg * (1 + Math.min(reps, 12) / 30) * 10) / 10;
}

export function recordValue(s: SetForRecord): { kind: RecordKind; value: number } {
  return s.loadKg && s.loadKg > 0 ? { kind: "e1rm", value: e1rm(s.loadKg, s.reps) } : { kind: "reps", value: s.reps };
}

/** Best previous values, keyed `${exerciseId}|${kind}`. */
export type Bests = Record<string, number>;
export const bestKey = (exerciseId: string, kind: RecordKind) => `${exerciseId}|${kind}`;

/** The PRs in one workout: at most one per exercise and kind (the best set). */
export function findPrs(sets: SetForRecord[], bests: Bests): PrHit[] {
  const top = new Map<string, PrHit>();
  for (const s of sets) {
    if (s.reps <= 0) continue;
    const { kind, value } = recordValue(s);
    const key = bestKey(s.exerciseId, kind);
    const previous = bests[key];
    if (previous === undefined || value <= previous) continue;
    const cur = top.get(key);
    if (!cur || value > cur.value) top.set(key, { exerciseId: s.exerciseId, kind, value, previous, loadKg: s.loadKg, reps: s.reps });
  }
  return [...top.values()];
}

/** Fold a workout's sets into the running bests (after PRs were found). */
export function updateBests(bests: Bests, sets: SetForRecord[]): Bests {
  const out = { ...bests };
  for (const s of sets) {
    if (s.reps <= 0) continue;
    const { kind, value } = recordValue(s);
    const key = bestKey(s.exerciseId, kind);
    out[key] = Math.max(out[key] ?? 0, value);
  }
  return out;
}
