"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Bell, BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Toggle } from "@/components/ui/choice";
import { Input } from "@/components/ui/input";
import { t } from "@/i18n";
import { savePushSubscription, saveNotifyPrefs, sendTestPush } from "@/app/(app)/settings/notify-actions";

export interface NotifyPrefsView {
  reminders_on: boolean;
  reminder_time: string; // HH:MM
  partner_pushes_on: boolean;
  nudges_muted: boolean;
  quiet_start: string;
  quiet_end: string;
}

type DeviceState = "checking" | "unsupported" | "denied" | "off" | "on" | "error";

function base64UrlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function deviceLabel(): string {
  const m = navigator.userAgent.match(/iPhone|iPad|Android|Macintosh|Windows/);
  return m ? m[0].replace("Macintosh", "Mac") : "";
}

function pushSupported(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function NotificationSettings({ vapidPublicKey, initial }: { vapidPublicKey: string | null; initial: NotifyPrefsView }) {
  const [device, setDevice] = useState<DeviceState>("checking");
  const [busy, startBusy] = useTransition();
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [prefs, setPrefs] = useState(initial);
  const [saved, setSaved] = useState(false);

  // What this phone can do, and whether it's already subscribed. Re-saves an
  // existing subscription so the server always has the current one.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!pushSupported()) return "unsupported" as const;
      if (Notification.permission === "denied") return "denied" as const;
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (!sub || Notification.permission !== "granted") return "off" as const;
      await savePushSubscription({ ...sub.toJSON(), label: deviceLabel() });
      return "on" as const;
    })()
      .then((s) => !cancelled && setDevice(s))
      .catch(() => !cancelled && setDevice("error"));
    return () => {
      cancelled = true;
    };
  }, []);

  // Must run straight from the tap: iOS only shows the permission prompt for a user gesture.
  function enable() {
    if (!vapidPublicKey) return;
    setTestMsg(null);
    startBusy(async () => {
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setDevice(permission === "denied" ? "denied" : "off");
          return;
        }
        const reg = await navigator.serviceWorker.ready;
        const sub =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(vapidPublicKey) }));
        const r = await savePushSubscription({ ...sub.toJSON(), label: deviceLabel() });
        setDevice(r.ok ? "on" : "error");
      } catch {
        setDevice("error");
      }
    });
  }

  function test() {
    setTestMsg(null);
    startBusy(async () => {
      const r = await sendTestPush();
      setTestMsg(r.ok && r.sent > 0 ? t("settings.notify.testSent") : t("settings.notify.testFailed"));
    });
  }

  function save(patch: Partial<NotifyPrefsView>) {
    const before = prefs;
    setPrefs({ ...prefs, ...patch });
    setSaved(false);
    saveNotifyPrefs(patch).then((r) => {
      if (r.ok) setSaved(true);
      else setPrefs(before);
    });
  }

  return (
    <div className="flex flex-col gap-4" data-testid="notification-settings" data-device={device}>
      {!vapidPublicKey ? (
        <p className="text-sm text-muted-foreground">{t("settings.notify.serverOff")}</p>
      ) : device === "unsupported" ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">{t("settings.notify.unsupported")}</p>
          <Button asChild variant="secondary" block>
            <Link href="/install">{t("install.bannerCta")}</Link>
          </Button>
        </div>
      ) : device === "denied" ? (
        <p className="text-sm text-muted-foreground">{t("settings.notify.denied")}</p>
      ) : device === "on" ? (
        <div className="flex flex-col gap-3">
          <p className="flex items-center gap-2 text-sm font-medium">
            <BellRing aria-hidden className="h-5 w-5 text-accent-text" />
            {t("settings.notify.onHere")}
          </p>
          <Button variant="secondary" block disabled={busy} onClick={test}>
            {t("settings.notify.test")}
          </Button>
          {testMsg && (
            <p role="status" className="text-sm text-muted-foreground">
              {testMsg}
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">{t("settings.notify.offHere")}</p>
          <Button block disabled={busy || device === "checking"} onClick={enable}>
            <Bell aria-hidden className="h-5 w-5" />
            {t("settings.notify.enable")}
          </Button>
          {device === "error" && (
            <p role="alert" className="text-sm text-danger">
              {t("settings.notify.error")}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-col border-t border-border pt-2">
        <Toggle label={t("settings.notify.reminders")} checked={prefs.reminders_on} onChange={(v) => save({ reminders_on: v })} />
        {prefs.reminders_on && (
          <Field label={t("settings.notify.reminderTime")} hint={t("settings.notify.reminderHint")}>
            <Input
              type="time"
              aria-label={t("settings.notify.reminderTime")}
              value={prefs.reminder_time}
              onChange={(e) => e.target.value && save({ reminder_time: e.target.value })}
            />
          </Field>
        )}
        <Toggle label={t("settings.notify.partner")} checked={prefs.partner_pushes_on} onChange={(v) => save({ partner_pushes_on: v })} />
        <Toggle label={t("settings.notify.nudges")} checked={!prefs.nudges_muted} onChange={(v) => save({ nudges_muted: !v })} />
        <div className="mt-2 grid grid-cols-2 gap-3">
          <Field label={t("settings.notify.quietStart")}>
            <Input
              type="time"
              aria-label={t("settings.notify.quietStart")}
              value={prefs.quiet_start}
              onChange={(e) => e.target.value && save({ quiet_start: e.target.value })}
            />
          </Field>
          <Field label={t("settings.notify.quietEnd")}>
            <Input
              type="time"
              aria-label={t("settings.notify.quietEnd")}
              value={prefs.quiet_end}
              onChange={(e) => e.target.value && save({ quiet_end: e.target.value })}
            />
          </Field>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {t("settings.notify.quietHint")}
          {saved && <span className="ml-2 font-medium text-accent-text">{t("settings.saved")}</span>}
        </p>
      </div>
    </div>
  );
}
