"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CloudOff, RefreshCw, TriangleAlert } from "lucide-react";
import type { Pack } from "@/lib/pack-types";
import { db } from "@/lib/offline/db";
import { mergeLocal } from "@/lib/offline/merge";
import { flush } from "@/lib/offline/outbox";
import { t } from "@/i18n";

export const UID_KEY = "pf_uid";

/** Keeps this phone's copy of the plan fresh and sends queued sets when online. */
export function OfflineSync({ pack }: { pack: Pack | null }) {
  const [pending, setPending] = useState(0);
  const [failed, setFailed] = useState(0);
  const [online, setOnline] = useState(true);
  const router = useRouter();

  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      const [p, f] = await Promise.all([db().outbox.count(), db().failed.count()]);
      if (alive) {
        setPending(p);
        setFailed(f);
        setOnline(navigator.onLine);
      }
    };
    const sync = () => {
      if (navigator.onLine)
        void flush().then((r) => {
          void refresh();
          // A finished workout just reached the server: re-render Today so streak and history are current.
          if (r.status === "synced" && r.response.streak) router.refresh();
        });
      else void refresh();
    };

    (async () => {
      if (pack) {
        localStorage.setItem(UID_KEY, pack.userId);
        const local = await db().workouts.where("userId").equals(pack.userId).toArray();
        await db().packs.put(mergeLocal(pack, local));
        // Keep the logger page and its scripts cached for workouts with no signal.
        navigator.serviceWorker?.ready.then((reg) => reg.active?.postMessage({ type: "warm", urls: ["/log"] })).catch(() => {});
      }
      sync();
    })();

    const onVisible = () => document.visibilityState === "visible" && sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", refresh);
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(sync, 30_000);
    return () => {
      alive = false;
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", refresh);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [pack, router]);

  if (failed) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-danger">
        <TriangleAlert aria-hidden className="h-4 w-4" /> {t("today.failed", { n: failed })}
      </p>
    );
  }
  if (!pending) return null;
  return (
    <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
      {online ? <RefreshCw aria-hidden className="h-4 w-4 animate-spin" /> : <CloudOff aria-hidden className="h-4 w-4" />}
      {online ? t("today.pending", { n: pending }) : t("today.pendingOffline", { n: pending })}
    </p>
  );
}
