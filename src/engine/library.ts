import raw from "@/data/exercises.json";
import type { Exercise } from "./types";

export const LIBRARY: Exercise[] = raw as Exercise[];
export const LIBRARY_BY_ID: Record<string, Exercise> = Object.fromEntries(LIBRARY.map((e) => [e.id, e]));

/** True if the owned equipment satisfies every requirement group. */
export function canDo(ex: Pick<Exercise, "requires">, owned: ReadonlySet<string>): boolean {
  return ex.requires.every((group) => group.some((id) => owned.has(id)));
}

export function availableExercises(owned: Iterable<string>, library: Exercise[] = LIBRARY): Exercise[] {
  const set = new Set(owned);
  return library.filter((e) => canDo(e, set));
}

/** Words without a plural "s"/"es", so "crunches" finds "crunch" and "dips" finds "dip". */
function stem(word: string): string {
  if (word.length > 4 && /(ch|sh|x)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

const squash = (s: string) => s.replace(/[^a-z0-9]/g, "");

/**
 * Search by name and aliases. Every word typed must appear somewhere, in any order,
 * ignoring plurals, hyphens and spaces ("bulgarian squats", "deadhangs", "pullup").
 */
export function searchExercises<T extends Pick<Exercise, "name" | "aliases">>(pool: T[], query: string): T[] {
  const words = query
    .toLowerCase()
    .split(/[\s/,]+/)
    .map((w) => squash(w))
    .filter(Boolean)
    .map(stem);
  if (!words.length) return pool;
  return pool.filter((e) => {
    const text = [e.name, ...(e.aliases ?? [])].join(" | ").toLowerCase();
    const flat = squash(text);
    return words.every((w) => text.includes(w) || flat.includes(w));
  });
}
