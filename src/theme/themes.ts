/**
 * Single source of truth for colour themes.
 * The CSS is generated from these values (see themeCss) and the contrast
 * test in themes.test.ts checks every accent × mode combination for WCAG AA.
 */

export const ACCENTS = ["red", "blue", "black", "pink", "purple", "green"] as const;
export type Accent = (typeof ACCENTS)[number];

export const MODES = ["light", "dark", "system"] as const;
export type Mode = (typeof MODES)[number];
export type ResolvedMode = Exclude<Mode, "system">;

export const DEFAULT_ACCENT: Accent = "blue";
export const DEFAULT_MODE: Mode = "system";

export interface BasePalette {
  background: string;
  card: string;
  foreground: string;
  mutedForeground: string;
  border: string;
  danger: string;
}

export interface AccentPalette {
  /** Fill for primary buttons, progress rings, chart series. */
  accent: string;
  /** Text/icons drawn on top of `accent`. */
  accentForeground: string;
  /** Accent used as text (links, highlighted numbers) on background/card. */
  accentText: string;
  /** Subtle tinted surface (selected chips, banners). */
  accentSoft: string;
}

export const BASE: Record<ResolvedMode, BasePalette> = {
  light: {
    background: "#f6f6f7",
    card: "#ffffff",
    foreground: "#111114",
    mutedForeground: "#55555f",
    border: "#e2e2e7",
    danger: "#b91c1c",
  },
  dark: {
    background: "#0b0b0d",
    card: "#18181b",
    foreground: "#f4f4f5",
    mutedForeground: "#a1a1aa",
    border: "#2c2c31",
    danger: "#f87171",
  },
};

export const ACCENT_PALETTES: Record<Accent, Record<ResolvedMode, AccentPalette>> = {
  red: {
    light: { accent: "#c81e1e", accentForeground: "#ffffff", accentText: "#b91c1c", accentSoft: "#fdecec" },
    dark: { accent: "#f87171", accentForeground: "#1c0606", accentText: "#fca5a5", accentSoft: "#3a1517" },
  },
  blue: {
    light: { accent: "#1d4ed8", accentForeground: "#ffffff", accentText: "#1d4ed8", accentSoft: "#e8efff" },
    dark: { accent: "#60a5fa", accentForeground: "#06142b", accentText: "#93c5fd", accentSoft: "#14243f" },
  },
  black: {
    light: { accent: "#18181b", accentForeground: "#ffffff", accentText: "#18181b", accentSoft: "#ececef" },
    dark: { accent: "#e4e4e7", accentForeground: "#09090b", accentText: "#f4f4f5", accentSoft: "#2a2a2f" },
  },
  pink: {
    light: { accent: "#be185d", accentForeground: "#ffffff", accentText: "#be185d", accentSoft: "#fdeaf2" },
    dark: { accent: "#f472b6", accentForeground: "#2a0616", accentText: "#f9a8d4", accentSoft: "#3b1429" },
  },
  purple: {
    light: { accent: "#7e22ce", accentForeground: "#ffffff", accentText: "#7e22ce", accentSoft: "#f3e8ff" },
    dark: { accent: "#c084fc", accentForeground: "#1b0631", accentText: "#d8b4fe", accentSoft: "#2c1842" },
  },
  green: {
    light: { accent: "#15803d", accentForeground: "#ffffff", accentText: "#166534", accentSoft: "#e7f6ec" },
    dark: { accent: "#4ade80", accentForeground: "#03190b", accentText: "#86efac", accentSoft: "#12301d" },
  },
};

export function isAccent(v: unknown): v is Accent {
  return typeof v === "string" && (ACCENTS as readonly string[]).includes(v);
}
export function isMode(v: unknown): v is Mode {
  return typeof v === "string" && (MODES as readonly string[]).includes(v);
}

const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

function vars(obj: object): string {
  return Object.entries(obj)
    .map(([k, v]) => `--${kebab(k)}:${v};`)
    .join("");
}

/**
 * CSS for all themes. `<html data-accent="…" data-mode="light|dark|system">`.
 * "system" follows prefers-color-scheme.
 */
export function themeCss(): string {
  const out: string[] = [];
  for (const mode of ["light", "dark"] as const) {
    const base = vars(BASE[mode]);
    const sel = `html[data-mode="${mode}"]`;
    out.push(`${sel}{color-scheme:${mode};${base}}`);
    for (const a of ACCENTS) {
      out.push(`html[data-mode="${mode}"][data-accent="${a}"]{${vars(ACCENT_PALETTES[a][mode])}}`);
    }
  }
  // system mode: light by default, dark via media query
  out.push(`html[data-mode="system"]{color-scheme:light dark;${vars(BASE.light)}}`);
  for (const a of ACCENTS) {
    out.push(`html[data-mode="system"][data-accent="${a}"]{${vars(ACCENT_PALETTES[a].light)}}`);
  }
  const dark: string[] = [`html[data-mode="system"]{${vars(BASE.dark)}}`];
  for (const a of ACCENTS) {
    dark.push(`html[data-mode="system"][data-accent="${a}"]{${vars(ACCENT_PALETTES[a].dark)}}`);
  }
  out.push(`@media (prefers-color-scheme: dark){${dark.join("")}}`);
  return out.join("\n");
}

/* ---------- WCAG contrast helpers (also used by tests) ---------- */

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((x) => x + x).join("") : h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
