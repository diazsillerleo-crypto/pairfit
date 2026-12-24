import { describe, expect, it } from "vitest";
import {
  DEFAULT_PREFS,
  inQuietHours,
  localClock,
  minutesOf,
  scheduledDue,
  sendAfter,
  weekCounts,
  zonedInstant,
  type DayFacts,
} from "./notify-rules";
import { missedText, nudgeText, partnerEventText, reactionText, weeklyText } from "./push-text";

const TZ = "America/Monterrey"; // UTC-6, no DST
// Monterrey local time → UTC instant
const at = (date: string, time: string) => zonedInstant(date, minutesOf(time), TZ);

// 2026-12-21 is a Monday. Plan: Mon, Wed, Fri.
const facts = (done: string[] = [], planStart = "2026-12-01"): DayFacts => ({
  plannedWeekdays: [1, 3, 5],
  planStart,
  doneDates: new Set(done),
});

describe("clock helpers", () => {
  it("converts local Monterrey time both ways", () => {
    const d = at("2026-12-21", "18:00");
    expect(d.toISOString()).toBe("2026-12-22T00:00:00.000Z");
    expect(localClock(d, TZ)).toEqual({ date: "2026-12-21", minutes: 18 * 60, weekday: 1 });
  });
  it("handles a time zone with daylight saving", () => {
    expect(zonedInstant("2026-07-01", 9 * 60, "America/New_York").toISOString()).toBe("2026-07-01T13:00:00.000Z");
    expect(zonedInstant("2026-12-01", 9 * 60, "America/New_York").toISOString()).toBe("2026-12-01T14:00:00.000Z");
  });
  it("knows quiet hours across midnight", () => {
    expect(inQuietHours(minutesOf("22:00"), "22:00", "07:00")).toBe(true);
    expect(inQuietHours(minutesOf("03:10"), "22:00", "07:00")).toBe(true);
    expect(inQuietHours(minutesOf("07:00"), "22:00", "07:00")).toBe(false);
    expect(inQuietHours(minutesOf("21:59"), "22:00", "07:00")).toBe(false);
    expect(inQuietHours(minutesOf("13:00"), "13:00", "15:00")).toBe(true);
    expect(inQuietHours(minutesOf("13:00"), "00:00", "00:00")).toBe(false);
  });
});

describe("sendAfter (quiet hours queue)", () => {
  it("sends right away outside quiet hours", () => {
    const now = at("2026-12-21", "19:30");
    expect(sendAfter(now, DEFAULT_PREFS)).toEqual(now);
  });
  it("waits until 07:00 the next morning when it's late evening", () => {
    expect(sendAfter(at("2026-12-21", "23:15"), DEFAULT_PREFS).toISOString()).toBe(at("2026-12-22", "07:00").toISOString());
  });
  it("waits until 07:00 the same morning after midnight", () => {
    expect(sendAfter(at("2026-12-22", "02:00"), DEFAULT_PREFS).toISOString()).toBe(at("2026-12-22", "07:00").toISOString());
  });
});

describe("scheduledDue", () => {
  const due = (date: string, time: string, f = facts(), prefs = DEFAULT_PREFS) =>
    scheduledDue("u1", at(date, time), prefs, f).map((d) => d.kind);

  it("reminds on a planned day at the chosen time, within the window", () => {
    expect(due("2026-12-21", "17:59")).toEqual([]);
    expect(due("2026-12-21", "18:00")).toEqual(["reminder"]);
    expect(due("2026-12-21", "18:44")).toEqual(["reminder"]);
    expect(due("2026-12-21", "18:45")).toEqual([]);
  });
  it("doesn't remind on rest days, after training, or when turned off", () => {
    expect(due("2026-12-22", "18:00")).toEqual([]); // Tuesday
    expect(due("2026-12-21", "18:00", facts(["2026-12-21"]))).toEqual([]);
    expect(due("2026-12-21", "18:00", facts(), { ...DEFAULT_PREFS, remindersOn: false })).toEqual([]);
  });
  it("never sends during quiet hours, even if the reminder time is set there", () => {
    expect(due("2026-12-21", "22:30", facts(), { ...DEFAULT_PREFS, reminderTime: "22:30" })).toEqual([]);
  });
  it("sends one kind nudge the morning after a missed planned day", () => {
    expect(due("2026-12-22", "06:45")).toEqual([]); // still quiet
    expect(due("2026-12-22", "07:00")).toEqual(["missed_day"]);
    expect(due("2026-12-22", "11:59")).toEqual(["missed_day"]);
    expect(due("2026-12-22", "12:00")).toEqual([]);
    expect(due("2026-12-22", "07:00", facts(["2026-12-21"]))).toEqual([]);
    expect(due("2026-12-22", "07:00", facts(), { ...DEFAULT_PREFS, nudgesMuted: true })).toEqual([]);
  });
  it("doesn't nudge for days before the plan started", () => {
    expect(due("2026-12-22", "08:00", facts([], "2026-12-22"))).toEqual([]);
  });
  it("sends the Sunday summary in the evening, once per Sunday", () => {
    expect(due("2026-12-27", "17:59")).toEqual([]);
    const r = scheduledDue("u1", at("2026-12-27", "18:10"), DEFAULT_PREFS, facts());
    expect(r).toEqual([{ kind: "weekly", dedupeKey: "weekly:u1:2026-12-27", day: "2026-12-27" }]);
  });
  it("uses one dedupe key per day, so repeated ticks don't repeat pushes", () => {
    const a = scheduledDue("u1", at("2026-12-21", "18:00"), DEFAULT_PREFS, facts());
    const b = scheduledDue("u1", at("2026-12-21", "18:30"), DEFAULT_PREFS, facts());
    expect(a[0].dedupeKey).toBe(b[0].dedupeKey);
  });
  it("Saturday morning after a missed Friday: also works with a 7-day plan", () => {
    const every = { ...facts(), plannedWeekdays: [0, 1, 2, 3, 4, 5, 6] };
    expect(due("2026-12-26", "09:00", every).sort()).toEqual(["missed_day"]);
    expect(due("2026-12-26", "18:00", every)).toEqual(["reminder"]);
  });
});

