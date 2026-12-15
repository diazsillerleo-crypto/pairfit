import { estimateMinutes } from "./duration";
import { defaultRepRest } from "./phases";
import { volumeTarget } from "./volume";
import type { Exercise, Experience, Muscle, MuscleVolume, Phase } from "./types";
import { isBeginner, PLANNED_MUSCLES } from "./types";

/** A routine as the person already trains it (the baseline). */
export interface RoutineExercise {
  exerciseId: string;
  sets: number;
  repMin: number;
  repMax: number;
  /** How close to failure they usually go (reps in reserve). */
  rir?: number | null;
  /** Current working load in the equipment's display unit. */
  load?: number | null;
}
export interface RoutineDay {
  name: string;
  weekday?: number | null;
  exercises: RoutineExercise[];
}
export interface Routine {
  days: RoutineDay[];
}

export type Severity = "warn" | "info";
export type FindingCode =
  | "unknown_exercise"
  | "muscle_untrained"
  | "muscle_low_volume"
  | "muscle_high_volume"
  | "muscle_low_frequency"
  | "reps_outside_range"
  | "failure_on_no_failure_lift"
  | "session_too_long";

export interface Finding {
  severity: Severity;
  code: FindingCode;
  muscle?: Muscle;
  exerciseId?: string;
  day?: string;
  value?: number;
  limit?: number;
}

export interface RoutineAudit {
  weeklySets: MuscleVolume;
  frequency: MuscleVolume;
  minutesPerDay: { day: string; minutes: number }[];
  findings: Finding[];
  /** True when nothing needs changing (only info-level notes). */
  passes: boolean;
}

export interface AuditContext {
  experience: Experience;
  priorityMuscles: Muscle[];
  sessionMinutes: number;
  lookup: (id: string) => Exercise | undefined;
}

/**
 * Checks an existing routine against the same rules the generator uses.
 * "warn" findings are what the generated plan will change; "info" is advice only.
 */
export function auditRoutine(routine: Routine, ctx: AuditContext): RoutineAudit {
  const findings: Finding[] = [];
  const weeklySets: MuscleVolume = {};
  const frequency: MuscleVolume = {};
  const minutesPerDay: { day: string; minutes: number }[] = [];

  for (const day of routine.days) {
    const perDay: MuscleVolume = {};
    const timed: Parameters<typeof estimateMinutes>[0] = [];
    for (const item of day.exercises) {
      const ex = ctx.lookup(item.exerciseId);
      if (!ex) {
        findings.push({ severity: "warn", code: "unknown_exercise", exerciseId: item.exerciseId, day: day.name });
        continue;
      }
      timed.push({ exercise: ex, sets: item.sets });
      for (const [m, w] of Object.entries(ex.muscles) as [Muscle, number][]) {
        perDay[m] = (perDay[m] ?? 0) + item.sets * w;
      }
      const rr = defaultRepRest(ex);
      if (item.repMin < rr.repMin - 2 || item.repMax > rr.repMax + 3) {
        findings.push({ severity: "info", code: "reps_outside_range", exerciseId: ex.id, day: day.name, value: item.repMin, limit: rr.repMin });
      }
      if (ex.neverToFailure && item.rir === 0) {
        findings.push({ severity: "warn", code: "failure_on_no_failure_lift", exerciseId: ex.id, day: day.name });
      }
    }
    for (const [m, v] of Object.entries(perDay) as [Muscle, number][]) {
      weeklySets[m] = (weeklySets[m] ?? 0) + v;
      if (v >= 1) frequency[m] = (frequency[m] ?? 0) + 1;
    }
    const minutes = estimateMinutes(timed);
    minutesPerDay.push({ day: day.name, minutes });
    if (minutes > ctx.sessionMinutes + 10) {
      findings.push({ severity: "warn", code: "session_too_long", day: day.name, value: minutes, limit: ctx.sessionMinutes });
    }
  }

  const phase: Phase = isBeginner(ctx.experience) ? 0 : 2;
  for (const m of PLANNED_MUSCLES) {
    const sets = weeklySets[m] ?? 0;
    const freq = frequency[m] ?? 0;
    const t = volumeTarget(ctx.experience, phase, ctx.priorityMuscles.includes(m));
    if (sets === 0) {
      findings.push({ severity: "warn", code: "muscle_untrained", muscle: m });
      continue;
    }
    if (sets < t.min) findings.push({ severity: "warn", code: "muscle_low_volume", muscle: m, value: round(sets), limit: t.min });
    if (sets > t.max) findings.push({ severity: "warn", code: "muscle_high_volume", muscle: m, value: round(sets), limit: t.max });
    if (freq < 2) findings.push({ severity: "warn", code: "muscle_low_frequency", muscle: m, value: freq, limit: 2 });
  }

  return {
    weeklySets: Object.fromEntries(Object.entries(weeklySets).map(([k, v]) => [k, round(v)])),
    frequency,
    minutesPerDay,
    findings,
    passes: findings.every((f) => f.severity === "info"),
  };
}

const round = (n: number) => Math.round(n * 100) / 100;
