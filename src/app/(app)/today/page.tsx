import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Flame } from "lucide-react";
import { Card, CardText, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { OfflineSync } from "@/components/offline/offline-sync";
import { StartButton } from "@/components/today/start-button";
import { blockWeek, localDate, weekdayOf } from "@/engine/calendar";
import { estimateMinutes } from "@/engine/duration";
import { phaseForWeek } from "@/engine/phases";
import { computeStreak } from "@/engine/streak";
import type { Exercise } from "@/engine/types";
import { buildPack } from "@/lib/pack";
import { buildAndSaveStarterPlan, loadActivePlan, lookupFor, type PlanSessionRow } from "@/lib/plan";
import { loadUserData } from "@/lib/profile";
import { PauseControl } from "@/components/pause-control";
import { openPause } from "@/engine/pauses";
import { t } from "@/i18n";

export const metadata: Metadata = { title: t("nav.today") };

export default async function TodayPage() {
  const data = await loadUserData();
  if (!data) redirect("/login");
  let plan = await loadActivePlan();
  if (!plan && data.profile.onboardedAt) {
    await buildAndSaveStarterPlan(data, { rebuild: false });
    plan = await loadActivePlan();
  }
  if (!plan) {
    return (
      <>
        <PageHeader title={t("nav.today")} />
        <Card>
          <CardText>{t("today.noPlan")}</CardText>
          <Button asChild className="mt-4" block>
            <Link href="/onboarding">{t("today.finishSetup")}</Link>
          </Button>
        </Card>
      </>
    );
  }

  const pack = await buildPack(data, plan);
  const lookup = lookupFor(data);
  const today = localDate(new Date(), data.profile.timezone);
  const wd = weekdayOf(today);
  const week = blockWeek(plan.blockStart, today, data.pauses);
  const phase = phaseForWeek(week);
  const todays = plan.sessions.find((s) => s.weekday === wd) ?? null;
  const ahead = (s: PlanSessionRow) => (s.weekday - wd + 7) % 7 || 7;
  const next = [...plan.sessions].sort((a, b) => ahead(a) - ahead(b))[0];
  const others = plan.sessions.filter((s) => s.id !== todays?.id);
  const streak = computeStreak(
    plan.sessions.map((s) => s.weekday),
    pack.workoutDates,
    today,
    data.pauses,
  );
  const paused = openPause(data.pauses);
  const minutes = (s: PlanSessionRow) =>
    estimateMinutes(
      s.exercises.flatMap((e) => {
        const ex = lookup(e.exerciseId);
        return ex ? [{ exercise: ex as Exercise, sets: e.setsByPhase[phase] }] : [];
      }),
    );

  return (
    <>
      <PageHeader title={t("nav.today")} subtitle={t("today.week", { week })} />
      <OfflineSync pack={pack} />
      {paused && (
        <Card className="animate-fade-up border-accent" data-testid="today-paused">
          <PauseControl pausedSince={paused.from} today={today} earliest={today} compact />
        </Card>
      )}

      {todays ? (
        <Card className="animate-fade-up flex flex-col gap-3">
          <p className="text-sm font-medium text-accent-text">{t("today.todaySession")}</p>
          <CardTitle className="text-2xl">{todays.name}</CardTitle>
          <CardText>
            {t("today.exercises", { n: todays.exercises.length })} · {t("today.estimate", { min: minutes(todays) })}
          </CardText>
          <ul className="flex flex-col gap-1 text-sm">
            {todays.exercises.map((e) => (
              <li key={e.id} className="flex justify-between gap-2">
                <span>{lookup(e.exerciseId)?.name ?? e.exerciseId}</span>
                <span className="num text-muted-foreground">
                  {e.setsByPhase[phase]} × {e.repMin}–{e.repMax}
                </span>
              </li>
            ))}
          </ul>
          <StartButton sessionId={todays.id} />
        </Card>
      ) : (
        <Card className="animate-fade-up flex flex-col gap-2">
          <CardTitle>{t("today.restDay")}</CardTitle>
          <CardText>{t("today.restDayText")}</CardText>
          {next && (
            <CardText className="text-foreground">
              {t("today.nextSession", { name: next.name, day: t(`weekdays.short.${next.weekday}` as never) })}
            </CardText>
          )}
          <StartButton sessionId={next.id} variant="outline" />
        </Card>
      )}

      <Card className="flex items-center gap-4">
        <Flame aria-hidden className="h-8 w-8 shrink-0 text-accent-text" />
        <div>
          <CardTitle className="text-base">{t("today.streak")}</CardTitle>
          <CardText>
            {streak.current > 0 ? (streak.current === 1 ? t("today.streakValueOne") : t("today.streakValue", { n: streak.current })) : t("today.streakNone")}
            {streak.best > streak.current ? ` · ${t("today.best", { n: streak.best })}` : ""}
          </CardText>
        </div>
      </Card>

      {others.length > 0 && (
        <details className="rounded-3xl border border-border bg-card p-5">
          <summary className="cursor-pointer font-semibold">{t("today.trainAnyway")}</summary>
          <ul className="mt-3 flex flex-col gap-3">
            {others.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3">
                <span>
                  {s.name} <span className="text-sm text-muted-foreground">· {t(`weekdays.short.${s.weekday}` as never)}</span>
                </span>
                <a href={`/log?session=${s.id}`} className="rounded-xl bg-accent-soft px-4 py-2 text-sm font-semibold">
                  {t("today.start")}
                </a>
              </li>
            ))}
          </ul>
        </details>
      )}

      <p className="text-center text-xs text-muted-foreground">{t("app.notMedicalAdvice")}</p>
    </>
  );
}
