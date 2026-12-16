// Shared by the onboarding routine step (client) and the Plan tab (server): no hooks, no "use client".
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { Finding } from "@/engine/audit";
import type { Exercise } from "@/engine/types";
import { t } from "@/i18n";

export function AuditCard({ findings, passes, lookup }: { findings: Finding[]; passes: boolean; lookup: (id: string) => Exercise | undefined }) {
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t("onboarding.routine.check")}</h2>
      {passes ? (
        <p className="flex items-center gap-2 text-sm">
          <CheckCircle2 aria-hidden className="h-5 w-5 text-accent-text" />
          {t("onboarding.routine.checkPasses")}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">{t("onboarding.routine.checkIntro")}</p>
      )}
      <ul className="flex flex-col gap-2">
        {findings.map((f, i) => (
          <li key={i} className="flex gap-2 text-sm">
            {f.severity === "warn" ? (
              <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
            ) : (
              <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            )}
            <span>{findingText(f, lookup)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function findingText(f: Finding, lookup: (id: string) => Exercise | undefined): string {
  return t(`audit.${f.code}`, {
    muscle: f.muscle ? t(`muscles.${f.muscle}`) : "",
    exercise: f.exerciseId ? (lookup(f.exerciseId)?.name ?? f.exerciseId) : "",
    day: f.day ?? "",
    value: f.value ?? "",
    limit: f.limit ?? "",
  });
}
