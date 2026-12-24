import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ClipboardPaste, Pencil, Sparkles } from "lucide-react";
import { Card, CardText, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { NutritionCard } from "@/components/coach/nutrition-card";
import { SplitCard } from "@/components/coach/split-card";
import { RoutineAuditCard } from "@/components/coach/routine-audit-card";
import { loadUserData } from "@/lib/profile";
import { loadActivePlan, lookupFor } from "@/lib/plan";
import { loadDraft } from "@/lib/coach-store";
import { blockWeek, localDate } from "@/engine/calendar";
import { phaseForWeek } from "@/engine/phases";
import { splitFor, targetsFor } from "@/lib/coach";
import { t } from "@/i18n";

export const metadata: Metadata = { title: t("nav.plan") };

export default async function PlanPage() {
  const data = await loadUserData();
  if (!data) redirect("/login");
  const split = splitFor(data.profile);
  const targets = targetsFor(data.profile, data.weightKg);
  const [plan, draft] = await Promise.all([loadActivePlan(), loadDraft()]);
  const hasDraft = Boolean(draft);
  const lookup = lookupFor(data);
  const week = plan ? blockWeek(plan.blockStart, localDate(new Date(), data.profile.timezone), data.pauses) : 1;
  const phase = phaseForWeek(week);
  return (
    <>
      <PageHeader title={t("plan.title")} />
      <Card className="animate-fade-up">
        <CardText>
          {plan
            ? plan.source === "ai"
              ? t("plan.aiNote")
              : plan.basis === "routine" && data.routine?.mode === "keep_as_is"
                ? t("plan.pastedNote")
                : t("plan.starterNote", { basis: plan.basis === "routine" ? t("plan.basisRoutine") : t("plan.basisTemplate") })
            : t("plan.previewNote")}
        </CardText>
        {split && (
          <Button asChild variant={hasDraft ? "primary" : "secondary"} block className="mt-4">
            <Link href="/plan/coach">
              <Sparkles aria-hidden className="h-5 w-5" />
              {hasDraft ? t("plan.reviewDraft") : plan?.source === "ai" ? t("plan.coachRebuild") : t("plan.coachCta")}
            </Link>
          </Button>
        )}
        <Button asChild variant="ghost" block className="mt-2">
          <Link href="/plan/import" data-testid="plan-import-link">
            <ClipboardPaste aria-hidden className="h-5 w-5" />
            {t("routineImport.cta")}
          </Link>
        </Button>
      </Card>
      {plan ? (
        <>
          <p className="text-sm font-medium text-muted-foreground">{t("today.week", { week })}</p>
          {plan.sessions.map((s) => (
            <Card key={s.id} className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between">
                <CardTitle>{s.name}</CardTitle>
                <span className="text-sm text-muted-foreground">{t(`weekdays.short.${s.weekday}` as never)}</span>
              </div>
              <ul className="flex flex-col gap-1 text-sm">
                {s.exercises.map((e) => (
                  <li key={e.id} className="flex justify-between gap-2">
                    <span>{lookup(e.exerciseId)?.name ?? e.exerciseId}</span>
                    <span className="num text-muted-foreground">
                      {t("plan.setsReps", { sets: e.setsByPhase[phase], repMin: e.repMin, repMax: e.repMax })}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </>
      ) : (
        split && <SplitCard split={split} />
      )}
      {data.routine && data.profile.experience && (
        <RoutineAuditCard
          routine={data.routine}
          custom={data.customExercises}
          experience={data.profile.experience}
          priorityMuscles={data.profile.priorityMuscles}
          sessionMinutes={data.profile.sessionMinutes ?? 60}
        />
      )}
      {targets && <NutritionCard n={targets} />}
      <Button asChild variant="outline" block>
        <Link href="/onboarding?step=1&return=/plan">
          <Pencil aria-hidden className="h-5 w-5" />
          {t("plan.editProfile")}
        </Link>
      </Button>
    </>
  );
}
