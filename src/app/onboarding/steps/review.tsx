"use client";

import { useRouter } from "next/navigation";
import { NutritionCard } from "@/components/coach/nutrition-card";
import { RoutineWeekCard, SplitCard } from "@/components/coach/split-card";
import type { NutritionTargets } from "@/engine/nutrition";
import type { SplitChoice } from "@/engine/split";
import { t } from "@/i18n";
import { StepShell } from "../step-shell";
import { finishOnboarding } from "../actions";
import { useSave } from "../use-save";

export function ReviewStep({
  onBack,
  split,
  routineDays,
  targets,
  returnTo,
}: {
  onBack: () => void;
  split: SplitChoice | null;
  routineDays: { name: string; weekday: number }[];
  targets: NutritionTargets | null;
  returnTo: string;
}) {
  const router = useRouter();
  const { pending, error, save } = useSave();
  return (
    <StepShell
      step={8}
      title={t("onboarding.review.title")}
      intro={t("onboarding.review.intro")}
      onBack={onBack}
      nextLabel={t("onboarding.review.finish")}
      pending={pending}
      error={error}
      onNext={() => save(finishOnboarding, () => router.replace(returnTo))}
    >
      {routineDays.length ? <RoutineWeekCard days={routineDays} /> : split && <SplitCard split={split} />}
      {targets && <NutritionCard n={targets} />}
    </StepShell>
  );
}
