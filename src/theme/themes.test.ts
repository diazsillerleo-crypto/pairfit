import { describe, expect, it } from "vitest";
import { ACCENTS, ACCENT_PALETTES, BASE, contrast, themeCss } from "./themes";

const AA_TEXT = 4.5;
const AA_UI = 3; // WCAG 1.4.11 non-text contrast (rings, chart lines, borders of controls)

describe("theme contrast (WCAG AA)", () => {
  for (const mode of ["light", "dark"] as const) {
    const base = BASE[mode];

    it(`${mode}: body and muted text are readable`, () => {
      for (const surface of [base.background, base.card]) {
        expect(contrast(base.foreground, surface)).toBeGreaterThanOrEqual(AA_TEXT);
        expect(contrast(base.mutedForeground, surface)).toBeGreaterThanOrEqual(AA_TEXT);
        expect(contrast(base.danger, surface)).toBeGreaterThanOrEqual(AA_TEXT);
      }
    });

    for (const accent of ACCENTS) {
      const p = ACCENT_PALETTES[accent][mode];
      it(`${accent} / ${mode}`, () => {
        // button label on accent fill
        expect(contrast(p.accentForeground, p.accent)).toBeGreaterThanOrEqual(AA_TEXT);
        // accent-coloured text on page and cards
        for (const surface of [base.background, base.card, p.accentSoft]) {
          expect(contrast(p.accentText, surface)).toBeGreaterThanOrEqual(AA_TEXT);
          expect(contrast(base.foreground, p.accentSoft)).toBeGreaterThanOrEqual(AA_TEXT);
        }
        // accent as a UI element (progress ring, chart line, focus ring)
        for (const surface of [base.background, base.card]) {
          expect(contrast(p.accent, surface)).toBeGreaterThanOrEqual(AA_UI);
        }
      });
    }
  }
});

describe("themeCss", () => {
  it("emits a rule for every accent in every explicit mode", () => {
    const css = themeCss();
    for (const a of ACCENTS) {
      expect(css).toContain(`html[data-mode="light"][data-accent="${a}"]`);
      expect(css).toContain(`html[data-mode="dark"][data-accent="${a}"]`);
      expect(css).toContain(`html[data-mode="system"][data-accent="${a}"]`);
    }
    expect(css).toContain("prefers-color-scheme: dark");
  });
});
