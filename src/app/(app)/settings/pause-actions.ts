"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { addDays, localDate } from "@/engine/calendar";
import { openPause, PAUSE_BACKDATE_DAYS, resumeEnd } from "@/engine/pauses";
import { loadUserData } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";

export type PauseError = "invalid" | "too_early" | "overlaps" | "already" | "not_paused" | "not_signed_in" | "error";
type Result = { ok: true } | { ok: false; error: PauseError };

const startSchema = z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

/** Start a break, today or up to two weeks back (to cover one that already began). */
export async function startPause(input: unknown): Promise<Result> {
  const p = startSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "invalid" };
  const data = await loadUserData();
  if (!data) return { ok: false, error: "not_signed_in" };
  const today = localDate(new Date(), data.profile.timezone);
  const from = p.data.from;
  if (from > today) return { ok: false, error: "invalid" };
  if (from < addDays(today, -PAUSE_BACKDATE_DAYS)) return { ok: false, error: "too_early" };
  if (openPause(data.pauses)) return { ok: false, error: "already" };
  if (data.pauses.some((x) => x.to !== null && x.to >= from)) return { ok: false, error: "overlaps" };
  const supabase = await createClient();
  const { error } = await supabase.from("pauses").insert({ user_id: data.profile.id, start_date: from });
  if (error) return { ok: false, error: error.code === "23505" ? "already" : "error" };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** End the break. Today counts again; the pause covers up to yesterday. */
export async function endPause(): Promise<Result> {
  const data = await loadUserData();
  if (!data) return { ok: false, error: "not_signed_in" };
  const open = openPause(data.pauses);
  if (!open) return { ok: false, error: "not_paused" };
  const end = resumeEnd(open, localDate(new Date(), data.profile.timezone));
  const supabase = await createClient();
  const q = supabase.from("pauses");
  const { error } = end
    ? await q.update({ end_date: end }).eq("user_id", data.profile.id).is("end_date", null)
    : await q.delete().eq("user_id", data.profile.id).is("end_date", null);
  if (error) return { ok: false, error: "error" };
  revalidatePath("/", "layout");
  return { ok: true };
}
