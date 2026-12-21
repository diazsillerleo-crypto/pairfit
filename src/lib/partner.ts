import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { FeedType } from "@/lib/feed";
import { REACTIONS } from "@/lib/feed";

export type ShareKey = "workouts" | "prs" | "streaks" | "checkin_done" | "nutrition_adherence" | "body_weight" | "photos";
export const SHARE_KEYS: ShareKey[] = ["workouts", "prs", "streaks", "checkin_done", "nutrition_adherence", "body_weight", "photos"];
export type ShareSettings = Record<ShareKey, boolean>;

export interface FeedItem {
  id: string;
  mine: boolean;
  type: FeedType;
  payload: Record<string, unknown>;
  createdAt: string;
  reactions: { emoji: string; count: number; mine: boolean }[];
  comments: { id: string; mine: boolean; body: string; createdAt: string }[];
}

export interface PartnerState {
  me: { id: string; name: string; timezone: string };
  partner: { id: string; name: string } | null;
  /** An unused code you made earlier (the code itself was shown once). */
  pendingInviteExpiresAt: string | null;
  feed: FeedItem[];
}

export async function loadPartnerState(opts: { feed?: boolean } = {}): Promise<PartnerState | null> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub as string | undefined;
  if (!uid) return null;

  const [{ data: me }, { data: card }, { data: invite }] = await Promise.all([
    supabase.from("profiles").select("display_name, timezone").eq("id", uid).single(),
    supabase.rpc("partner_card"),
    supabase
      .from("pair_invites")
      .select("expires_at")
      .eq("created_by", uid)
      .is("used_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("expires_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const p = (card as { user_id: string; display_name: string }[] | null)?.[0];
  const state: PartnerState = {
    me: { id: uid, name: me?.display_name ?? "", timezone: me?.timezone ?? "America/Monterrey" },
    partner: p ? { id: p.user_id, name: p.display_name } : null,
    pendingInviteExpiresAt: invite?.expires_at ?? null,
    feed: [],
  };
  if (!state.partner || opts.feed === false) return state;

  // RLS returns my events plus the partner's shared ones.
  const { data: rows } = await supabase
    .from("feed_events")
    .select("id, actor_id, type, payload, created_at, reactions(emoji, user_id), comments(id, user_id, body, created_at)")
    .in("actor_id", [uid, state.partner.id])
    .order("created_at", { ascending: false })
    .limit(50);
  state.feed = (rows ?? []).map((r) => {
    const reactions = (r.reactions ?? []) as { emoji: string; user_id: string }[];
    const comments = ((r.comments ?? []) as { id: string; user_id: string; body: string; created_at: string }[]).sort((a, b) =>
      a.created_at.localeCompare(b.created_at),
    );
    return {
      id: r.id as string,
      mine: r.actor_id === uid,
      type: r.type as FeedType,
      payload: (r.payload ?? {}) as Record<string, unknown>,
      createdAt: r.created_at as string,
      reactions: REACTIONS.map((emoji) => {
        const these = reactions.filter((x) => x.emoji === emoji);
        return { emoji, count: these.length, mine: these.some((x) => x.user_id === uid) };
      }),
      comments: comments.map((c) => ({ id: c.id, mine: c.user_id === uid, body: c.body, createdAt: c.created_at })),
    };
  });
  return state;
}

export async function loadShareSettings(): Promise<ShareSettings | null> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub as string | undefined;
  if (!uid) return null;
  const { data } = await supabase.from("share_settings").select(SHARE_KEYS.join(", ")).eq("user_id", uid).maybeSingle();
  const defaults: ShareSettings = { workouts: true, prs: true, streaks: true, checkin_done: true, nutrition_adherence: true, body_weight: false, photos: false };
  return { ...defaults, ...((data as Partial<ShareSettings> | null) ?? {}) };
}
