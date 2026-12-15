import { describe, expect, it } from "vitest";
import { t } from "./index";

describe("t()", () => {
  it("returns nested strings", () => {
    expect(t("nav.today")).toBe("Today");
    expect(t("auth.errors.notAllowed")).toMatch(/private/);
  });
  it("interpolates variables", () => {
    expect(t("settings.signedInAs", { email: "a@b.c" })).toBe("Signed in as a@b.c");
  });
});
