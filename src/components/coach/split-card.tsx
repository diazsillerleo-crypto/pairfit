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
