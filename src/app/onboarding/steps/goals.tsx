"use client";

import { useState } from "react";
import { OptionList, MultiChips, Field } from "@/components/ui/choice";
import { GOALS, type Goal } from "@/config/nutrition";
import { FOCUS, type Goals } from "@/lib/onboarding-schemas";
import { PLANNED_MUSCLES, type Muscle } from "@/engine/types";
import { t } from "@/i18n";
import { StepShell } from "../step-shell";
import { saveGoals } from "../actions";
import { useSave, type StepProps } from "../use-save";

type Draft = { goal: Goal | null; focus: Goals["focus"]; priorityMuscles: Muscle[] };

export function GoalsStep({ initial, onBack, onDone, allowed }: StepProps<Draft> & { allowed: Goal[] }) {
  const [d, setD] = useState<Draft>({ ...initial, goal: initial.goal && allowed.includes(initial.goal) ? initial.goal : null });
  const { pending, error, save } = useSave();
  const lowBmi = !allowed.includes("fat_loss");
  return (
    <StepShell
      step={4}
      title={t("onboarding.goals.title")}
      onBack={onBack}
      nextDisabled={!d.goal}
      pending={pending}
      error={error}
      onNext={() => save(() => saveGoals(d), onDone)}
    >
      <Field label={t("onboarding.goals.goal")} hint={lowBmi ? t("onboarding.goals.lowBmiNote") : undefined}>
        <OptionList
          options={GOALS}
          value={d.goal}
          onChange={(goal) => setD({ ...d, goal })}
          label={(g) => t(`onboarding.goals.goalOptions.${g}`)}
          disabled={(g) => !allowed.includes(g)}
        />
      </Field>
      <Field label={t("onboarding.goals.focus")}>
        <MultiChips options={FOCUS} value={d.focus} onChange={(focus) => setD({ ...d, focus })} label={(f) => t(`onboarding.goals.focusOptions.${f}`)} />
      </Field>
      <Field label={t("onboarding.goals.priority")} hint={t("onboarding.goals.priorityHint")}>
        <MultiChips options={PLANNED_MUSCLES} value={d.priorityMuscles} max={3} onChange={(priorityMuscles) => setD({ ...d, priorityMuscles })} label={(m) => t(`muscles.${m}`)} />
      </Field>
    </StepShell>
  );
}
