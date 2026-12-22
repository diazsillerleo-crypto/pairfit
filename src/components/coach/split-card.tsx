import { Card, CardTitle } from "@/components/ui/card";
import type { SplitChoice } from "@/engine/split";
import { t, type MessageKey } from "@/i18n";

export function SplitCard({ split }: { split: SplitChoice }) {
  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>{t("onboarding.review.split")}</CardTitle>
      <p className="text-2xl font-bold">{t(`split.${split.kind}`)}</p>
      <p className="text-sm text-muted-foreground">{t("split.perWeek", { n: split.sessionsPerWeek })}</p>
      <ol className="flex flex-col gap-2">
        {split.sessionNames.map((name, i) => (
          <li key={name} className="flex items-center justify-between rounded-2xl bg-background px-4 py-3">
            <span className="font-medium">{name}</span>
            <span className="text-sm text-muted-foreground">{split.weekdays[i] !== undefined ? t(`weekdays.short.${split.weekdays[i]}` as MessageKey) : ""}</span>
          </li>
        ))}
      </ol>
      {split.notes.map((n) => (
        <p key={n} className="text-sm text-muted-foreground">
          {t(`split.notes.${n}`)}
        </p>
      ))}
    </Card>
  );
}

/** The week from the person's own routine, which the starter plan keeps as is. */
export function RoutineWeekCard({ days }: { days: { name: string; weekday: number }[] }) {
  return (
    <Card className="flex flex-col gap-3" data-testid="routine-week">
      <CardTitle>{t("onboarding.review.yourRoutine")}</CardTitle>
      <p className="text-sm text-muted-foreground">{t("split.perWeek", { n: days.length })}</p>
      <ol className="flex flex-col gap-2">
        {days.map((d) => (
          <li key={`${d.weekday}-${d.name}`} className="flex items-center justify-between rounded-2xl bg-background px-4 py-3">
            <span className="font-medium">{d.name}</span>
            <span className="text-sm text-muted-foreground">{t(`weekdays.short.${d.weekday}` as MessageKey)}</span>
          </li>
        ))}
      </ol>
      <p className="text-sm text-muted-foreground">{t("onboarding.review.routineKept")}</p>
    </Card>
  );
}
