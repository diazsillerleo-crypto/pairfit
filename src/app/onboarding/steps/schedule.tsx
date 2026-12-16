"use client";

import { useState } from "react";
import { MultiChips, Stepper, Field, Chip } from "@/components/ui/choice";
import { SESSION_LENGTHS, type Schedule } from "@/lib/onboarding-schemas";
import { t, type MessageKey } from "@/i18n";
import { StepShell } from "../step-shell";
import { saveSchedule } from "../actions";
import { useSave, type StepProps } from "../use-save";

// Monday first, as people in Mexico read a week.
const WEEK = [1, 2, 3, 4, 5, 6, 0];

export function ScheduleStep({ initial, onBack, onDone }: StepProps<Schedule>) {
  const [d, setD] = useState(initial);
  const { pending, error, save } = useSave();
  return (
    <StepShell
      step={3}
      title={t("onboarding.schedule.title")}
      onBack={onBack}
      nextDisabled={d.trainingWeekdays.length === 0}
      pending={pending}
      error={error}
      onNext={() => save(() => saveSchedule(d), onDone)}
    >
      <Field label={t("onboarding.schedule.days")}>
        <MultiChips
          options={WEEK}
          value={d.trainingWeekdays}
          onChange={(trainingWeekdays) => setD({ ...d, trainingWeekdays, maxSessions: Math.min(Math.max(d.maxSessions, 1), Math.max(trainingWeekdays.length, 1)) })}
          label={(n) => t(`weekdays.short.${n}` as MessageKey)}
        />
      </Field>
      <Field label={t("onboarding.schedule.maxSessions")}>
        <Stepper label={t("onboarding.schedule.maxSessions")} value={d.maxSessions} min={1} max={Math.max(1, d.trainingWeekdays.length)} onChange={(maxSessions) => setD({ ...d, maxSessions })} />
      </Field>
      <Field label={t("onboarding.schedule.sessionLength")}>
        <div className="flex flex-wrap gap-2">
          {SESSION_LENGTHS.map((m) => (
            <Chip key={m} selected={d.sessionMinutes === m} onClick={() => setD({ ...d, sessionMinutes: m })}>
              {t("onboarding.schedule.minutes", { n: m })}
            </Chip>
          ))}
        </div>
      </Field>
    </StepShell>
  );
}
