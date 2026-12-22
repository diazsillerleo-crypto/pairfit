/** Push wording, kept pure so the "no weight, kind words" rules are tested. */
import { describeEvent } from "@/components/partner/event-text";
import { t } from "@/i18n";
import type { FeedType } from "@/lib/feed";

type Payload = Record<string, unknown>;

export function partnerEventText(type: FeedType, payload: Payload, who: string): { title: string; body: string } {
  const d = describeEvent(type, payload, who);
  return { title: d.title, body: d.lines.join(" · ") };
}

export function reactionText(type: FeedType, payload: Payload, who: string, emoji: string): { title: string; body: string } {
  return { title: t("push.reacted", { who, emoji }), body: describeEvent(type, payload, t("partner.you")).title };
}

export function commentText(who: string, comment: string): { title: string; body: string } {
  return { title: t("push.commented", { who }), body: comment };
}

export function nudgeText(who: string): { title: string; body: string } {
  return { title: t("push.nudgeTitle", { who }), body: t("push.nudgeBody") };
}

export function reminderText(session: string | null): { title: string; body: string } {
  return {
    title: t("push.reminderTitle"),
    body: session ? t("push.reminderBody", { session }) : t("push.reminderBodyNoName"),
  };
}

export function missedText(): { title: string; body: string } {
  return { title: t("push.missedTitle"), body: t("push.missedBody") };
}

export function weeklyText(
  own: { planned: number; done: number },
  partner: { who: string; done: number } | null,
): { title: string; body: string } {
  const parts = [own.planned > 0
      ? t("push.weeklyPlanned", own)
      : own.done === 1
        ? t("push.weeklyNoPlanOne")
        : t("push.weeklyNoPlan", { done: own.done })];
  if (partner) parts.push(t("push.weeklyPartner", { who: partner.who, n: partner.done }));
  parts.push(t("push.weeklyCheer"));
  return { title: t("push.weeklyTitle"), body: parts.join(" ") };
}
