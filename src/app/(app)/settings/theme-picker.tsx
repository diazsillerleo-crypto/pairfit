"use client";

import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { ACCENTS, ACCENT_PALETTES, MODES, type Accent, type Mode } from "@/theme/themes";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import { saveTheme } from "./actions";

function applyThemeToDocument(accent: Accent, mode: Mode) {
  const root = document.documentElement;
  root.dataset.accent = accent;
  root.dataset.mode = mode;
}

export function ThemePicker({ initialAccent, initialMode }: { initialAccent: Accent; initialMode: Mode }) {
  const [accent, setAccent] = useState(initialAccent);
  const [mode, setMode] = useState(initialMode);
  const [, startTransition] = useTransition();

  function apply(nextAccent: Accent, nextMode: Mode) {
    setAccent(nextAccent);
    setMode(nextMode);
    // Instant preview, then persist.
    applyThemeToDocument(nextAccent, nextMode);
    startTransition(() => {
      void saveTheme({ accent: nextAccent, mode: nextMode });
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <fieldset>
        <legend className="mb-2 text-sm font-medium">{t("settings.accent")}</legend>
        <div className="grid grid-cols-6 gap-2">
          {ACCENTS.map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => apply(a, mode)}
              aria-pressed={accent === a}
              aria-label={t(`settings.accents.${a}`)}
              className="flex flex-col items-center gap-1"
            >
              <span
                className={cn(
                  "flex h-11 w-11 items-center justify-center rounded-full border-2 border-muted-foreground/50 ring-offset-2 ring-offset-card transition-transform active:scale-95",
                  accent === a && "ring-2 ring-foreground",
                )}
                style={{ background: ACCENT_PALETTES[a].light.accent }}
              >
                {accent === a && <Check aria-hidden className="h-5 w-5 text-white" />}
              </span>
              <span className="text-[11px] text-muted-foreground">{t(`settings.accents.${a}`)}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">{t("settings.mode")}</legend>
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-background p-1">
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => apply(accent, m)}
              aria-pressed={mode === m}
              className={cn(
                "h-10 rounded-xl text-sm font-medium transition-colors",
                mode === m ? "bg-accent text-accent-foreground" : "text-muted-foreground",
              )}
            >
              {t(`settings.modes.${m}`)}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
