"use client";

import { useStandalone } from "@/hooks/use-standalone";
import { t } from "@/i18n";

export function InstalledNote() {
  if (useStandalone() !== true) return null;
  return <p className="rounded-2xl bg-accent-soft px-4 py-3 text-sm font-medium">{t("install.alreadyInstalled")}</p>;
}
