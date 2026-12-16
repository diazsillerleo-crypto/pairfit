import "server-only";
import { createClient } from "@/lib/supabase/server";

/**
 * The signed-in person's onboarding state, or "outdated" when the database
 * is missing this version's tables/columns (Postgres 42703 / PostgREST PGRST204, 42P01).
 */
export async function onboardingState(): Promise<"outdated" | "onboarded" | "needs_onboarding" | "no_profile"> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("onboarded_at, onboarding_step").maybeSingle();
  if (error) {
    if (["42703", "42P01", "PGRST204", "PGRST205"].includes(error.code ?? "")) return "outdated";
    throw error;
  }
  if (!data) return "no_profile";
  return data.onboarded_at ? "onboarded" : "needs_onboarding";
}
