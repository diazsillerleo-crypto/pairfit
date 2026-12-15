"use client";

import { useState } from "react";
import { Input, Label } from "@/components/ui/input";
import { OptionList } from "@/components/ui/choice";
import { SEXES, basicsSchema, type Basics } from "@/lib/onboarding-schemas";
import { t } from "@/i18n";
import { StepShell } from "../step-shell";
import { saveBasics } from "../actions";
import { useSave, type StepProps } from "../use-save";

type Draft = { displayName: string; sex: Basics["sex"] | null; birthDate: string; heightCm: string; weightKg: string };

export function BasicsStep({ initial, onBack, onDone }: StepProps<Draft>) {
  const [d, setD] = useState(initial);
  const { pending, error, save } = useSave();
  const parsed = basicsSchema.safeParse(d);
  return (
    <StepShell
      step={1}
      title={t("onboarding.basics.title")}
      intro={t("onboarding.basics.intro")}
      onBack={onBack}
      nextDisabled={!parsed.success}
      pending={pending}
      error={error}
      onNext={() => parsed.success && save(() => saveBasics(parsed.data), onDone)}
    >
      <div>
        <Label htmlFor="displayName">{t("auth.displayName")}</Label>
        <Input id="displayName" value={d.displayName} maxLength={40} onChange={(e) => setD({ ...d, displayName: e.target.value })} />
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">{t("onboarding.basics.sex")}</span>
        <OptionList options={SEXES} value={d.sex} onChange={(sex) => setD({ ...d, sex })} label={(s) => t(`onboarding.basics.sexes.${s}`)} />
        <span className="text-xs text-muted-foreground">{t("onboarding.basics.sexHint")}</span>
      </div>
      <div>
        <Label htmlFor="birthDate">{t("onboarding.basics.birthDate")}</Label>
        <Input id="birthDate" type="date" value={d.birthDate} onChange={(e) => setD({ ...d, birthDate: e.target.value })} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="height">{t("onboarding.basics.height")}</Label>
          <Input id="height" inputMode="decimal" value={d.heightCm} onChange={(e) => setD({ ...d, heightCm: e.target.value.replace(",", ".") })} />
        </div>
        <div>
          <Label htmlFor="weight">{t("onboarding.basics.weight")}</Label>
          <Input id="weight" inputMode="decimal" value={d.weightKg} onChange={(e) => setD({ ...d, weightKg: e.target.value.replace(",", ".") })} />
        </div>
      </div>
    </StepShell>
  );
}
