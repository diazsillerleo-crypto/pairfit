import { addDays, daysBetween } from "./calendar";

/**
 * A break you took on purpose (holiday, illness, gym closed). Paused days
 * don't count for the streak, the plan week or reminders. `to` is the last
 * paused day; null while the pause is still on.
 */
export interface Pause {
  from: string;
  to: string | null;
}

/** How far back a pause may start (to cover a break that already began). */
export const PAUSE_BACKDATE_DAYS = 14;

export function isPaused(day: string, pauses: readonly Pause[]): boolean {
  return pauses.some((p) => day >= p.from && (p.to === null || day <= p.to));
}

export function openPause(pauses: readonly Pause[]): Pause | null {
  return pauses.find((p) => p.to === null) ?? null;
}

/** Paused days in [from, to] (both inclusive). */
export function pausedDaysBetween(from: string, to: string, pauses: readonly Pause[]): number {
  let n = 0;
  for (const p of pauses) {
    const a = p.from > from ? p.from : from;
    const end = p.to ?? to;
    const b = end < to ? end : to;
    if (a <= b) n += daysBetween(a, b) + 1;
  }
  return n;
}

/** The day a pause ends when you resume on `today`: yesterday, or nothing if it began today. */
export function resumeEnd(pause: Pause, today: string): string | null {
  const y = addDays(today, -1);
  return y >= pause.from ? y : null;
}
