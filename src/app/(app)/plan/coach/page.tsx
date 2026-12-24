import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { CoachBuilder, CoachReview, type ReviewSession } from "@/components/coach/coach-screens";
import { DAILY_PLAN_LIMIT, loadDraft, loadPreferences, plansToday } from "@/lib/coach-store";
import { lookupFor } from "@/lib/plan";
import { loadUserData } from "@/lib/profile";
import { t } from "@/i18n";

export const metadata: Metadata = { title: t("coach.title") };
// Plan generation can take a while (up to 3 coach calls).
export const maxDuration = 300;

export default async function CoachPage() {
  const data = await loadUserData();
  if (!data) redirect("/login");
  const lookup = lookupFor(data);
  const name = (id: string) => lookup(id)?.name ?? id;
  const [prefs, draft, used] = await Promise.all([loadPreferences(), loadDraft(), plansToday(data.profile.timezone)]);
  const left = Math.max(0, DAILY_PLAN_LIMIT - used);

  if (draft) {
    const locked = new Set(prefs.locked);
    const sessions: ReviewSession[] = draft.plan.sessions.map((s) => ({
      name: s.name,
      weekday: s.weekday,
      exercises: s.exercises.map((e) => {
        const c = draft.changes.find((x) => x.day === s.name && x.exerciseId === e.exerciseId);
        return {
          exerciseId: e.exerciseId,
          name: name(e.exerciseId),
          sets: e.sets,
          reps: `${e.repMin}–${e.repMax}${lookup(e.exerciseId)?.timed ? " s" : ""}`,
          kind: (locked.has(e.exerciseId) ? "locked" : (c?.kind ?? "kept")) as ReviewSession["exercises"][number]["kind"],
          before: c?.before ?? null,
          reason: e.reason || c?.reason || "",
          ask: Boolean(c?.newToYou && !c.confirmed),
          confirmed: Boolean(c?.newToYou && c.confirmed),
        };
      }),
      removed: draft.changes.filter((c) => c.day === s.name && c.kind === "removed").map((c) => name(c.exerciseId)),
    }));
    return (
      <>
        <PageHeader title={t("coach.reviewTitle")} subtitle={t("coach.reviewIntro")} />
        <CoachReview summary={draft.summary} sessions={sessions} />
      </>
    );
  }

  const routineIds = [...new Set(data.routine?.days.flatMap((d) => d.exercises.map((e) => e.exerciseId)) ?? [])];
  return (
    <>
      <PageHeader title={t("coach.title")} />
      <CoachBuilder
        hasRoutine={routineIds.length > 0}
        exercises={routineIds.map((id) => ({ id, name: name(id) }))}
        initial={{ keepDays: prefs.keepDays, locked: prefs.locked.filter((id) => routineIds.includes(id)) }}
        left={left}
        max={DAILY_PLAN_LIMIT}
      />
    </>
  );
}
