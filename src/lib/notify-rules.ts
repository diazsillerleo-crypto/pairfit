/**
 * When to send which push, as pure functions (no database, no clock) so the
 * rules are unit-tested. Times are the recipient's own, in their time zone.
 */
import { isPaused, type Pause } from "@/engine/pauses";
import { addDays, localDate, weekdayOf } from "@/engine/calendar";

export interface NotifyPrefs {
  timezone: string;
  remindersOn: boolean;
  reminderTime: string; // "HH:MM" or "HH:MM:SS"
  partnerPushesOn: boolean;
  nudgesMuted: boolean;
  quietStart: string;
  quietEnd: string;
}

export const DEFAULT_PREFS: NotifyPrefs = {
  timezone: "America/Monterrey",
  remindersOn: true,
  reminderTime: "18:00",
  partnerPushesOn: true,
  nudgesMuted: false,
  quietStart: "22:00",
  quietEnd: "07:00",
};

/** How long after the chosen time a reminder may still go out (the tick runs every 15 min). */
export const REMINDER_WINDOW_MIN = 45;
/** The missed-day nudge goes out between the end of quiet hours and noon. */
export const MISSED_DAY_LATEST_MIN = 12 * 60;
/** Sunday summary: from 18:00 for three hours. */
export const WEEKLY_FROM_MIN = 18 * 60;
export const WEEKLY_UNTIL_MIN = 21 * 60;

export function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h % 24) * 60 + (m || 0);
}

export function hhmm(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export interface LocalClock {
  date: string; // YYYY-MM-DD
  minutes: number; // since local midnight
  weekday: number; // 0 = Sunday
}

export function localClock(at: Date, timeZone: string): LocalClock {
  const date = localDate(at, timeZone);
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return { date, minutes: h * 60 + m, weekday: weekdayOf(date) };
}

/** Quiet hours can wrap midnight (22:00–07:00). Equal start and end means none. */
export function inQuietHours(minutes: number, quietStart: string, quietEnd: string): boolean {
  const s = minutesOf(quietStart);
  const e = minutesOf(quietEnd);
  if (s === e) return false;
  return s < e ? minutes >= s && minutes < e : minutes >= s || minutes < e;
}

/** Offset of a time zone from UTC, in minutes, at a given instant. */
function offsetMinutes(at: Date, timeZone: string): number {
  const c = localClock(at, timeZone);
  const asUtc = Date.parse(`${c.date}T00:00:00Z`) + c.minutes * 60_000;
  return Math.round((asUtc - Math.floor(at.getTime() / 60_000) * 60_000) / 60_000);
}

/** The instant when it is `minutes` past midnight on `date` in the time zone. */
export function zonedInstant(date: string, minutes: number, timeZone: string): Date {
  const naive = Date.parse(`${date}T00:00:00Z`) + minutes * 60_000;
  let guess = new Date(naive - offsetMinutes(new Date(naive), timeZone) * 60_000);
  guess = new Date(naive - offsetMinutes(guess, timeZone) * 60_000);
  return guess;
}

/** When to send a push that's ready now: right away, or when quiet hours end. */
export function sendAfter(now: Date, prefs: Pick<NotifyPrefs, "timezone" | "quietStart" | "quietEnd">): Date {
  const c = localClock(now, prefs.timezone);
  if (!inQuietHours(c.minutes, prefs.quietStart, prefs.quietEnd)) return now;
  const end = minutesOf(prefs.quietEnd);
  const day = c.minutes < end ? c.date : addDays(c.date, 1);
  return zonedInstant(day, end, prefs.timezone);
}

export interface DayFacts {
  /** Weekdays (0 = Sunday) with a planned session in the active plan. */
  plannedWeekdays: number[];
  /** First day the plan counts from (no nudges for days before it). */
  planStart: string | null;
  /** Local dates with a finished workout. */
  doneDates: Set<string>;
  /** Breaks: no reminders, nudges or summaries for these days. */
  paused?: Pause[];
}

export interface Due {
  kind: "reminder" | "missed_day" | "weekly";
  dedupeKey: string;
  /** The day it is about. */
  day: string;
}

/** Which scheduled pushes are due for one person at this tick. */
export function scheduledDue(userId: string, now: Date, prefs: NotifyPrefs, facts: DayFacts): Due[] {
  const c = localClock(now, prefs.timezone);
  if (inQuietHours(c.minutes, prefs.quietStart, prefs.quietEnd)) return [];
  const out: Due[] = [];
  const paused = facts.paused ?? [];
  if (isPaused(c.date, paused)) return [];
  const planned = (d: string) =>
    facts.planStart !== null && d >= facts.planStart && facts.plannedWeekdays.includes(weekdayOf(d)) && !isPaused(d, paused);

  // Training-day reminder at the chosen time, unless already trained today.
  const rt = minutesOf(prefs.reminderTime);
  if (prefs.remindersOn && planned(c.date) && !facts.doneDates.has(c.date) && c.minutes >= rt && c.minutes < rt + REMINDER_WINDOW_MIN) {
    out.push({ kind: "reminder", dedupeKey: `reminder:${userId}:${c.date}`, day: c.date });
  }

  // Kind nudge the morning after a planned day that was missed.
  const yesterday = addDays(c.date, -1);
  if (!prefs.nudgesMuted && planned(yesterday) && !facts.doneDates.has(yesterday) && c.minutes < MISSED_DAY_LATEST_MIN) {
    out.push({ kind: "missed_day", dedupeKey: `missed:${userId}:${yesterday}`, day: yesterday });
  }

  // Sunday evening summary of the week (Monday to Sunday).
  if (c.weekday === 0 && c.minutes >= WEEKLY_FROM_MIN && c.minutes < WEEKLY_UNTIL_MIN) {
    out.push({ kind: "weekly", dedupeKey: `weekly:${userId}:${c.date}`, day: c.date });
  }
  return out;
}

/** Planned and done counts for the Monday–Sunday week that ends on `sunday`. */
export function weekCounts(sunday: string, facts: DayFacts): { planned: number; done: number } {
  let planned = 0;
  let done = 0;
  for (let i = 6; i >= 0; i--) {
    const d = addDays(sunday, -i);
    if (facts.planStart !== null && d >= facts.planStart && facts.plannedWeekdays.includes(weekdayOf(d)) && !isPaused(d, facts.paused ?? [])) planned++;
    if (facts.doneDates.has(d)) done++;
  }
  return { planned, done };
}
