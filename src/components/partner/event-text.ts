import { t } from "@/i18n";
import type { FeedType } from "@/lib/feed";

type Payload = Record<string, unknown>;

function setText(p: { name?: unknown; load?: unknown; unit?: unknown; reps?: unknown; timed?: unknown }): string {
  const reps = Number(p.reps ?? 0);
  const count = p.timed ? t("partner.seconds", { n: reps }) : t("partner.reps", { n: reps });
  const load = typeof p.load === "number" && p.unit ? `${p.load} ${p.unit} × ${reps}` : count;
  return `${String(p.name ?? "")} ${load}`.trim();
}

/** The headline and detail lines for one feed event. */
export function describeEvent(type: FeedType, payload: Payload, who: string): { title: string; lines: string[] } {
  switch (type) {
    case "workout_done": {
      const minutes = typeof payload.durationS === "number" ? Math.max(1, Math.round(payload.durationS / 60)) : null;
      const n = Number(payload.sets ?? 0);
      const sets = n === 1 ? t("partner.oneSet") : t("partner.nSets", { n });
      const lines = [minutes ? t("partner.workoutMeta", { minutes, sets }) : sets];
      if (payload.top && typeof payload.top === "object") lines.push(t("partner.topSet", { set: setText(payload.top as Payload) }));
      return { title: t("partner.workoutDone", { who, session: String(payload.sessionName ?? "") }), lines };
    }
    case "pr":
      return { title: t("partner.pr", { who }), lines: [setText(payload)] };
    case "streak":
      return { title: t("partner.streak", { who, days: Number(payload.days ?? 0) }), lines: [] };
    case "checkin_done":
      return { title: t("partner.checkinDone", { who }), lines: [] };
    case "nutrition_week":
      return { title: t("partner.nutritionWeek", { who }), lines: [] };
  }
}

/** "Today 6:40 PM", "Yesterday 7:05 AM" or "Dec 18, 6:40 PM", in the person's time zone. */
export function whenText(iso: string, timeZone: string, now = new Date()): string {
  const d = new Date(iso);
  const day = (x: Date) => x.toLocaleDateString("en-CA", { timeZone });
  const time = d.toLocaleTimeString("en-US", { timeZone, hour: "numeric", minute: "2-digit" });
  if (day(d) === day(now)) return t("partner.today", { time });
  if (day(d) === day(new Date(now.getTime() - 86_400_000))) return t("partner.yesterday", { time });
  return `${d.toLocaleDateString("en-US", { timeZone, month: "short", day: "numeric" })}, ${time}`;
}
