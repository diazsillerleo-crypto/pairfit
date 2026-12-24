/**
 * Turns a routine written as text (a table, a list, notes from the phone)
 * into days, exercises, sets and reps, without guessing numbers: every
 * number comes from the text, and anything unclear is flagged for the
 * person to fix before saving.
 */
import type { Exercise } from "./types";
import { searchExercises } from "./library";

export interface ParsedExercise {
  /** The line as written, for checking. */
  text: string;
  /** Matched exercise, or null when the person must pick one. */
  exerciseId: string | null;
  /** How the match was made: an id in the text, the exact name, or a best guess to check. */
  match: "id" | "name" | "guess" | "coach" | "none";
  /** A number that isn't in the text (only the coach's reading can have one). */
  unsure?: boolean;
  sets: number;
  repMin: number;
  repMax: number;
}
export interface ParsedDay {
  name: string;
  weekday: number | null;
  exercises: ParsedExercise[];
}

const WEEKDAYS: [RegExp, number][] = [
  [/\b(sunday|sun)\b/i, 0],
  [/\b(monday|mon)\b/i, 1],
  [/\b(tuesday|tues|tue)\b/i, 2],
  [/\b(wednesday|wed)\b/i, 3],
  [/\b(thursday|thurs|thu)\b/i, 4],
  [/\b(friday|fri)\b/i, 5],
  [/\b(saturday|sat)\b/i, 6],
];

/** "4 × 5–8", "3x10-12", "2 × 20–45 s", "3 sets of 8 to 12", "4 x 10". First one on the line wins. */
const SETS_REPS = /(\d{1,2})\s*(?:[×xX*]|sets?\s+(?:of\s+)?)\s*(\d{1,3})(?:\s*(?:[–—-]|to)\s*(\d{1,3}))?\s*(?:s\b|sec|seconds|reps?)?/;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9°]+/g, " ").trim();

function weekdayOf(line: string): number | null {
  for (const [re, d] of WEEKDAYS) if (re.test(line)) return d;
  return null;
}

/** A heading line names a day ("## Monday: Upper", "Monday - Upper", "Day 1: Push"). */
function headingOf(line: string): { name: string; weekday: number | null } | null {
  const clean = line.replace(/^#+\s*/, "").replace(/\*\*/g, "").trim();
  if (!clean || clean.includes("|") || SETS_REPS.test(clean)) return null;
  const wd = weekdayOf(clean);
  const day = /^day\s*\d+/i.test(clean);
  if (wd === null && !day) return null;
  if (clean.length > 40) return null;
  let name = clean;
  for (const [re] of WEEKDAYS) name = name.replace(re, " ");
  name = name.replace(/^\s*day\s*\d+/i, " ").replace(/[:\-–—()]+/g, " ").replace(/\s+/g, " ").trim();
  return { name: (name || clean).slice(0, 30), weekday: wd };
}

/** Best word overlap ("Leg raises" → "Hanging leg raise"); at least half the words must match. */
function closest(pool: Exercise[], text: string): Exercise | undefined {
  const stem = (w: string) => w.replace(/(es|s)$/, "");
  // Equipment words alone ("machine", "cable") say nothing about the movement.
  const generic = new Set(["machine", "cable", "dumbbell", "barbell", "single", "arm", "seated", "standing", "smith", "weighted", "the", "and", "with"]);
  const want = new Set(norm(text).split(" ").filter((w) => w.length > 2 && !generic.has(w)).map(stem));
  if (!want.size) return undefined;
  let best: Exercise | undefined;
  let score = 0;
  for (const e of pool) {
    const have = new Set(norm(e.name).split(" ").map(stem));
    const hit = [...want].filter((w) => have.has(w)).length / want.size;
    if (hit > score) [best, score] = [e, hit];
  }
  return score >= 0.5 ? best : undefined;
}

/** `pool`: your own exercises first, then the library. */
export function parseRoutineText(text: string, pool: Exercise[]): ParsedDay[] {
  const byId = new Map(pool.map((e) => [e.id, e]));
  const byName = new Map<string, Exercise>();
  for (const e of pool) {
    // First one wins, so put your own exercises first in the pool.
    for (const n of [e.name, ...(e.aliases ?? [])]) if (!byName.has(norm(n))) byName.set(norm(n), e);
  }
  const days: ParsedDay[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const h = headingOf(line);
    if (h) {
      days.push({ name: h.name, weekday: h.weekday, exercises: [] });
      continue;
    }
    const m = line.match(SETS_REPS);
    if (!m) continue;
    const cells = line.split("|").map((c) => c.trim()).filter(Boolean);
    // Exercise name: the first table cell, or the text before the numbers.
    const nameText = (cells.length > 1 ? cells[0] : line.slice(0, m.index)).replace(/^[-*•\d.)\s]+/, "").replace(/[:\-–—\s]+$/, "").trim();
    if (!nameText || /^exercise$/i.test(nameText)) continue;
    const sets = Number(m[1]);
    const repMin = Number(m[2]);
    const repMax = m[3] ? Number(m[3]) : repMin;
    // Match: an exact id anywhere on the line, then the exact name, then a best guess.
    let ex: Exercise | undefined;
    let match: ParsedExercise["match"] = "none";
    const idToken = line.match(/\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/g)?.find((tok) => byId.has(tok));
    if (idToken) {
      ex = byId.get(idToken);
      match = "id";
    } else if (byName.has(norm(nameText))) {
      ex = byName.get(norm(nameText));
      match = "name";
    } else {
      ex = searchExercises(pool, nameText)[0] ?? closest(pool, nameText);
      match = ex ? "guess" : "none";
    }
    if (!days.length) days.push({ name: "Day 1", weekday: null, exercises: [] });
    days[days.length - 1].exercises.push({ text: nameText, exerciseId: ex?.id ?? null, match, sets, repMin: Math.min(repMin, repMax), repMax: Math.max(repMin, repMax) });
  }
  return days.filter((d) => d.exercises.length);
}

/** Problems that must be fixed before saving (shown on the check screen). */
export function importProblems(days: ParsedDay[]): string[] {
  const out: string[] = [];
  if (!days.length) out.push("no_days");
  const seen = new Set<number>();
  for (const d of days) {
    if (d.weekday === null) out.push(`weekday:${d.name}`);
    else if (seen.has(d.weekday)) out.push(`duplicate:${d.name}`);
    else seen.add(d.weekday);
    for (const e of d.exercises) {
      if (!e.exerciseId) out.push(`unmatched:${d.name}:${e.text}`);
      if (e.sets < 1 || e.sets > 10 || e.repMin < 1 || e.repMax > 180 || e.repMin > e.repMax) out.push(`numbers:${d.name}:${e.text}`);
    }
  }
  return out;
}

/** Every number written in the text, for checking the coach's reading against it. */
export function numbersIn(text: string): Set<number> {
  return new Set((text.match(/\d+/g) ?? []).map(Number));
}
