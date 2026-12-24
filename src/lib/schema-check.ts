import "server-only";
import { createClient } from "@/lib/supabase/server";

/**
 * The signed-in person's onboarding state, or "outdated" when the database
 * is missing this version's tables/columns/grants (Postgres 42703, 42P01, 42501 / PostgREST PGRST204, PGRST205).
 */
export async function onboardingState(): Promise<"outdated" | "onboarded" | "needs_onboarding" | "no_profile"> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("onboarded_at, onboarding_step").maybeSingle();
  if (error) {
    if (["42703", "42P01", "42501", "PGRST204", "PGRST205"].includes(error.code ?? "")) return "outdated";
    throw error;
  }
  if (!data) return "no_profile";
  // Milestone 4 tables (pairing and the partner feed).
  const m4 = await supabase.from("share_settings").select("user_id").limit(1);
  if (m4.error && ["42703", "42P01", "42501", "PGRST204", "PGRST205"].includes(m4.error.code ?? "")) return "outdated";
  // Milestone 5 (notifications).
  const m5 = await supabase.from("push_subscriptions").select("id").limit(1);
  if (m5.error && ["42703", "42P01", "42501", "PGRST204", "PGRST205"].includes(m5.error.code ?? "")) return "outdated";
  // Milestone 6 (plan coach).
  const m6 = await supabase.from("plan_preferences").select("user_id").limit(1);
  if (m6.error && ["42703", "42P01", "42501", "PGRST204", "PGRST205"].includes(m6.error.code ?? "")) return "outdated";
  // Pause button.
  const pz = await supabase.from("pauses").select("id").limit(1);
  if (pz.error && ["42703", "42P01", "42501", "PGRST204", "PGRST205"].includes(pz.error.code ?? "")) return "outdated";
  return data.onboarded_at ? "onboarded" : "needs_onboarding";
}
