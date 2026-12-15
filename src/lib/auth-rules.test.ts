import { describe, expect, it } from "vitest";
import { credentialsSchema, isEmailAllowed, signupSchema } from "./auth-rules";
import { parseAllowedEmails } from "./parse-allowed-emails";

describe("allowlist", () => {
  const allowed = parseAllowedEmails(" A@Example.com, b@example.com ;;");
  it("parses and normalises the env var", () => {
    expect(allowed).toEqual(["a@example.com", "b@example.com"]);
  });
  it("matches case-insensitively", () => {
    expect(isEmailAllowed("a@EXAMPLE.com ", allowed)).toBe(true);
    expect(isEmailAllowed("c@example.com", allowed)).toBe(false);
  });
  it("an empty allowlist allows nobody", () => {
    expect(isEmailAllowed("a@example.com", parseAllowedEmails(undefined))).toBe(false);
  });
});

describe("schemas", () => {
  it("rejects short passwords", () => {
    expect(credentialsSchema.safeParse({ email: "a@b.co", password: "short" }).success).toBe(false);
  });
  it("normalises email", () => {
    const r = signupSchema.parse({ email: " A@B.co ", password: "longenough", displayName: "Leo" });
    expect(r.email).toBe("a@b.co");
  });
});
