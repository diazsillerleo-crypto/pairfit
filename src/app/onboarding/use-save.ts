"use client";

import { useState, useTransition } from "react";
import { t } from "@/i18n";
import type { ActionResult } from "./actions";

const KNOWN: Record<string, string> = {
  fat_loss_blocked_low_bmi: t("onboarding.goals.lowBmiNote"),
};

export function useSave() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  function save(run: () => Promise<ActionResult>, onOk: () => void) {
    setError(null);
    start(async () => {
      try {
        const r = await run();
        if (r.ok) onOk();
        else setError(KNOWN[r.error] ?? t("common.errorGeneric"));
      } catch {
        setError(t("common.errorGeneric"));
      }
    });
  }
  return { pending, error, save };
}

export interface StepProps<T> {
  initial: T;
  onBack?: () => void;
  onDone: () => void;
}
