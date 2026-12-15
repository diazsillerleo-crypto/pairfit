import type { Metadata } from "next";
import { Card, CardText } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { t } from "@/i18n";

export const metadata: Metadata = { title: t("nav.progress") };

export default function ProgressPage() {
  return (
    <>
      <PageHeader title={t("nav.progress")} />
      <Card className="animate-fade-up">
        <CardText>{t("placeholder.progress")}</CardText>
        <CardText className="mt-2 text-xs">{t("placeholder.comingSoon")}</CardText>
      </Card>
    </>
  );
}
