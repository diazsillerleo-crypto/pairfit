import "server-only";
import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { localDate } from "@/engine/calendar";
import type { FeedType } from "@/lib/feed";
import { deliverDue, loadPrefs, queuePush } from "@/lib/push";
import { commentText, nudgeText, partnerEventText, reactionText } from "@/lib/push-text";
import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/server-env";

/** The other member of this person's pair, or null. */
export async function partnerOf(admin: SupabaseClient, uid: string): Promise<string | null> {
  const { data: mine } = await admin.from("pair_members").select("pair_id").eq("user_id", uid).maybeSingle();
  if (!mine) return null;
  const { data: other } = await admin
    .from("pair_members")
    .select("user_id")
    .eq("pair_id", mine.pair_id)
    .neq("user_id", uid)
    .maybeSingle();
  return other?.user_id ?? null;
}

async function nameOf(admin: SupabaseClient, uid: string): Promise<string> {
  const { data } = await admin.from("profiles").select("display_name").eq("id", uid).maybeSingle();
  return data?.display_name?.trim() || "Your partner";
}

/** Send the queued pushes right after the response; the cron tick retries anything left. */
function deliverSoon(admin: SupabaseClient, ids: string[]) {
  if (!ids.length) return;
  after(async () => {
    try {
      await deliverDue(admin, ids);
    } catch (e) {
      console.error("deliverSoon", (e as Error).message);
    }
  });
}

/** Push on/off is decided by server keys; without them, nothing is queued. */
function pushReady(): boolean {
  return serverEnv.vapid !== null;
}

export interface NewEventRow {
  id: string;
  type: FeedType;
  category: string;
  payload: Record<string, unknown>;
}

/** Tell the partner about new feed events (workout done, PR, streak), if the actor shares them. */
export async function notifyFeedEvents(actorId: string, events: NewEventRow[]): Promise<void> {
  if (!events.length || !pushReady()) return;
  const admin = createAdminClient();
  const partner = await partnerOf(admin, actorId);
  if (!partner) return;
  const { data: share } = await admin.from("share_settings").select("*").eq("user_id", actorId).maybeSingle();
  const who = await nameOf(admin, actorId);
  const prefs = await loadPrefs(admin, partner);
  const ids: string[] = [];
  for (const e of events) {
    if (!share || (share as Record<string, unknown>)[e.category] !== true) continue;
    const text = partnerEventText(e.type, e.payload, who);
    const id = await queuePush(
      admin,
      { userId: partner, kind: "partner_event", dedupeKey: `event:${e.id}`, url: "/partner", ...text },
      prefs,
    );
    if (id) ids.push(id);
  }
  deliverSoon(admin, ids);
}

/** First reaction from the partner on someone's event. Reacting to your own event sends nothing. */
export async function notifyReaction(reactorId: string, eventId: string, emoji: string): Promise<void> {
  if (!pushReady()) return;
  const admin = createAdminClient();
  const { data: ev } = await admin.from("feed_events").select("actor_id, type, payload").eq("id", eventId).maybeSingle();
  if (!ev || ev.actor_id === reactorId) return;
  if ((await partnerOf(admin, reactorId)) !== ev.actor_id) return;
  const text = reactionText(ev.type as FeedType, ev.payload as Record<string, unknown>, await nameOf(admin, reactorId), emoji);
  const id = await queuePush(admin, {
    userId: ev.actor_id,
    kind: "reaction",
    dedupeKey: `reaction:${eventId}:${reactorId}`,
    url: "/partner",
    ...text,
  });
  deliverSoon(admin, id ? [id] : []);
}

/** A comment goes to the other person in the pair, whoever's event it's on. */
export async function notifyComment(commenterId: string, commentId: string, body: string): Promise<void> {
  if (!pushReady()) return;
  const admin = createAdminClient();
  const partner = await partnerOf(admin, commenterId);
  if (!partner) return;
  const text = commentText(await nameOf(admin, commenterId), body);
  const id = await queuePush(admin, {
    userId: partner,
    kind: "comment",
    dedupeKey: `comment:${commentId}`,
    url: "/partner",
    ...text,
  });
  deliverSoon(admin, id ? [id] : []);
}

export type NudgeResult = "sent" | "already" | "muted" | "unpaired" | "push_off";

/** The partner's "Nudge" button. Once per sender per (sender's) day. */
export async function nudgePartner(senderId: string): Promise<NudgeResult> {
  if (!pushReady()) return "push_off";
  const admin = createAdminClient();
  const partner = await partnerOf(admin, senderId);
  if (!partner) return "unpaired";
  const prefs = await loadPrefs(admin, partner);
  if (prefs.nudgesMuted) return "muted";
  const senderPrefs = await loadPrefs(admin, senderId);
  const day = localDate(new Date(), senderPrefs.timezone);
  const id = await queuePush(
    admin,
    { userId: partner, kind: "nudge", dedupeKey: `nudge:${senderId}:${day}`, url: "/today", ...nudgeText(await nameOf(admin, senderId)) },
    prefs,
  );
  if (!id) return "already";
  deliverSoon(admin, [id]);
  return "sent";
}
