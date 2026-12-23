"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Lock, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardText, CardTitle } from "@/components/ui/card";
import { Toggle } from "@/components/ui/choice";
import { t, type MessageKey } from "@/i18n";
import { acceptPlan, answerGym, discardPlan, generateDraft } from "@/app/(app)/plan/coach/actions";

const errorText = (code: string, max: number) => {
  const key = `coach.errors.${code}` as MessageKey;
  const s = t(key, { max });
  return s === key ? t("coach.errors.error") : s;
};

export function CoachBuilder({
  hasRoutine,
  exercises,
  initial,
  left,
  max,
}: {
  hasRoutine: boolean;
  exercises: { id: string; name: string }[];
  initial: { keepDays: boolean; locked: string[] };
  left: number;
  max: number;
}) {
  const router = useRouter();
  const [keepDays, setKeepDays] = useState(initial.keepDays);
  const [locked, setLocked] = useState<string[]>(initial.locked);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-4" data-testid="coach-builder">
      <Card className="animate-fade-up">
        <CardText>{t("coach.intro", { routine: hasRoutine ? t("coach.introRoutine") : "" })}</CardText>
      </Card>
      {hasRoutine && (
        <Card className="flex flex-col">
          <Toggle label={t("coach.keepDays")} checked={keepDays} onChange={setKeepDays} />
          <p className="mb-3 text-xs text-muted-foreground">{t("coach.keepDaysHint")}</p>
          <CardTitle className="mt-2 mb-1">{t("coach.lockTitle")}</CardTitle>
          <p className="mb-2 text-sm text-muted-foreground">{t("coach.lockHint")}</p>
          <ul className="flex flex-wrap gap-2">
            {exercises.map((e) => {
              const on = locked.includes(e.id);
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-label={t("coach.alwaysKeep", { name: e.name })}
                    onClick={() => setLocked(on ? locked.filter((x) => x !== e.id) : [...locked, e.id])}
                    className={
                      "flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm " +
                      (on ? "border-accent bg-accent-soft font-semibold text-accent-text" : "border-border")
                    }
                  >
                    {on && <Lock aria-hidden className="h-4 w-4" />}
                    {e.name}
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button
        block
        disabled={pending || left === 0}
        onClick={() => {
          setError(null);
          start(async () => {
            const r = await generateDraft({ keepDays, locked });
            if (!r.ok) return setError(errorText(r.error, max));
            router.refresh();
          });
        }}
      >
        <Sparkles aria-hidden className="h-5 w-5" />
        {t("coach.generate")}
      </Button>
      <p role="status" className="text-center text-xs text-muted-foreground">
        {pending ? t("coach.generating") : left === 0 ? errorText("limit", max) : t("coach.left", { n: left, max })}
      </p>
    </div>
  );
}

export interface ReviewExercise {
  exerciseId: string;
  name: string;
  sets: number[];
  reps: string;
  kind: "kept" | "changed" | "added" | "locked";
  before: { sets: number; repMin: number; repMax: number } | null;
  reason: string;
  ask: boolean;
  confirmed: boolean;
}
export interface ReviewSession {
  name: string;
  weekday: number;
  exercises: ReviewExercise[];
  removed: string[];
}

const BADGE: Record<ReviewExercise["kind"], string> = {
  kept: "bg-background text-muted-foreground",
  changed: "bg-accent-soft text-accent-text",
  added: "bg-accent text-white",
  locked: "bg-foreground text-background",
};

export function CoachReview({ summary, sessions }: { summary: string; sessions: ReviewSession[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const unanswered = sessions.some((s) => s.exercises.some((e) => e.ask));
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) => {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) return setError(errorText(r.error ?? "error", 5));
      if (after) after();
      else router.refresh();
    });
  };
  return (
    <div className="flex flex-col gap-4" data-testid="coach-review">
      {summary && (
        <Card className="animate-fade-up">
          <CardText>{summary}</CardText>
        </Card>
      )}
      <p className="text-xs text-muted-foreground">{t("coach.weeks")}</p>
      {sessions.map((s) => (
        <Card key={s.name} className="flex flex-col gap-3" data-testid="review-session">
          <div className="flex items-baseline justify-between">
            <CardTitle>{s.name}</CardTitle>
            <span className="text-sm text-muted-foreground">{t(`weekdays.short.${s.weekday}` as MessageKey)}</span>
          </div>
          <ul className="flex flex-col gap-3">
            {s.exercises.map((e) => (
              <li key={e.exerciseId} className="flex flex-col gap-1" data-kind={e.kind} data-exercise={e.exerciseId}>
                <div className="flex items-start justify-between gap-2">
                  <span className="font-medium">{e.name}</span>
                  <span className={"shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold " + BADGE[e.kind]}>{t(`coach.${e.kind}` as MessageKey)}</span>
                </div>
                <span className="num text-sm text-muted-foreground">
                  {t("coach.setsLine", { sets: e.sets.join(" · "), reps: e.reps })}
                </span>
                {e.before && (
                  <span className="text-xs text-muted-foreground">{t("coach.was", e.before)}</span>
                )}
                {e.reason && <span className="text-sm">{e.reason}</span>}
                {e.confirmed && (
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Check aria-hidden className="h-3.5 w-3.5" />
                    {t("coach.gymYes")}
                  </span>
                )}
                {e.ask && (
                  <div className="mt-1 flex flex-col gap-2 rounded-2xl bg-accent-soft p-3" data-testid="gym-question">
                    <span className="text-sm font-medium">{t("coach.gymQuestion", { name: e.name })}</span>
                    <div className="grid grid-cols-2 gap-2">
                      <Button size="sm" disabled={pending} onClick={() => run(() => answerGym({ exerciseId: e.exerciseId, has: true }))}>
                        {t("coach.yes")}
                      </Button>
                      <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => answerGym({ exerciseId: e.exerciseId, has: false }))}>
                        {t("coach.no")}
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {s.removed.map((r) => (
            <p key={r} className="text-sm text-muted-foreground line-through" data-testid="removed">
              {t("coach.removed", { name: r })}
            </p>
          ))}
        </Card>
      ))}
      <p className="text-xs text-muted-foreground">{t("coach.notMedical")}</p>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button block disabled={pending || unanswered} onClick={() => run(acceptPlan, () => router.push("/plan"))}>
        {t("coach.accept")}
      </Button>
      <p className="text-center text-xs text-muted-foreground">{unanswered ? t("coach.errors.unanswered") : t("coach.acceptHint")}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" disabled={pending} onClick={() => run(discardPlan)}>
          {t("coach.discard")}
        </Button>
        <Button variant="secondary" disabled={pending} onClick={() => run(discardPlan)}>
          {t("coach.rebuild")}
        </Button>
      </div>
    </div>
  );
}
