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
