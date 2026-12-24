/** Dates as YYYY-MM-DD strings in the person's time zone. */

export function localDate(at: Date, timeZone: string): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** 0 = Sunday … 6 = Saturday for a YYYY-MM-DD date. */
export function weekdayOf(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

/** Week 1–12 of the block that started on blockStart (later weeks stay at 12 until a new block). */
export function blockWeek(blockStart: string, today: string, paused: readonly { from: string; to: string | null }[] = []): number {
  // Paused days don't move the block on (the week stays where you left it).
  let d = daysBetween(blockStart, today);
  if (d > 0) {
    const last = addDays(today, -1);
    for (const p of paused) {
      const a = p.from > blockStart ? p.from : blockStart;
      const end = p.to ?? last;
      const b = end < last ? end : last;
      if (a <= b) d -= daysBetween(a, b) + 1;
    }
  }
  return Math.min(12, Math.max(1, Math.floor(d / 7) + 1));
}
