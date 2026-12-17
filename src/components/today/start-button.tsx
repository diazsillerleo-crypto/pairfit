"use client";

import { useEffect, useState } from "react";
import { Play, RotateCcw } from "lucide-react";
import { db } from "@/lib/offline/db";
import { UID_KEY } from "@/components/offline/offline-sync";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

/**
 * Plain links (not client-side navigation) so the cached logger page opens
 * even with no signal.
 */
export function StartButton({ sessionId, variant = "primary" }: { sessionId: string; variant?: "primary" | "outline" }) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    const uid = localStorage.getItem(UID_KEY);
    if (!uid) return;
    db()
      .workouts.where("userId")
      .equals(uid)
      .filter((w) => w.status === "active")
      .first()
      .then((w) => setActive(w?.id ?? null))
      .catch(() => {});
  }, []);

  if (active) {
    return (
      <a href="/log" className={cls("primary")}>
        <RotateCcw aria-hidden className="h-5 w-5" /> {t("today.resume")}
      </a>
    );
  }
  return (
    <a href={`/log?session=${sessionId}`} className={cls(variant)}>
      <Play aria-hidden className="h-5 w-5" /> {t("today.start")}
    </a>
  );
}

const cls = (v: "primary" | "outline") =>
  cn(
    "inline-flex h-14 w-full select-none items-center justify-center gap-2 rounded-2xl text-lg font-semibold active:scale-[0.97]",
    v === "primary" ? "bg-accent text-accent-foreground" : "border border-border bg-card text-foreground",
  );
