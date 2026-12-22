/**
 * Partner feed events, built from what the phone syncs. Pure functions (no
 * database) so the rules are unit-tested. Payloads never contain body weight
 * or check-in details: only what the event category is about.
 */
import type { PrHit, SetForRecord } from "@/engine/records";
import { recordValue } from "@/engine/records";
import { fromKg, roundForDisplay } from "@/engine/units";

export type FeedType = "workout_done" | "pr" | "streak" | "checkin_done" | "nutrition_week";
export type ShareCategory = "workouts" | "prs" | "streaks" | "checkin_done" | "nutrition_adherence";

export const STREAK_MILESTONES = [3, 7, 14, 30] as const;
export const REACTIONS = ["👏", "🔥", "💪", "❤️", "😮"] as const;

/** A load as the person logging it sees it (their own unit). */
export interface ShownLoad {
  load: number | null;
  unit: "kg" | "lb" | null;
}

export interface WorkoutPayload {
  sessionName: string;
  durationS: number | null;
  sets: number;
  top: ({ exerciseId: string; name: string; reps: number; timed: boolean } & ShownLoad) | null;
}
export interface PrPayload extends ShownLoad {
  exerciseId: string;
  name: string;
  kind: PrHit["kind"];
  reps: number;
}
export interface StreakPayload {
  days: number;
}

export interface NewFeedEvent {
  type: FeedType;
  category: ShareCategory;
  payload: WorkoutPayload | PrPayload | StreakPayload;
  dedupeKey: string;
}

export interface ExerciseInfo {
  name: string;
  unit: "kg" | "lb" | null;
  timed: boolean;
}

function shown(loadKg: number | null, unit: "kg" | "lb" | null): ShownLoad {
  if (loadKg === null || loadKg <= 0 || !unit) return { load: null, unit: null };
  return { load: roundForDisplay(fromKg(loadKg, unit), unit), unit };
}

/** The set to brag about: heaviest estimated max, or most reps for body-weight work. */
export function topSet(sets: SetForRecord[]): SetForRecord | null {
  let best: SetForRecord | null = null;
  let bestScore = -1;
  for (const s of sets) {
    if (s.reps <= 0) continue;
    const { kind, value } = recordValue(s);
    const score = kind === "e1rm" ? 1_000_000 + value : value; // any loaded set beats a body-weight one
    if (score > bestScore) {
      best = s;
      bestScore = score;
    }
  }
  return best;
}

export function workoutEvent(
  w: { id: string; sessionName: string; durationS: number | null },
  sets: SetForRecord[],
  info: (exerciseId: string) => ExerciseInfo,
): NewFeedEvent {
  const top = topSet(sets);
  const ti = top ? info(top.exerciseId) : null;
  return {
    type: "workout_done",
    category: "workouts",
    dedupeKey: `workout:${w.id}`,
    payload: {
      sessionName: w.sessionName,
      durationS: w.durationS,
      sets: sets.filter((s) => s.reps > 0).length,
      top: top && ti ? { exerciseId: top.exerciseId, name: ti.name, reps: top.reps, timed: ti.timed, ...shown(top.loadKg, ti.unit) } : null,
    },
  };
}

export function prEvent(pr: PrHit & { workoutId: string }, info: (exerciseId: string) => ExerciseInfo): NewFeedEvent {
  const i = info(pr.exerciseId);
  return {
    type: "pr",
    category: "prs",
    dedupeKey: `pr:${pr.workoutId}:${pr.exerciseId}:${pr.kind}`,
    payload: { exerciseId: pr.exerciseId, name: i.name, kind: pr.kind, reps: pr.reps, ...shown(pr.loadKg, i.unit) },
  };
}

/** Milestones crossed going from `before` to `after` (3, 7, 14, 30 days). */
export function streakEvents(before: number, after: number, today: string): NewFeedEvent[] {
  return STREAK_MILESTONES.filter((m) => before < m && after >= m).map((days) => ({
    type: "streak",
    category: "streaks",
    dedupeKey: `streak:${days}:${today}`,
    payload: { days },
  }));
}

/** Keys of the events a deleted workout produced, so they disappear with it. */
export function keysForDeletedWorkout(id: string): { exact: string; prefix: string } {
  return { exact: `workout:${id}`, prefix: `pr:${id}:` };
}
