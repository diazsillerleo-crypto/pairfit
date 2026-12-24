import { addDays, weekdayOf } from "./calendar";
import { isPaused, type Pause } from "./pauses";

/**
 * Streak = planned training days done in a row.
 * A planned day counts as done if you trained that day, or made it up before
 * the next planned day. Today (and a planned day whose make-up window is still
 * open) never breaks the streak. Days you weren't scheduled to train don't count,
 * and neither do days in a pause (they're skipped, not missed).
 */
export interface StreakResult {
  current: number;
  best: number;
}

export function computeStreak(plannedWeekdays: number[], workoutDates: string[], today: string, paused: readonly Pause[] = []): StreakResult {
  const planned = new Set(plannedWeekdays);
  if (planned.size === 0) return { current: 0, best: 0 };
  const done = new Set(workoutDates);
  const sorted = [...done].sort();
  const start = sorted[0];
  if (!start) return { current: 0, best: 0 };

  // All planned days from start to today.
  const days: string[] = [];
  for (let d = start; d <= today; d = addDays(d, 1)) if (planned.has(weekdayOf(d)) && !isPaused(d, paused)) days.push(d);

  let run = 0;
  let best = 0;
  for (let i = 0; i < days.length; i++) {
    const day = days[i];
    const nextPlanned = days[i + 1]; // undefined → window still open up to today
    let ok = false;
    for (let d = day; d <= today && (nextPlanned === undefined || d < nextPlanned) && !isPaused(d, paused); d = addDays(d, 1)) {
      if (done.has(d)) {
        ok = true;
        break;
      }
    }
    if (ok) {
      run++;
      best = Math.max(best, run);
    } else if (nextPlanned !== undefined) {
      run = 0; // window closed without a session
    }
    // else: last planned day, window still open: neither counts nor breaks.
  }
  return { current: run, best };
}
