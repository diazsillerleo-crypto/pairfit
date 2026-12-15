import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/config/env";
import { serverEnv } from "@/lib/server-env";

/**
 * Service-role client. Bypasses RLS. Only for trusted server code
 * (allowlisted sign-up, push fan-out, cron). Never import from client code.
 */
export function createAdminClient() {
  return createClient(publicEnv.supabaseUrl, serverEnv.supabaseSecretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
