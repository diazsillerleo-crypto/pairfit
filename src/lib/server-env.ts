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
};
