"use server";

import { z } from "zod";
import { deliverDue, queuePush } from "@/lib/push";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_PREFS } from "@/lib/notify-rules";
import { t } from "@/i18n";

async function userId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return (data?.claims?.sub as string | undefined) ?? null;
}

const b64url = z.string().regex(/^[A-Za-z0-9_-]+=*$/).max(200);
const subSchema = z.object({
  endpoint: z.url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: b64url, auth: b64url }),
  label: z.string().max(80).default(""),
});

/**
 * Save this phone's push subscription for the signed-in person. Written with
 * the service role so a phone that changes hands (log out, log in as the
 * other person) moves to the new owner.
 */
export async function savePushSubscription(input: unknown): Promise<{ ok: boolean }> {
  const uid = await userId();
  if (!uid) return { ok: false };
  const p = subSchema.safeParse(input);
  if (!p.success) return { ok: false };
  const admin = createAdminClient();
  const { error } = await admin.from("push_subscriptions").upsert(
    {
      user_id: uid,
      endpoint: p.data.endpoint,
      p256dh: p.data.keys.p256dh,
      auth: p.data.keys.auth,
      device_label: p.data.label,
      active: true,
    },
    { onConflict: "endpoint" },
  );
  if (error) console.error("savePushSubscription", error.message);
  return { ok: !error };
}

/** "Send a test" button: a push to this person's phones right now, ignoring quiet hours. */
export async function sendTestPush(): Promise<{ ok: boolean; sent: number }> {
  const uid = await userId();
  if (!uid) return { ok: false, sent: 0 };
  const admin = createAdminClient();
  const id = await queuePush(
    admin,
    {
      userId: uid,
      kind: "test",
      dedupeKey: `test:${uid}:${Date.now()}`,
      title: t("settings.notify.testTitle"),
      body: t("settings.notify.testBody"),
      url: "/settings",
    },
    { ...DEFAULT_PREFS, quietStart: "00:00", quietEnd: "00:00" },
  );
  if (!id) return { ok: false, sent: 0 };
  const sent = await deliverDue(admin, [id]);
  return { ok: true, sent };
}

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const prefsSchema = z
  .object({
    reminders_on: z.boolean(),
    reminder_time: time,
    partner_pushes_on: z.boolean(),
    nudges_muted: z.boolean(),
    quiet_start: time,
    quiet_end: time,
  })
  .partial();

export async function saveNotifyPrefs(input: unknown): Promise<{ ok: boolean }> {
  const p = prefsSchema.safeParse(input);
  if (!p.success || Object.keys(p.data).length === 0) return { ok: false };
  const uid = await userId();
  if (!uid) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(p.data).eq("id", uid);
  return { ok: !error };
}
