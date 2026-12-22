"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { allowedGoals, isLowBmi } from "@/engine/nutrition";
import type { UserData } from "@/lib/profile";
import { splitFor, targetsFor } from "@/lib/coach";
import { routineSchedule } from "@/engine/starter";
import { BasicsStep } from "./steps/basics";
import { TrainingStep } from "./steps/training";
import { ScheduleStep } from "./steps/schedule";
import { GoalsStep } from "./steps/goals";
import { SetupStep } from "./steps/setup";
import { RoutineStep } from "./steps/routine";
import { DietStep } from "./steps/diet";
import { ReviewStep } from "./steps/review";
import { TOTAL_STEPS } from "./steps-count";

export function OnboardingFlow({ data, initialStep, returnTo }: { data: UserData; initialStep: number; returnTo: string }) {
  const router = useRouter();
  const step = initialStep;
  const p = data.profile;

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step]);

  // Each step saves on the server; navigating re-renders the page with fresh data for the next step.
  const go = (n: number) => {
    router.push(`/onboarding?step=${n}${returnTo !== "/today" ? `&return=${encodeURIComponent(returnTo)}` : ""}`);
  };
  const next = () => go(Math.min(TOTAL_STEPS, step + 1));
  const back = step > 1 ? () => go(step - 1) : undefined;

  const goalsAllowed = p.heightCm && data.weightKg ? allowedGoals(data.weightKg, p.heightCm) : allowedGoals(70, 170);
  const lowBmi = Boolean(p.heightCm && data.weightKg && isLowBmi(data.weightKg, p.heightCm));
  const owned = data.setup?.equipment.map((e) => e.equipmentId) ?? [];

  switch (step) {
    case 1:
      return (
        <BasicsStep
          key={1}
          onBack={back}
          onDone={next}
          initial={{
            displayName: p.displayName,
            sex: p.sex,
            birthDate: p.birthDate ?? "",
            heightCm: p.heightCm ? String(p.heightCm) : "",
            weightKg: data.weightKg ? String(data.weightKg) : "",
          }}
        />
      );
    case 2:
      return <TrainingStep key={2} onBack={back} onDone={next} initial={{ experience: p.experience, activityLevel: p.activityLevel, injuries: p.injuries }} />;
    case 3:
      return (
        <ScheduleStep
          key={3}
          onBack={back}
          onDone={next}
          initial={{ trainingWeekdays: p.trainingWeekdays, maxSessions: p.maxSessions ?? Math.max(1, Math.min(4, p.trainingWeekdays.length || 3)), sessionMinutes: p.sessionMinutes ?? 60 }}
        />
      );
    case 4:
      return (
        <GoalsStep
          key={4}
          onBack={back}
          onDone={next}
          allowed={goalsAllowed}
          initial={{ goal: p.goal, focus: p.focus as never, priorityMuscles: p.priorityMuscles }}
        />
      );
    case 5:
      return (
        <SetupStep
          key={5}
          onBack={back}
          onDone={next}
          initial={{
            kind: data.setup?.kind ?? null,
            equipment: data.setup?.equipment ?? [],
            speediance: (data.setup?.details?.speediance as never) ?? null,
          }}
        />
      );
    case 6:
      return (
        <RoutineStep
          key={6}
          onBack={back}
          onDone={next}
          initial={{ hasRoutine: Boolean(data.routine), days: (data.routine?.days as never) ?? [] }}
          ctx={{
            experience: p.experience ?? "none",
            priorityMuscles: p.priorityMuscles,
            sessionMinutes: p.sessionMinutes ?? 60,
            owned,
            equipment: data.setup?.equipment ?? [],
            customExercises: data.customExercises,
          }}
        />
      );
    case 7:
      return (
        <DietStep
          key={7}
          onBack={back}
          onDone={next}
          lowBmi={lowBmi}
          initial={{
            dietPattern: (p.dietPattern as never) ?? null,
            dietRestrictions: p.dietRestrictions as never,
            dietNotes: p.dietNotes,
            worksWithClinician: p.worksWithClinician,
            dietitianKcal: p.dietitianKcal,
          }}
        />
      );
    default:
      const split = splitFor(p);
      return (
        <ReviewStep
          onBack={() => go(7)}
          split={split}
          routineDays={routineSchedule(data.routine, split?.weekdays ?? [])}
          targets={targetsFor(p, data.weightKg)}
          returnTo={returnTo}
        />
      );
  }
}
