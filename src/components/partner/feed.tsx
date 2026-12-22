"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dumbbell, Flame, MessageCircle, Send, Trophy, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import type { FeedItem } from "@/lib/partner";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import { addComment, deleteComment, setReaction } from "@/app/(app)/partner/actions";
import { describeEvent, whenText } from "./event-text";

const ICONS = { workout_done: Dumbbell, pr: Trophy, streak: Flame, checkin_done: MessageCircle, nutrition_week: MessageCircle } as const;

export function PartnerFeed({
  items,
  partnerName,
  timeZone,
}: {
  items: FeedItem[];
  partnerName: string;
  timeZone: string;
}) {
  const router = useRouter();
  const [live, setLive] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Live updates: any change to events, reactions or comments the database lets me see reloads the feed.
  useEffect(() => {
    const supabase = createClient();
    const refresh = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => router.refresh(), 250);
    };
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let stopped = false;
    // Join as the signed-in person, or the database's privacy rules hide every change.
    void supabase.auth.getSession().then(({ data }) => {
      if (stopped || !data.session) return;
      void supabase.realtime.setAuth(data.session.access_token);
      channel = supabase
        .channel("partner-feed")
        .on("postgres_changes", { event: "*", schema: "public", table: "feed_events" }, refresh)
        .on("postgres_changes", { event: "*", schema: "public", table: "reactions" }, refresh)
        .on("postgres_changes", { event: "*", schema: "public", table: "comments" }, refresh)
        .subscribe((status) => setLive(status === "SUBSCRIBED"));
    });
    const { data: auth } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) void supabase.realtime.setAuth(session.access_token);
    });
    // Coming back to the app (iOS pauses the socket in the background): catch up.
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      stopped = true;
      auth.subscription.unsubscribe();
      if (timer.current) clearTimeout(timer.current);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [router]);

  return (
    <div className="flex flex-col gap-3">
      <p className="flex items-center gap-2 text-xs text-muted-foreground" data-live={live}>
        <span className={cn("h-2 w-2 rounded-full", live ? "bg-green-500" : "bg-muted-foreground/50")} aria-hidden />
        {live ? t("partner.live") : t("partner.reconnecting")}
      </p>
      {items.length === 0 ? (
        <Card>
          <p className="text-sm text-muted-foreground">{t("partner.empty")}</p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3" aria-label={t("nav.partner")}>
          {items.map((item) => (
            <EventCard key={item.id} item={item} who={item.mine ? t("partner.you") : partnerName} partnerName={partnerName} timeZone={timeZone} />
          ))}
        </ul>
      )}
    </div>
  );
}

function EventCard({ item, who, partnerName, timeZone }: { item: FeedItem; who: string; partnerName: string; timeZone: string }) {
  const router = useRouter();
  // Taps show at once; the server's numbers take over as soon as they agree.
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const reactions = item.reactions.map((r) =>
    pending[r.emoji] !== undefined && pending[r.emoji] !== r.mine
      ? { ...r, mine: pending[r.emoji], count: r.count + (pending[r.emoji] ? 1 : -1) }
      : r,
  );
  const [text, setText] = useState("");
  const [, startTransition] = useTransition();
  const { title, lines } = describeEvent(item.type, item.payload, who);
  const Icon = ICONS[item.type];

  const toggle = (emoji: string) => {
    const cur = reactions.find((r) => r.emoji === emoji)!;
    const on = !cur.mine;
    setPending({ ...pending, [emoji]: on });
    startTransition(async () => {
      await setReaction({ eventId: item.id, emoji, on });
      router.refresh();
    });
  };
  const send = () => {
    const body = text.trim();
    if (!body) return;
    setText("");
    startTransition(async () => {
      const r = await addComment({ eventId: item.id, body });
      if (!r.ok) setText(body);
      router.refresh();
    });
  };

  return (
    <li className="animate-fade-up rounded-3xl bg-card p-4 shadow-sm" data-event-type={item.type}>
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent-text">
          <Icon aria-hidden className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{title}</p>
          {lines.map((l) => (
            <p key={l} className="num text-sm text-muted-foreground">
              {l}
            </p>
          ))}
          <p className="mt-1 text-xs text-muted-foreground">{whenText(item.createdAt, timeZone)}</p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {reactions.map((r) => (
          <button
            key={r.emoji}
            type="button"
            aria-pressed={r.mine}
            aria-label={t("partner.react", { emoji: r.emoji })}
            onClick={() => toggle(r.emoji)}
            className={cn(
              "flex h-10 min-w-12 items-center justify-center gap-1 rounded-full border px-3 text-base transition-colors",
              r.mine ? "border-accent bg-accent/15" : "border-border bg-background",
            )}
          >
            <span aria-hidden>{r.emoji}</span>
            {r.count > 0 && <span className="num text-xs font-semibold">{r.count}</span>}
          </button>
        ))}
      </div>

      {item.comments.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2">
          {item.comments.map((c) => (
            <li key={c.id} className="flex items-start gap-2 rounded-2xl bg-background px-3 py-2 text-sm">
              <span className="font-semibold">{c.mine ? t("partner.you") : partnerName}</span>
              <span className="min-w-0 flex-1 break-words">{c.body}</span>
              {c.mine && (
                <button
                  type="button"
                  aria-label={t("partner.deleteComment")}
                  className="-m-1 p-1 text-muted-foreground"
                  onClick={() =>
                    startTransition(async () => {
                      await deleteComment(c.id);
                      router.refresh();
                    })
                  }
                >
                  <X aria-hidden className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <form
        className="mt-3 flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <Input
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 280))}
          placeholder={t("partner.commentPlaceholder")}
          aria-label={t("partner.comment")}
          className="h-11"
          maxLength={280}
        />
        <button
          type="submit"
          aria-label={t("partner.send")}
          disabled={!text.trim()}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground disabled:opacity-40"
        >
          <Send aria-hidden className="h-5 w-5" />
        </button>
      </form>
    </li>
  );
}
