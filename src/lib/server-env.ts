import "server-only";
import { parseAllowedEmails } from "./parse-allowed-emails";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return v;
}

export const serverEnv = {
  get supabaseSecretKey() {
    return required("SUPABASE_SECRET_KEY");
  },
  get allowedEmails() {
    return parseAllowedEmails(process.env.ALLOWED_EMAILS);
  },
  /** Web push keys; null until they're set in Vercel (the app works without push). */
  get vapid(): { publicKey: string; privateKey: string; subject: string } | null {
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    if (!publicKey || !privateKey) return null;
    return { publicKey, privateKey, subject: process.env.VAPID_SUBJECT || appOrigin() };
  },
  get cronSecret(): string | null {
    return process.env.CRON_SECRET || null;
  },
};

/** Apple rejects push keys whose contact isn't a real mailto: or https: address. */
function appOrigin(): string {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}` : "https://pairfit.invalid";
}
