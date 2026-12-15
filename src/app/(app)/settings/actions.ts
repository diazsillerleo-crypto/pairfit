"use server";

import { cookies } from "next/headers";
import { z } from "zod";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { ACCENTS, MODES } from "@/theme/themes";
import { THEME_COOKIE, encodeTheme } from "@/theme/cookie";

const themeSchema = z.object({ accent: z.enum(ACCENTS), mode: z.enum(MODES) });

export async function saveTheme(input: { accent: string; mode: string }) {
  const parsed = themeSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const };
  const user = await getCurrentUser();
  if (!user) return { ok: false as const };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ theme_accent: parsed.data.accent, theme_mode: parsed.data.mode })
    .eq("id", user.id);

  (await cookies()).set(THEME_COOKIE, encodeTheme(parsed.data.accent, parsed.data.mode), {
    path: "/",
    maxAge: 60 * 60 * 24 * 400,
    sameSite: "lax",
  });
  return { ok: !error };
}