describe("weekCounts", () => {
  it("counts Monday to Sunday", () => {
    expect(weekCounts("2026-12-27", facts(["2026-12-21", "2026-12-23", "2026-12-20"]))).toEqual({ planned: 3, done: 2 });
  });
});

describe("push wording", () => {
  it("never includes body weight in partner pushes", () => {
    const text = partnerEventText(
      "workout_done",
      { sessionName: "Lower A", durationS: 3000, sets: 14, top: { name: "Squat", load: 185, unit: "lb", reps: 5 } },
      "Ana",
    );
    expect(text.title).toBe("Ana finished Lower A");
    expect(text.body).toContain("Squat 185 lb × 5");
    expect(JSON.stringify(text)).not.toMatch(/weigh|body ?weight/i);
  });
  it("tells you who reacted to what", () => {
    expect(reactionText("pr", { name: "Bench press", load: 100, unit: "kg", reps: 3 }, "Leo", "🔥")).toEqual({
      title: "Leo reacted 🔥",
      body: "You set a PR",
    });
  });
  it("keeps nudges kind", () => {
    for (const s of [nudgeText("Ana"), missedText()].flatMap((x) => [x.title, x.body])) {
      expect(s).not.toMatch(/fail|lazy|shame|again\?!|disappoint/i);
    }
  });
  it("adds the partner to the weekly summary only when given", () => {
    expect(weeklyText({ planned: 3, done: 2 }, null).body).toBe("2 of 3 planned workouts done. Nice work. Enjoy your Sunday.");
    expect(weeklyText({ planned: 0, done: 1 }, { who: "Ana", done: 3 }).body).toBe("1 workout this week. Ana logged 3. Nice work. Enjoy your Sunday.");
  });
});

describe("breaks", () => {
  it("no reminder, missed-day nudge or summary during a break, nor for paused days after it", async () => {
    const { scheduledDue, DEFAULT_PREFS } = await import("./notify-rules");
    const prefs = { ...DEFAULT_PREFS, timezone: "America/Monterrey", remindersOn: true, nudgesMuted: false };
    const facts = { plannedWeekdays: [1, 2, 3, 4, 5], planStart: "2026-12-01", doneDates: new Set<string>() };
    // Monday 28 Dec 18:10 local = 00:10 UTC Tue.
    const mon1810 = new Date("2026-12-29T00:10:00Z");
    expect(scheduledDue("u", mon1810, prefs, facts).map((d) => d.kind)).toContain("reminder");
    expect(scheduledDue("u", mon1810, prefs, { ...facts, paused: [{ from: "2026-12-21", to: null }] })).toEqual([]);
    // Sunday 27 Dec 19:00 local: the weekly summary is skipped too.
    const sun = new Date("2026-12-28T01:00:00Z");
    expect(scheduledDue("u", sun, prefs, facts).map((d) => d.kind)).toContain("weekly");
    expect(scheduledDue("u", sun, prefs, { ...facts, paused: [{ from: "2026-12-21", to: null }] })).toEqual([]);
    // Resumed Tue 5 Jan (break ended Mon 4 Jan): no missed-day nudge for Monday the next morning.
    const tue9 = new Date("2027-01-05T15:00:00Z");
    expect(scheduledDue("u", tue9, prefs, facts).map((d) => d.kind)).toContain("missed_day");
    expect(scheduledDue("u", tue9, prefs, { ...facts, paused: [{ from: "2026-12-21", to: "2027-01-04" }] }).map((d) => d.kind)).not.toContain("missed_day");
  });
});
