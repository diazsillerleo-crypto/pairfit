import { after, NextResponse } from "next/server";
import { localDate } from "@/engine/calendar";
import { findPrs, updateBests, type PrHit, type SetForRecord } from "@/engine/records";
import { computeStreak } from "@/engine/streak";
import { loadSpecFor } from "@/engine/loadspec";
import { keysForDeletedWorkout, prEvent, streakEvents, workoutEvent, type ExerciseInfo, type NewFeedEvent } from "@/lib/feed";
import { notifyFeedEvents, type NewEventRow } from "@/lib/notify";
import { lookupFor } from "@/lib/plan";
import { loadUserData } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { syncBatchSchema } from "@/lib/sync-schema";

/**
 * Receives the phone's outbox. Every write is an upsert keyed by ids made on
 * the phone, so sending the same batch twice is harmless.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub as string | undefined;
  if (!uid) return NextResponse.json({ error: "not_signed_in" }, { status: 401 });

  const parsed = syncBatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const b = parsed.data;

  if (b.workouts.length) {
    const { error } = await supabase.from("workouts").upsert(
      b.workouts.map((w) => ({
        id: w.id,
        user_id: uid,
        plan_session_id: w.planSessionId,
        session_name: w.sessionName,
        local_date: w.localDate,
        block_week: w.blockWeek,
        started_at: w.startedAt,
        finished_at: w.finishedAt,
        duration_s: w.durationS,
        volume_kg: w.volumeKg,
      })),
    );
    if (error) return fail(error);
  }
  if (b.sets.length) {
    const { error } = await supabase.from("workout_sets").upsert(
      b.sets.map((s) => ({
        id: s.id,
        workout_id: s.workoutId,
        user_id: uid,
        exercise_id: s.exerciseId,
        swapped_from: s.swappedFrom,
        set_index: s.setIndex,
        load_kg: s.loadKg,
        reps: s.reps,
        rir: s.rir,
        logged_at: s.loggedAt,
      })),
    );
    if (error) return fail(error);
  }
  if (b.deletedSetIds.length) {
    const { error } = await supabase.from("workout_sets").delete().in("id", b.deletedSetIds);
    if (error) return fail(error);
  }
  if (b.deletedWorkoutIds.length) {
    const { error } = await supabase.from("workouts").delete().in("id", b.deletedWorkoutIds);
    if (error) return fail(error);
    // Their feed events go too (reactions and comments cascade).
    const or = b.deletedWorkoutIds
      .map(keysForDeletedWorkout)
      .flatMap((k) => [`dedupe_key.eq.${k.exact}`, `dedupe_key.like.${k.prefix}*`])
      .join(",");
    const { error: fe } = await supabase.from("feed_events").delete().eq("actor_id", uid).or(or);
    if (fe) return fail(fe);
  }

  // PRs and streak for workouts finished in this batch.
  const finished = b.workouts.filter((w) => w.finishedAt).sort((a, c) => a.finishedAt!.localeCompare(c.finishedAt!));
  const prs: (PrHit & { workoutId: string })[] = [];
  const events: NewFeedEvent[] = [];
  let info: (exerciseId: string) => ExerciseInfo = (id) => ({ name: id, unit: null, timed: false });
  if (finished.length) {
    const data = await loadUserData();
    if (data) {
      const lookup = lookupFor(data);
      const owned = data.setup?.equipment ?? [];
      info = (id) => {
        const ex = lookup(id);
        return { name: ex?.name ?? id, unit: ex ? (loadSpecFor(ex, owned)?.unit ?? null) : null, timed: Boolean(ex?.timed) };
      };
    }
  }
  if (finished.length) {
    const ids = finished.map((w) => w.id);
    const { data: rows, error } = await supabase
      .from("workout_sets")
      .select("workout_id, exercise_id, load_kg, reps, workouts!inner(finished_at)")
      .eq("user_id", uid) // the partner's shared rows are readable too
      .not("workouts.finished_at", "is", null)
      .limit(20000);
    if (error) return fail(error);
    const toSet = (r: { exercise_id: string; load_kg: number | null; reps: number }): SetForRecord => ({
      exerciseId: r.exercise_id,
      loadKg: r.load_kg === null ? null : Number(r.load_kg),
      reps: r.reps,
    });
    let bests = updateBests({}, (rows ?? []).filter((r) => !ids.includes(r.workout_id)).map(toSet));
    for (const w of finished) {
      const sets = (rows ?? []).filter((r) => r.workout_id === w.id).map(toSet);
      const hits = findPrs(sets, bests);
      events.push(workoutEvent(w, sets, info));
      prs.push(...hits.map((h) => ({ ...h, workoutId: w.id })));
      bests = updateBests(bests, sets);
    }
    events.push(...prs.map((p) => prEvent(p, info)));
    if (prs.length) {
      const { error: pe } = await supabase.from("personal_records").upsert(
        prs.map((p) => ({
          user_id: uid,
          exercise_id: p.exerciseId,
          kind: p.kind,
          value: p.value,
          previous: p.previous,
          load_kg: p.loadKg,
          reps: p.reps,
          workout_id: p.workoutId,
          achieved_at: finished.find((w) => w.id === p.workoutId)!.finishedAt,
        })),
        { onConflict: "user_id,exercise_id,kind,workout_id", ignoreDuplicates: true },
      );
      if (pe) return fail(pe);
    }
  }

  let streak = null;
  if (finished.length || b.deletedWorkoutIds.length) {
    const [{ data: profile }, { data: sessions }, { data: dates }, { data: pauses }] = await Promise.all([
      supabase.from("profiles").select("timezone").eq("id", uid).single(),
      supabase.from("plan_sessions").select("weekday, plans!inner(status)").eq("plans.status", "active"),
      supabase.from("workouts").select("local_date").eq("user_id", uid).not("finished_at", "is", null).order("local_date", { ascending: false }).limit(400),
      supabase.from("pauses").select("start_date, end_date").eq("user_id", uid),
    ]);
    const today = localDate(new Date(), profile?.timezone ?? "America/Monterrey");
    const { data: before } = await supabase.from("user_stats").select("current_streak").eq("user_id", uid).maybeSingle();
    streak = computeStreak(
      (sessions ?? []).map((s) => s.weekday as number),
      (dates ?? []).map((d) => d.local_date as string),
      today,
      (pauses ?? []).map((p) => ({ from: p.start_date as string, to: (p.end_date as string | null) ?? null })),
    );
    await supabase
      .from("user_stats")
      .upsert({ user_id: uid, current_streak: streak.current, best_streak: streak.best, updated_at: new Date().toISOString() });
    if (finished.length) events.push(...streakEvents(before?.current_streak ?? 0, streak.current, today));
  }

  if (events.length) {
    // Same dedupe key = same event, so a re-sent batch never posts twice.
    const { data: inserted, error: ee } = await supabase
      .from("feed_events")
      .upsert(
        events.map((e) => ({ actor_id: uid, type: e.type, category: e.category, payload: e.payload, dedupe_key: e.dedupeKey })),
        { onConflict: "actor_id,dedupe_key", ignoreDuplicates: true },
      )
      .select("id, type, category, payload"); // only rows that are new
    if (ee) return fail(ee);
    const fresh = (inserted ?? []) as NewEventRow[];
    if (fresh.length) {
      // Push to the partner after replying, so the phone isn't kept waiting.
      after(() => notifyFeedEvents(uid, fresh).catch((e) => console.error("notifyFeedEvents", e)));
    }
  }

  return NextResponse.json({ ok: true, prs, streak });
}

function fail(error: { message?: string; code?: string }) {
  // 4xx for bad data (the phone should drop it), 5xx for anything that may work on retry.
  const bad = error.code && /^(22|23)/.test(error.code);
  return NextResponse.json({ error: error.message ?? "error", code: error.code }, { status: bad ? 422 : 500 });
}
