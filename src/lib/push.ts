import "server-only";
import { sendNotification, WebPushError } from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_PREFS, sendAfter, type NotifyPrefs } from "@/lib/notify-rules";
import { serverEnv } from "@/lib/server-env";

export type PushKind = "partner_event" | "reaction" | "comment" | "nudge" | "reminder" | "missed_day" | "weekly" | "test";

export interface PushMessage {
  userId: string; // recipient
  kind: PushKind;
  dedupeKey: string;
  title: string;
  body: string;
  url: string;
}

/** Older than this, a waiting push is dropped instead of sent (stale news). */
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

const PROFILE_PREFS =
  "timezone, reminders_on, reminder_time, partner_pushes_on, nudges_muted, quiet_start, quiet_end" as const;

interface PrefsRow {
  timezone: string | null;
  reminders_on: boolean | null;
  reminder_time: string | null;
  partner_pushes_on: boolean | null;
  nudges_muted: boolean | null;
  quiet_start: string | null;
  quiet_end: string | null;
}

export function prefsFromRow(r: Partial<PrefsRow> | null | undefined): NotifyPrefs {
  return {
    timezone: r?.timezone ?? DEFAULT_PREFS.timezone,
    remindersOn: r?.reminders_on ?? DEFAULT_PREFS.remindersOn,
    reminderTime: r?.reminder_time ?? DEFAULT_PREFS.reminderTime,
    partnerPushesOn: r?.partner_pushes_on ?? DEFAULT_PREFS.partnerPushesOn,
    nudgesMuted: r?.nudges_muted ?? DEFAULT_PREFS.nudgesMuted,
    quietStart: r?.quiet_start ?? DEFAULT_PREFS.quietStart,
    quietEnd: r?.quiet_end ?? DEFAULT_PREFS.quietEnd,
  };
}

export const PREFS_COLUMNS = PROFILE_PREFS;

export async function loadPrefs(admin: SupabaseClient, userId: string): Promise<NotifyPrefs> {
  const { data } = await admin.from("profiles").select(PROFILE_PREFS).eq("id", userId).maybeSingle();
  return prefsFromRow(data as PrefsRow | null);
}

/** Does the recipient want this kind of push at all? */
export function wants(kind: PushKind, p: NotifyPrefs): boolean {
  switch (kind) {
    case "partner_event":
    case "reaction":
    case "comment":
      return p.partnerPushesOn;
    case "nudge":
    case "missed_day":
      return !p.nudgesMuted;
    case "reminder":
      return p.remindersOn;
    case "weekly":
    case "test":
      return true;
  }
}

/**
 * Record a push in the log. Returns its id if it's new and wanted, or null if
 * it was already sent (same dedupe key) or the person turned that kind off.
 * During the recipient's quiet hours it waits until they end.
 */
export async function queuePush(
  admin: SupabaseClient,
  msg: PushMessage,
  prefs?: NotifyPrefs,
  now = new Date(),
): Promise<string | null> {
  const p = prefs ?? (await loadPrefs(admin, msg.userId));
  if (!wants(msg.kind, p)) return null;
  const { data, error } = await admin
    .from("notification_log")
    .upsert(
      {
        user_id: msg.userId,
        kind: msg.kind,
        dedupe_key: msg.dedupeKey,
        title: msg.title.slice(0, 120),
        body: msg.body.slice(0, 300),
        url: msg.url,
        send_after: sendAfter(now, p).toISOString(),
      },
      { onConflict: "dedupe_key", ignoreDuplicates: true },
    )
    .select("id");
  if (error) {
    console.error("queuePush", error.message);
    return null;
  }
  return data?.[0]?.id ?? null;
}

/**
 * Send waiting pushes that are due (all of them, or only `ids`). Each row is
 * claimed by setting sent_at first, so two senders never deliver it twice.
 */
export async function deliverDue(admin: SupabaseClient, ids?: string[], now = new Date()): Promise<number> {
  const vapid = serverEnv.vapid;
  if (!vapid) return 0;
  let q = admin
    .from("notification_log")
    .select("id, user_id, title, body, url, dedupe_key, send_after")
    .is("sent_at", null)
    .lte("send_after", now.toISOString())
    .order("send_after")
    .limit(200);
  if (ids) {
    if (!ids.length) return 0;
    q = q.in("id", ids);
  }
  const { data: rows, error } = await q;
  if (error || !rows?.length) {
    if (error) console.error("deliverDue", error.message);
    return 0;
  }
  let sent = 0;
  for (const r of rows) {
    const { data: claimed } = await admin
      .from("notification_log")
      .update({ sent_at: now.toISOString() })
      .eq("id", r.id)
      .is("sent_at", null)
      .select("id");
    if (!claimed?.length) continue;
    if (now.getTime() - Date.parse(r.send_after) > MAX_AGE_MS) continue;
    sent += await sendToUser(admin, r.user_id, { title: r.title, body: r.body, url: r.url, tag: r.dedupe_key }, vapid);
  }
  return sent;
}

interface Payload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

/** Push to every active phone of one person. Returns how many accepted it. */
async function sendToUser(
  admin: SupabaseClient,
  userId: string,
  payload: Payload,
  vapid: NonNullable<typeof serverEnv.vapid>,
): Promise<number> {
  const { data: subs } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", userId)
    .eq("active", true);
  let ok = 0;
  for (const s of subs ?? []) {
    try {
      await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), {
        vapidDetails: vapid,
        TTL: 12 * 60 * 60,
        urgency: "normal",
        timeout: 10_000,
      });
      ok++;
      await admin.from("push_subscriptions").update({ last_success_at: new Date().toISOString() }).eq("id", s.id);
    } catch (e) {
      const status = e instanceof WebPushError ? e.statusCode : 0;
      if (status === 404 || status === 410) {
        // The phone dropped this subscription (app removed or permission revoked).
        await admin.from("push_subscriptions").delete().eq("id", s.id);
      } else {
        console.error("push failed", status || (e as Error).message);
      }
    }
  }
  return ok;
}
