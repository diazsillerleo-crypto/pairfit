"use client";

import { useState } from "react";
import { OptionList, Field } from "@/components/ui/choice";
import { ACTIVITY_LEVELS, type ActivityLevel } from "@/config/nutrition";
import { EXPERIENCE, type Experience } from "@/engine/types";
import { t } from "@/i18n";
import { StepShell } from "../step-shell";
import { saveTraining } from "../actions";
import { useSave, type StepProps } from "../use-save";

type Draft = { experience: Experience | null; activityLevel: ActivityLevel | null; injuries: string };

export function TrainingStep({ initial, onBack, onDone }: StepProps<Draft>) {
  const [d, setD] = useState(initial);
  const { pending, error, save } = useSave();
  const ready = d.experience && d.activityLevel;
  return (
    <StepShell
      step={2}
      title={t("onboarding.training.title")}
      onBack={onBack}
      nextDisabled={!ready}
      pending={pending}
      error={error}
      onNext={() => save(() => saveTraining(d), onDone)}
    >
      <Field label={t("onboarding.training.experience")}>
        <OptionList options={EXPERIENCE} value={d.experience} onChange={(experience) => setD({ ...d, experience })} label={(e) => t(`onboarding.training.experiences.${e}`)} />
      </Field>
      <Field label={t("onboarding.training.activity")}>
        <OptionList options={ACTIVITY_LEVELS} value={d.activityLevel} onChange={(activityLevel) => setD({ ...d, activityLevel })} label={(a) => t(`onboarding.training.activities.${a}`)} />
      </Field>
      <Field label={t("onboarding.training.injuries")} hint={t("onboarding.training.injuriesHint")}>
        <textarea
          value={d.injuries}
          maxLength={1000}
          rows={3}
          onChange={(e) => setD({ ...d, injuries: e.target.value })}
          className="w-full rounded-2xl border border-border bg-card px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-accent"
        />
      </Field>
    </StepShell>
  );
}
