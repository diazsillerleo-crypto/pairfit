import type { Routine } from "./audit";
import { canDo } from "./library";
import { defaultRepRest } from "./phases";
import type { SplitChoice } from "./split";
import type { PlanTemplate } from "./templates";
import type { Exercise, PlannedSession, SetsByPhase } from "./types";

/**
 * Starter plan (source "rules"): what you log against until Claude plan
 * generation lands (M6). Two cases:
 * - You entered a routine: your days and exercises as you do them.
 * - No routine: the seeded template, with anything your equipment can't do
 *   swapped for an alternative you can do, on the days the split chose.
 */

export interface StarterExercise {
  exerciseId: string;
  sets: SetsByPhase;
  repMin: number;
  repMax: number;
  restS: number;
  /** Starting load in the equipment's display unit, from your routine. */
  startLoad: number | null;
}

export interface StarterSession {
  name: string;
  weekday: number;
  exercises: StarterExercise[];
}

export interface StarterPlan {
  basis: "routine" | "template";
  sessions: StarterSession[];
}

export interface StarterInput {
  split: SplitChoice;
  routine: Routine | null;
  template: PlanTemplate;
  owned: string[];
  lookup: (id: string) => Exercise | undefined;
}

const restFor = (ex: Exercise | undefined) => {
  if (!ex) return 90;
  const r = defaultRepRest(ex);
  return Math.round((r.restMinS + r.restMaxS) / 2 / 15) * 15;
};

export function buildStarterPlan(input: StarterInput): StarterPlan {
  const { split, routine, lookup } = input;
  if (routine && routine.days.some((d) => d.exercises.length)) {
    const days = routine.days.filter((d) => d.exercises.length);
    const schedule = routineWeekdays(routine, split.weekdays);
    const sessions = days.map((d, i) => {
      const weekday = schedule[i];
      return {
        name: d.name || `Day ${i + 1}`,
        weekday,
        exercises: d.exercises.map((e) => ({
          exerciseId: e.exerciseId,
          sets: [e.sets, e.sets, e.sets, e.sets] as SetsByPhase,
          repMin: e.repMin,
          repMax: e.repMax,
          restS: restFor(lookup(e.exerciseId)),
          startLoad: e.load ?? null,
        })),
      };
    });
    return { basis: "routine", sessions: sessions.sort((a, b) => order(a.weekday) - order(b.weekday)) };
  }

  const owned = new Set(input.owned);
  const fit = (s: PlannedSession, name = s.name): Omit<StarterSession, "weekday"> => ({
    name,
    exercises: s.exercises.flatMap((p) => {
      const id = doable(p.exerciseId, owned, lookup);
      if (!id) return [];
      return [{ exerciseId: id, sets: p.sets, repMin: p.repMin, repMax: p.repMax, restS: restFor(lookup(id)), startLoad: null }];
    }),
  });

  const t = input.template.sessions;
  const n = split.sessionsPerWeek;
  let bodies: Omit<StarterSession, "weekday">[];
  if (n >= 4) {
    bodies = t.slice(0, 4).map((s) => fit(s));
    // Fifth day: a lighter full-body day built from the first two moves of each half.
    if (n >= 5) bodies.push(fullBody(t, 0, 1, "Full body", fit));
  } else {
    // 2–3 days: alternate two full-body days so every muscle is still hit twice a week.
    const a = fullBody(t, 0, 1, "Full body A", fit);
    const b = fullBody(t, 2, 3, "Full body B", fit);
    bodies = [a, b, a].slice(0, Math.max(n, 0)).map((x, i) => (n === 3 && i === 2 ? { ...x, name: "Full body C" } : x));
  }
  const weekdays = split.weekdays.slice(0, bodies.length);
  return { basis: "template", sessions: bodies.map((b, i) => ({ ...b, weekday: weekdays[i] })).filter((s) => s.weekday !== undefined) };
}

function fullBody(
  t: PlannedSession[],
  lower: number,
  upper: number,
  name: string,
  fit: (s: PlannedSession, name?: string) => Omit<StarterSession, "weekday">,
) {
  const lo = t[lower]?.exercises.slice(0, 3) ?? [];
  const up = t[upper]?.exercises.slice(0, 3) ?? [];
  return fit({ name, exercises: [...lo, ...up] }, name);
}

/** The exercise itself if you can do it, else its first doable swap, else null. */
function doable(id: string, owned: Set<string>, lookup: (id: string) => Exercise | undefined): string | null {
  const ex = lookup(id);
  if (!ex) return null;
  if (canDo(ex, owned)) return id;
  for (const s of ex.swaps) {
    const alt = lookup(s);
    if (alt && canDo(alt, owned)) return s;
  }
  return null;
}

/**
 * The weekday each routine day (with exercises) lands on: the day you picked,
 * or a free training day if you left it blank or picked one twice.
 */
function routineWeekdays(routine: Routine, splitWeekdays: number[]): number[] {
  const days = routine.days.filter((d) => d.exercises.length);
  const fallbackDays = assignDays(days.length, splitWeekdays);
  const used = new Set<number>();
  return days.map((d, i) => {
    let weekday = d.weekday ?? null;
    if (weekday === null || used.has(weekday)) weekday = fallbackDays.find((w) => !used.has(w)) ?? fallbackDays[i];
    used.add(weekday);
    return weekday;
  });
}

/** Your routine's week as the starter plan will save it (Monday first), for the review screen. */
export function routineSchedule(routine: Routine | null, splitWeekdays: number[]): { name: string; weekday: number }[] {
  if (!routine) return [];
  const days = routine.days.filter((d) => d.exercises.length);
  const wd = routineWeekdays(routine, splitWeekdays);
  return days.map((d, i) => ({ name: d.name || `Day ${i + 1}`, weekday: wd[i] })).sort((a, b) => order(a.weekday) - order(b.weekday));
}

/** Spread n sessions over the chosen weekdays (or Mon/Tue/Thu/Fri… if there are none). */
function assignDays(n: number, weekdays: number[]): number[] {
  const pool = weekdays.length ? weekdays : [1, 2, 4, 5, 6, 3, 0];
  const out = pool.slice(0, n);
  for (const d of [1, 2, 3, 4, 5, 6, 0]) if (out.length < n && !out.includes(d)) out.push(d);
  return out;
}

/** Monday-first ordering. */
const order = (d: number) => (d + 6) % 7;
