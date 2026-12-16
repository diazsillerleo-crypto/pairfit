import { AlertTriangle } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/card";
import type { NutritionTargets } from "@/engine/nutrition";
import { t } from "@/i18n";

export function NutritionCard({ n }: { n: NutritionTargets }) {
  return (
    <Card className="flex flex-col gap-4">
      <CardTitle>{t("onboarding.review.nutrition")}</CardTitle>
      {n.flags.showClinicianBanner && (
        <p className="flex gap-2 rounded-2xl bg-accent-soft p-3 text-sm">
          <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          {t("nutrition.lowBmiBanner")}
        </p>
      )}
      <dl className="grid grid-cols-2 gap-4">
        <Stat label={t("nutrition.calories")}>
          {n.kcal
            ? n.kcal.min === n.kcal.max
              ? t("nutrition.kcal", { n: n.kcal.min })
              : t("nutrition.kcalRange", { min: n.kcal.min, max: n.kcal.max })
            : n.dietitianKcal
              ? `${t("nutrition.kcal", { n: n.dietitianKcal })}`
              : t("nutrition.notSet")}
          {!n.kcal && n.dietitianKcal ? <span className="block text-xs font-normal text-muted-foreground">{t("nutrition.setByDietitian")}</span> : null}
        </Stat>
        <Stat label={t("nutrition.protein")}>
          {n.proteinG.target} g
          <span className="block text-xs font-normal text-muted-foreground">
            {t("nutrition.proteinDetail", {
              target: n.proteinG.target,
              min: n.proteinG.range.min,
              max: n.proteinG.range.max,
              meals: `${n.proteinG.meals.min}–${n.proteinG.meals.max}`,
              perMeal: n.proteinG.perMealMin,
            })}
          </span>
        </Stat>
        <Stat label={t("nutrition.carbs")}>{t("nutrition.gramsRange", { min: n.carbsG.min, max: n.carbsG.max })}</Stat>
        <Stat label={t("nutrition.fat")}>{n.fatG ? t("nutrition.gramsRange", { min: n.fatG.min, max: n.fatG.max }) : "–"}</Stat>
      </dl>
      <p className="text-xs text-muted-foreground">
        {t("nutrition.supplements")} {t("app.notMedicalAdvice")}
      </p>
    </Card>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="num mt-1 text-xl font-bold">{children}</dd>
    </div>
  );
}
