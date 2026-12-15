import { describe, expect, it } from "vitest";
import { decodeTheme, encodeTheme } from "./cookie";

describe("theme cookie", () => {
  it("round-trips", () => {
    expect(decodeTheme(encodeTheme("pink", "dark"))).toEqual({ accent: "pink", mode: "dark" });
  });
  it("falls back to defaults on garbage", () => {
    expect(decodeTheme("nope.<script>")).toEqual({ accent: "blue", mode: "system" });
    expect(decodeTheme(undefined)).toEqual({ accent: "blue", mode: "system" });
  });
});
