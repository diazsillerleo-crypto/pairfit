"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pause as PauseIcon, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CardText } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { t, type MessageKey } from "@/i18n";
import { endPause, startPause } from "@/app/(app)/settings/pause-actions";

const errorText = (code: string) => {
  const s = t(`pause.errors.${code}` as MessageKey);
  return s.startsWith("pause.") ? t("pause.errors.error") : s;
};

const longDate = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

/** Take a break / resume. `pausedSince` is set while a pause is on. */
export function PauseControl({ pausedSince, today, earliest, compact = false }: { pausedSince: string | null; today: string; earliest: string; compact?: boolean }) {
  const router = useRouter();
  const [from, setFrom] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (f: () => Promise<{ ok: true } | { ok: false; error: string }>) =>
    start(async () => {
      setError(null);
      const r = await f();
      if (!r.ok) return setError(errorText(r.error));
      router.refresh();
    });

  if (pausedSince) {
    return (
      <div className="flex flex-col gap-3" data-testid="pause-on">
        <CardText>{t("pause.on", { date: longDate(pausedSince) })}</CardText>
        {!compact && <CardText className="text-sm text-muted-foreground">{t("pause.onHint")}</CardText>}
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        <Button block onClick={() => run(endPause)} disabled={pending} data-testid="pause-resume">
          <Play aria-hidden className="h-5 w-5" />
          {pending ? t("pause.saving") : t("pause.resume")}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3" data-testid="pause-off">
      <CardText className="text-sm text-muted-foreground">{t("pause.hint")}</CardText>
      <div>
        <Label htmlFor="pause-from">{t("pause.fromLabel")}</Label>
        <Input id="pause-from" type="date" value={from} min={earliest} max={today} onChange={(e) => setFrom(e.target.value)} data-testid="pause-from" />
      </div>
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      <Button variant="secondary" block onClick={() => run(() => startPause({ from }))} disabled={pending || !from} data-testid="pause-start">
        <PauseIcon aria-hidden className="h-5 w-5" />
        {pending ? t("pause.saving") : t("pause.start")}
      </Button>
    </div>
  );
}
