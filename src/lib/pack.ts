import "server-only";
import { canDo } from "@/engine/library";
import { loadSpecFor } from "@/engine/loadspec";
import { updateBests, type SetForRecord } from "@/engine/records";
import type { Exercise } from "@/engine/types";
import { createClient } from "@/lib/supabase/server";
import type { ActivePlan } from "@/lib/plan";
import { lookupFor } from "@/lib/plan";
import type { UserData } from "@/lib/profile";
import type { LastSet, Pack, PackExercise } from "@/lib/pack-types";

export async function buildPack(data: UserData, plan: ActivePlan): Promise<Pack> {
  const supabase = await createClient();
  const lookup = lookupFor(data);
  const ownedItems = data.setup?.equipment ?? [];
  const owned = new Set(ownedItems.map((e) => e.equipmentId));

  const exercises: Record<string, PackExercise> = {};
  const add = (ex: Exercise) => {
    if (exercises[ex.id]) return;
    exercises[ex.id] = {
      id: ex.id,
      name: ex.name,
      perSide: ex.perSide,
      timed: Boolean(ex.timed),
      twoStacks: Boolean(ex.twoStacks),
      compound: ex.compound,
      neverToFailure: ex.neverToFailure,
      cues: ex.cues,
      mistakes: ex.mistakes,
      setup: data.setup?.kind === "home_speediance" ? (ex.speedianceSetup ?? null) : null,
      load: loadSpecFor(ex, ownedItems),
    };
  };

  const sessions = plan.sessions.map((s) => ({
    id: s.id,
    name: s.name,
    weekday: s.weekday,
    items: s.exercises.flatMap((e) => {
      const ex = lookup(e.exerciseId);
      if (!ex) return [];
      add(ex);
      const swaps = ex.swaps.map(lookup).filter((x): x is Exercise => !!x && canDo(x, owned));
      swaps.forEach(add);
      return [
        {
          planExerciseId: e.id,
          exerciseId: e.exerciseId,
          setsByPhase: e.setsByPhase,
          repMin: e.repMin,
          repMax: e.repMax,
          restS: e.restS,
          startLoad: e.startLoad,
          swaps: swaps.map((x) => x.id),
        },
      ];
    }),
  }));

  const [{ data: setRows }, { data: workoutRows }] = await Promise.all([
    supabase
      .from("workout_sets")
      .select("exercise_id, load_kg, reps, rir, set_index, workout_id, logged_at, workouts!inner(local_date, finished_at)")
      .eq("user_id", data.profile.id) // the partner's shared rows are readable too
      .not("workouts.finished_at", "is", null)
      .order("logged_at", { ascending: false })
      .limit(5000),
    supabase.from("workouts").select("local_date").eq("user_id", data.profile.id).not("finished_at", "is", null).order("local_date", { ascending: false }).limit(400),
  ]);

  const last: Pack["last"] = {};
  const lastWorkout: Record<string, string> = {};
  const all: SetForRecord[] = [];
  for (const r of (setRows ?? []) as unknown as {
    exercise_id: string;
    load_kg: number | null;
    reps: number;
    rir: number | null;
    set_index: number;
    workout_id: string;
    workouts: { local_date: string };
  }[]) {
    const loadKg = r.load_kg === null ? null : Number(r.load_kg);
    all.push({ exerciseId: r.exercise_id, loadKg, reps: r.reps });
    // Rows are newest first: the first workout seen per exercise is the latest one.
    lastWorkout[r.exercise_id] ??= r.workout_id;
    if (lastWorkout[r.exercise_id] !== r.workout_id) continue;
    const entry = (last[r.exercise_id] ??= { date: r.workouts.local_date, sets: [] });
    entry.sets.push({ loadKg, reps: r.reps, rir: r.rir, i: r.set_index } as LastSet & { i: number });
  }
  for (const v of Object.values(last)) {
    (v.sets as (LastSet & { i: number })[]).sort((a, b) => a.i - b.i);
    v.sets = v.sets.map(({ loadKg, reps, rir }) => ({ loadKg, reps, rir }));
  }

  return {
    userId: data.profile.id,
    timezone: data.profile.timezone,
    planId: plan.id,
    blockStart: plan.blockStart,
    sessions,
    exercises,
    last,
    bests: updateBests({}, all),
    workoutDates: [...new Set((workoutRows ?? []).map((w) => w.local_date as string))],
    pauses: data.pauses,
    savedAt: new Date().toISOString(),
  };
}
