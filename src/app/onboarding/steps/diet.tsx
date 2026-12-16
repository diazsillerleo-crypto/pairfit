"use client";

import { useState } from "react";
import { Field, MultiChips, OptionList, Toggle } from "@/components/ui/choice";
import { DIET_PATTERNS, DIET_RESTRICTIONS, type Diet } from "@/lib/onboarding-schemas";
import { t } from "@/i18n";
import { StepShell } from "../step-shell";
import { saveDiet } from "../actions";
import { useSave, type StepProps } from "../use-save";
import { NumberInput } from "./setup";

type Draft = Omit<Diet, "dietPattern"> & { dietPattern: Diet["dietPattern"] | null };

export function DietStep({ initial, onBack, onDone, lowBmi }: StepProps<Draft> & { lowBmi: boolean }) {
  const [d, setD] = useState(initial);
  const { pending, error, save } = useSave();
  const showKcal = lowBmi || d.worksWithClinician;
  return (
    <StepShell
      step={7}
      title={t("onboarding.diet.title")}
      onBack={onBack}
      nextDisabled={!d.dietPattern}
      pending={pending}
      error={error}
      onNext={() => d.dietPattern && save(() => saveDiet({ ...d, dietPattern: d.dietPattern, dietitianKcal: showKcal ? d.dietitianKcal : null }), onDone)}
    >
      <Field label={t("onboarding.diet.pattern")}>
        <OptionList options={DIET_PATTERNS} value={d.dietPattern} onChange={(dietPattern) => setD({ ...d, dietPattern })} label={(p) => t(`onboarding.diet.patterns.${p}`)} />
      </Field>
      <Field label={t("onboarding.diet.restrictions")}>
        <MultiChips options={DIET_RESTRICTIONS} value={d.dietRestrictions} onChange={(dietRestrictions) => setD({ ...d, dietRestrictions })} label={(r) => t(`onboarding.diet.restrictionOptions.${r}`)} />
      </Field>
      <Field label={t("onboarding.diet.notes")}>
        <textarea
          value={d.dietNotes}
          maxLength={500}
          rows={2}
          onChange={(e) => setD({ ...d, dietNotes: e.target.value })}
          className="w-full rounded-2xl border border-border bg-card px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-accent"
        />
      </Field>
      <Toggle label={t("onboarding.diet.clinician")} checked={d.worksWithClinician} onChange={(worksWithClinician) => setD({ ...d, worksWithClinician })} />
      {showKcal && (
        <Field label={`${t("onboarding.diet.dietitianKcal")} (${t("common.optional")})`}>
          <NumberInput value={d.dietitianKcal} onChange={(v) => setD({ ...d, dietitianKcal: v === null ? null : Math.round(v) })} suffix="kcal" />
        </Field>
      )}
    </StepShell>
  );
}
