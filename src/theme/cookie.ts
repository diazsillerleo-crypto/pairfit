import { DEFAULT_ACCENT, DEFAULT_MODE, isAccent, isMode, type Accent, type Mode } from "./themes";

/** Cookie mirror of the theme so the server renders the right colours on the first paint. */
export const THEME_COOKIE = "pf_theme";

export function encodeTheme(accent: Accent, mode: Mode): string {
  return `${accent}.${mode}`;
}

export function decodeTheme(raw: string | undefined): { accent: Accent; mode: Mode } {
  const [a, m] = (raw ?? "").split(".");
  return { accent: isAccent(a) ? a : DEFAULT_ACCENT, mode: isMode(m) ? m : DEFAULT_MODE };
}
