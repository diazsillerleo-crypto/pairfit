import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Pencil } from "lucide-react";
import { Card, CardText } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { NutritionCard } from "@/components/coach/nutrition-card";
import { SplitCard } from "@/components/coach/split-card";
import { RoutineAuditCard } from "@/components/coach/routine-audit-card";
import { loadUserData } from "@/lib/profile";
import { splitFor, targetsFor } from "@/lib/coach";
import { t } from "@/i18n";

export const metadata: Metadata = { title: t("nav.plan") };

export default async function PlanPage() {
  const data = await loadUserData();
  if (!data) redirect("/login");
  const split = splitFor(data.profile);
  const targets = targetsFor(data.profile, data.weightKg);
  return (
    <>
      <PageHeader title={t("plan.title")} />
      <Card className="animate-fade-up">
        <CardText>{t("plan.previewNote")}</CardText>
      </Card>
      {split && <SplitCard split={split} />}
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
