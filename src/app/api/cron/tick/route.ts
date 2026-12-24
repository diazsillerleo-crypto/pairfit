import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { addDays, localDate } from "@/engine/calendar";
import { computeStreak } from "@/engine/streak";
import { partnerOf } from "@/lib/notify";
import { localClock, scheduledDue, weekCounts, type DayFacts } from "@/lib/notify-rules";
import { deliverDue, PREFS_COLUMNS, prefsFromRow, queuePush } from "@/lib/push";
import { missedText, reminderText, weeklyText } from "@/lib/push-text";
import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/server-env";

export const maxDuration = 60;

/**
 * Called every 15 minutes by Supabase Cron (see the notifications migration).
 * Sends training-day reminders, missed-day nudges and the Sunday summary,
 * delivers pushes that waited for quiet hours, and keeps streaks current.
 */
export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const admin = createAdminClient();
  const now = new Date();

  const { data: people, error } = await admin
    .from("profiles")
    .select(`id, display_name, ${PREFS_COLUMNS}`)
    .not("onboarded_at", "is", null);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const facts = new Map<string, DayFacts & { sessions: { weekday: number; name: string; position: number }[] }>();
  const factsFor = async (uid: string, timezone: string) => {
    const cached = facts.get(uid);
    if (cached) return cached;
    const since = addDays(localDate(now, timezone), -400);
    const [{ data: plan }, { data: dates }, { data: pauses }] = await Promise.all([
      admin
        .from("plans")
        .select("block_start, plan_sessions(weekday, name, position)")
        .eq("user_id", uid)
        .eq("status", "active")
        .maybeSingle(),
      admin
        .from("workouts")
        .select("local_date")
        .eq("user_id", uid)
        .not("finished_at", "is", null)
        .gte("local_date", since)
        .order("local_date", { ascending: false })
        .limit(1000),
      admin.from("pauses").select("start_date, end_date").eq("user_id", uid),
    ]);
    const sessions = ((plan?.plan_sessions ?? []) as { weekday: number; name: string; position: number }[]).slice();
    const f = {
      plannedWeekdays: sessions.map((s) => s.weekday),
      planStart: (plan?.block_start as string | undefined) ?? null,
      doneDates: new Set((dates ?? []).map((d) => d.local_date as string)),
      paused: (pauses ?? []).map((p) => ({ from: p.start_date as string, to: (p.end_date as string | null) ?? null })),
      sessions,
    };
    facts.set(uid, f);
    return f;
  };

  let queued = 0;
  for (const person of people ?? []) {
    const prefs = prefsFromRow(person);
    const f = await factsFor(person.id, prefs.timezone);

    // Streak: a missed day only shows once the next planned day has passed, without a sync.
    const today = localClock(now, prefs.timezone).date;
    const streak = computeStreak(f.plannedWeekdays, [...f.doneDates], today, f.paused);
    const { data: stats } = await admin.from("user_stats").select("current_streak").eq("user_id", person.id).maybeSingle();
    if (stats && stats.current_streak !== streak.current) {
      await admin.from("user_stats").update({ current_streak: streak.current, updated_at: now.toISOString() }).eq("user_id", person.id);
    }

    if (!serverEnv.vapid) continue;
    for (const due of scheduledDue(person.id, now, prefs, f)) {
      let text: { title: string; body: string };
      if (due.kind === "reminder") {
        const weekday = localClock(now, prefs.timezone).weekday;
        const s = f.sessions.filter((x) => x.weekday === weekday).sort((a, b) => a.position - b.position)[0];
        text = reminderText(s?.name ?? null);
      } else if (due.kind === "missed_day") {
        text = missedText();
      } else {
        const partnerId = await partnerOf(admin, person.id);
        let partner: { who: string; done: number } | null = null;
        if (partnerId) {
          const [{ data: share }, { data: prof }] = await Promise.all([
            admin.from("share_settings").select("workouts").eq("user_id", partnerId).maybeSingle(),
            admin.from("profiles").select(`display_name, ${PREFS_COLUMNS}`).eq("id", partnerId).maybeSingle(),
          ]);
          if (share?.workouts && prof) {
            const pf = await factsFor(partnerId, prefsFromRow(prof).timezone);
            partner = { who: prof.display_name?.trim() || "Your partner", done: weekCounts(due.day, pf).done };
          }
        }
        const own = weekCounts(due.day, f);
        if (own.planned === 0 && own.done === 0) continue; // nothing to sum up
        text = weeklyText(own, partner);
      }
      const id = await queuePush(admin, { userId: person.id, kind: due.kind, dedupeKey: due.dedupeKey, url: "/today", ...text }, prefs, now);
      if (id) queued++;
    }
  }

  const sent = await deliverDue(admin, undefined, now);
  return NextResponse.json({ ok: true, people: people?.length ?? 0, queued, sent });
}

function authorized(request: Request): boolean {
  const secret = serverEnv.cronSecret;
  if (!secret) return false;
  const got = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}
