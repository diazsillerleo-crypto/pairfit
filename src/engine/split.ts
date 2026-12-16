import type { Experience } from "./types";
import { isBeginner } from "./types";

export type SplitKind = "full_body" | "upper_lower" | "upper_lower_plus";

export interface SplitInput {
  experience: Experience;
  /** Weekdays the person can train (0 = Sunday … 6 = Saturday). */
  trainingWeekdays: number[];
  maxSessions: number;
  /** Completed 12-week blocks, and whether the last one's recovery checks were fine. */
  completedBlocks?: number;
  lastBlockRecoveryOk?: boolean;
}

export interface SplitChoice {
  kind: SplitKind;
  sessionsPerWeek: number;
  weekdays: number[];
  sessionNames: string[];
  notes: SplitNote[];
}

export type SplitNote = "too_few_days" | "capped_for_beginner" | "fifth_day_unlocked";

/**
 * Beginners: 3 → full body, 4 → upper/lower (max 4).
 * A fifth day only for intermediate/advanced, or after a 12-week block with good recovery.
 * 2 days → full body ×2 (keeps every muscle at twice a week). 1 day is not enough.
 */
export function chooseSplit(input: SplitInput): SplitChoice {
  const days = [...new Set(input.trainingWeekdays)].filter((d) => d >= 0 && d <= 6).sort((a, b) => a - b);
  let n = Math.min(days.length, Math.max(0, Math.floor(input.maxSessions)));
  const notes: SplitNote[] = [];

  if (n < 2) {
    notes.push("too_few_days");
    n = Math.max(n, 0);
  }

  const fifthAllowed =
    !isBeginner(input.experience) || ((input.completedBlocks ?? 0) >= 1 && input.lastBlockRecoveryOk === true);
  if (n >= 5 && !fifthAllowed) {
    n = 4;
    notes.push("capped_for_beginner");
  } else if (n >= 5) {
    n = 5;
    if (isBeginner(input.experience)) notes.push("fifth_day_unlocked");
  }

  let kind: SplitKind;
  let names: string[];
  if (n <= 3) {
    kind = "full_body";
    names = ["Full body A", "Full body B", "Full body C"].slice(0, n);
  } else if (n === 4) {
    kind = "upper_lower";
    names = ["Lower A", "Upper A", "Lower B", "Upper B"];
  } else {
    kind = "upper_lower_plus";
    names = ["Lower A", "Upper A", "Lower B", "Upper B", "Full body"];
  }

  return { kind, sessionsPerWeek: n, weekdays: spreadDays(days, n), sessionNames: names, notes };
}

/** Pick n of the available weekdays, maximising the smallest gap between sessions (circular week). */
export function spreadDays(available: number[], n: number): number[] {
  if (n <= 0) return [];
  if (n >= available.length) return [...available];
  let best: number[] = [];
  let bestScore = -1;
  const combo: number[] = [];
  const rec = (start: number) => {
    if (combo.length === n) {
      const score = minGap(combo) * 100 - gapSpread(combo);
      if (score > bestScore) {
        bestScore = score;
        best = [...combo];
      }
      return;
    }
    for (let i = start; i < available.length; i++) {
      combo.push(available[i]);
      rec(i + 1);
      combo.pop();
    }
  };
  rec(0);
  return best;
}

function gaps(days: number[]): number[] {
  return days.map((d, i) => (i === days.length - 1 ? days[0] + 7 - d : days[i + 1] - d));
}
function minGap(days: number[]) {
  return Math.min(...gaps(days));
}
function gapSpread(days: number[]) {
  const g = gaps(days);
  return Math.max(...g) - Math.min(...g);
}
