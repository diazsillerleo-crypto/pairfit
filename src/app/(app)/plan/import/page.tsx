import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { RoutineImport } from "@/components/coach/routine-import";
import { localDate } from "@/engine/calendar";
import { LIBRARY } from "@/engine/library";
import { DAILY_PLAN_LIMIT } from "@/lib/coach-store";
import { loadUserData } from "@/lib/profile";
import { t } from "@/i18n";

export const metadata: Metadata = { title: t("routineImport.title") };
// The coach's reading (only when the app can't read the text itself).
export const maxDuration = 120;

export default async function ImportPage() {
  const data = await loadUserData();
  if (!data) redirect("/login");
  const options = [...data.customExercises, ...LIBRARY]
    .map((e) => ({ id: e.id, name: e.name, timed: Boolean(e.timed) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <PageHeader title={t("routineImport.title")} />
      <RoutineImport options={options} today={localDate(new Date(), data.profile.timezone)} maxCoachReads={DAILY_PLAN_LIMIT} />
    </>
  );
}
