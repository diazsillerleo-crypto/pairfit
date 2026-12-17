"use client";

import { useEffect, useRef, useState } from "react";
import { Timer } from "lucide-react";
import { t } from "@/i18n";

let ctx: AudioContext | null = null;
/** iOS only plays sound from an AudioContext unlocked by a tap: call this from one. */
export function unlockAudio() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    ctx = null;
  }
}
function beep() {
  if (!ctx) return;
  const start = ctx.currentTime;
  for (let i = 0; i < 3; i++) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, start + i * 0.3);
    gain.gain.exponentialRampToValueAtTime(0.4, start + i * 0.3 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + i * 0.3 + 0.2);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start + i * 0.3);
    osc.stop(start + i * 0.3 + 0.22);
  }
  navigator.vibrate?.([200, 100, 200]);
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Counts down to a wall-clock time, so it stays right after the app was in the background. */
export function RestTimer({
  endsAt,
  totalS,
  onAdd,
  onSkip,
}: {
  endsAt: number;
  totalS: number;
  onAdd: () => void;
  onSkip: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const beeped = useRef<number | null>(null);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
  useEffect(() => {
    if (left === 0 && beeped.current !== endsAt) {
      beeped.current = endsAt;
      // Only beep if we were watching when it ended (not when reopening hours later).
      if (now - endsAt < 5000) beep();
    }
  }, [left, endsAt, now]);

  const pct = totalS > 0 ? Math.min(100, ((totalS - left) / totalS) * 100) : 100;
  return (
    <div className="rounded-3xl bg-accent-soft p-4" role="timer" aria-live="off">
      <div className="flex items-center gap-3">
        <Timer aria-hidden className="h-6 w-6 text-accent-text" />
        <div className="flex-1">
          <p className="text-sm text-muted-foreground">{left > 0 ? t("log.rest") : t("log.restDone")}</p>
          <p className="num text-3xl font-bold" data-testid="rest-left">
            {fmt(left)}
          </p>
        </div>
        <button type="button" onClick={onAdd} className="h-11 rounded-xl bg-card px-3 text-sm font-semibold">
          {t("log.addTime")}
        </button>
        <button type="button" onClick={onSkip} className="h-11 rounded-xl bg-card px-3 text-sm font-semibold">
          {t("log.skip")}
        </button>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-border" aria-hidden>
        <div className="h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
