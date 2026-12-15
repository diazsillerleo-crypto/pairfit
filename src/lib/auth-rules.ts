import { z } from "zod";

export const MAX_ACCOUNTS = 2;

export const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(8).max(128),
});

export const signupSchema = credentialsSchema.extend({
  displayName: z.string().trim().min(1).max(40),
});

export function isEmailAllowed(email: string, allowed: string[]): boolean {
  return allowed.includes(email.trim().toLowerCase());
}
