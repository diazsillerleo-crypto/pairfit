"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/server-env";
import { credentialsSchema, isEmailAllowed, MAX_ACCOUNTS, signupSchema } from "@/lib/auth-rules";
import { THEME_COOKIE, encodeTheme } from "@/theme/cookie";
import { isAccent, isMode } from "@/theme/themes";
import type { MessageKey } from "@/i18n";

export type AuthState = { error?: MessageKey } | undefined;

async function syncThemeCookie() {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("theme_accent, theme_mode").maybeSingle();
  if (data && isAccent(data.theme_accent) && isMode(data.theme_mode)) {
    (await cookies()).set(THEME_COOKIE, encodeTheme(data.theme_accent, data.theme_mode), {
      path: "/",
      maxAge: 60 * 60 * 24 * 400,
      sameSite: "lax",
    });
  }
}

export async function logIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: "auth.errors.invalidCredentials" };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "auth.errors.invalidCredentials" };

  await syncThemeCookie();
  redirect("/today");
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = signupSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    displayName: formData.get("displayName"),
  });
  if (!parsed.success) {
    const pw = parsed.error.issues.some((i) => i.path[0] === "password");
    return { error: pw ? "auth.errors.weakPassword" : "auth.errors.invalidInput" };
  }
  const { email, password, displayName } = parsed.data;

  // Private app: only the two allow-listed emails can create accounts.
  if (!isEmailAllowed(email, serverEnv.allowedEmails)) return { error: "auth.errors.notAllowed" };

  const admin = createAdminClient();
  const { data: list, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 50 });
  if (listError) return { error: "auth.errors.generic" };
  if (list.users.some((u) => u.email?.toLowerCase() === email)) return { error: "auth.errors.alreadyExists" };
  if (list.users.length >= MAX_ACCOUNTS) return { error: "auth.errors.notAllowed" };

  // Public sign-ups are disabled in Supabase; the admin API creates the user
  // already confirmed, so no email has to be sent.
  const { error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: displayName },
  });
  if (createError) {
    return { error: createError.code === "weak_password" ? "auth.errors.weakPassword" : "auth.errors.generic" };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "auth.errors.generic" };
  redirect("/today");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
