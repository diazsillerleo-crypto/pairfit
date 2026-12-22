"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { REACTIONS } from "@/lib/feed";
import { notifyComment, notifyReaction, nudgePartner as sendNudge, type NudgeResult } from "@/lib/notify";
import { SHARE_KEYS, type ShareKey } from "@/lib/partner";
import { createClient } from "@/lib/supabase/server";

type Result<T = undefined> = { ok: true; value?: T } | { ok: false; error: string };

async function client() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub as string | undefined;
  return { supabase, uid };
}

/** The RPCs raise short codes like "own_code"; pass those to the screen. */
const KNOWN = ["invalid_code", "expired_code", "own_code", "already_paired", "pair_full", "not_signed_in"];
const rpcError = (message?: string) => KNOWN.find((k) => message?.includes(k)) ?? "generic";

export async function createInvite(): Promise<Result<string>> {
  const { supabase, uid } = await client();
  if (!uid) return { ok: false, error: "not_signed_in" };
  const { data, error } = await supabase.rpc("create_invite");
  if (error) return { ok: false, error: rpcError(error.message) };
  return { ok: true, value: data as string };
}

export async function redeemInvite(code: string): Promise<Result> {
  const clean = String(code ?? "").replace(/[^A-Za-z0-9]/g, "");
  if (clean.length !== 6) return { ok: false, error: "invalid_code" };
  const { supabase, uid } = await client();
  if (!uid) return { ok: false, error: "not_signed_in" };
  const { error } = await supabase.rpc("redeem_invite", { code: clean });
  if (error) return { ok: false, error: rpcError(error.message) };
  revalidatePath("/partner");
  return { ok: true };
}

export async function leavePair(): Promise<Result> {
  const { supabase, uid } = await client();
  if (!uid) return { ok: false, error: "not_signed_in" };
  const { error } = await supabase.rpc("leave_pair");
  if (error) return { ok: false, error: "generic" };
  revalidatePath("/partner");
  revalidatePath("/settings");
  return { ok: true };
}

const reactSchema = z.object({ eventId: z.uuid(), emoji: z.enum(REACTIONS), on: z.boolean() });

export async function setReaction(input: { eventId: string; emoji: string; on: boolean }): Promise<Result> {
  const p = reactSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "invalid" };
  const { supabase, uid } = await client();
  if (!uid) return { ok: false, error: "not_signed_in" };
  const { eventId, emoji, on } = p.data;
  const { error } = on
    ? await supabase.from("reactions").upsert({ event_id: eventId, user_id: uid, emoji }, { onConflict: "event_id,user_id,emoji", ignoreDuplicates: true })
    : await supabase.from("reactions").delete().eq("event_id", eventId).eq("user_id", uid).eq("emoji", emoji);
  if (error) return { ok: false, error: "generic" };
  if (on) after(() => notifyReaction(uid, eventId, emoji).catch((e) => console.error("notifyReaction", e)));
  return { ok: true };
}

const commentSchema = z.object({ eventId: z.uuid(), body: z.string().trim().min(1).max(280) });

export async function addComment(input: { eventId: string; body: string }): Promise<Result> {
  const p = commentSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "invalid" };
  const { supabase, uid } = await client();
  if (!uid) return { ok: false, error: "not_signed_in" };
  const { data, error } = await supabase
    .from("comments")
    .insert({ event_id: p.data.eventId, user_id: uid, body: p.data.body })
    .select("id")
    .single();
  if (error) return { ok: false, error: "generic" };
  after(() => notifyComment(uid, data.id, p.data.body).catch((e) => console.error("notifyComment", e)));
  return { ok: true };
}

export async function deleteComment(id: string): Promise<Result> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "invalid" };
  const { supabase, uid } = await client();
  if (!uid) return { ok: false, error: "not_signed_in" };
  const { error } = await supabase.from("comments").delete().eq("id", id).eq("user_id", uid);
  if (error) return { ok: false, error: "generic" };
  return { ok: true };
}

export async function saveSharing(key: string, value: boolean): Promise<Result> {
  if (!SHARE_KEYS.includes(key as ShareKey) || typeof value !== "boolean") return { ok: false, error: "invalid" };
  const { supabase, uid } = await client();
  if (!uid) return { ok: false, error: "not_signed_in" };
  const { error } = await supabase
    .from("share_settings")
    .upsert({ user_id: uid, [key]: value, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) return { ok: false, error: "generic" };
  revalidatePath("/partner");
  return { ok: true };
}

export async function nudgePartner(): Promise<Result<NudgeResult>> {
  const { uid } = await client();
  if (!uid) return { ok: false, error: "not_signed_in" };
  try {
    return { ok: true, value: await sendNudge(uid) };
  } catch {
    return { ok: false, error: "generic" };
  }
}
