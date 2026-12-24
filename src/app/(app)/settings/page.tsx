import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { LogOut, Pencil } from "lucide-react";
import { Card, CardText, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { getCurrentUser } from "@/lib/supabase/server";
import { signOut } from "@/app/auth-actions";
import { THEME_COOKIE, decodeTheme } from "@/theme/cookie";
import { ThemePicker } from "./theme-picker";
import { PairStatus, SharingSettings } from "@/components/partner/sharing-settings";
import { loadPartnerState, loadShareSettings } from "@/lib/partner";
import { NotificationSettings, type NotifyPrefsView } from "@/components/notifications/notification-settings";
import { createClient } from "@/lib/supabase/server";
import { serverEnv } from "@/lib/server-env";
import { DEFAULT_PREFS } from "@/lib/notify-rules";
import { PauseControl } from "@/components/pause-control";
import { addDays, localDate } from "@/engine/calendar";
import { openPause, PAUSE_BACKDATE_DAYS } from "@/engine/pauses";
import { loadUserData } from "@/lib/profile";
import { t } from "@/i18n";

export const metadata: Metadata = { title: t("nav.settings") };

export default async function SettingsPage() {
  const user = await getCurrentUser();
  const theme = decodeTheme((await cookies()).get(THEME_COOKIE)?.value);
  const [sharing, partner, notify, data] = await Promise.all([loadShareSettings(), loadPartnerState({ feed: false }), loadNotifyPrefs(), loadUserData()]);
  const today = localDate(new Date(), data?.profile.timezone ?? "America/Monterrey");
  return (
    <>
      <PageHeader title={t("settings.title")} />
      <Card className="animate-fade-up">
        <CardTitle className="mb-4">{t("settings.appearance")}</CardTitle>
        <ThemePicker initialAccent={theme.accent} initialMode={theme.mode} />
      </Card>
      <Card>
        <CardTitle className="mb-1">{t("settings.partner")}</CardTitle>
        <PairStatus partnerName={partner?.partner?.name ?? null} />
      </Card>
      {sharing && (
        <Card>
          <CardTitle className="mb-1">{t("settings.sharing")}</CardTitle>
          <CardText className="mb-2">{t("settings.sharingHint")}</CardText>
          <SharingSettings initial={sharing} />
        </Card>
      )}
      <Card>
        <CardTitle className="mb-3">{t("settings.notifications")}</CardTitle>
        <NotificationSettings vapidPublicKey={serverEnv.vapid?.publicKey ?? null} initial={notify} />
      </Card>
      {data && (
        <Card data-testid="pause-card">
          <CardTitle className="mb-2">{t("pause.title")}</CardTitle>
          <PauseControl pausedSince={openPause(data.pauses)?.from ?? null} today={today} earliest={addDays(today, -PAUSE_BACKDATE_DAYS)} />
        </Card>
      )}
      <Card>
        <CardTitle className="mb-1">{t("settings.account")}</CardTitle>
        <CardText className="mb-4">{t("settings.signedInAs", { email: user?.email ?? "" })}</CardText>
        <Button asChild variant="secondary" block className="mb-3">
          <Link href="/onboarding?step=1&return=/settings">
            <Pencil aria-hidden className="h-5 w-5" />
            {t("plan.editProfile")}
          </Link>
        </Button>
        <form action={signOut}>
          <Button type="submit" variant="outline" block>
            <LogOut aria-hidden className="h-5 w-5" />
            {t("auth.signOut")}
          </Button>
        </form>
      </Card>
    </>
  );
}

const hm = (v: unknown, d: string) => (typeof v === "string" ? v.slice(0, 5) : d);

async function loadNotifyPrefs(): Promise<NotifyPrefsView> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("reminders_on, reminder_time, partner_pushes_on, nudges_muted, quiet_start, quiet_end")
    .maybeSingle();
  return {
    reminders_on: data?.reminders_on ?? DEFAULT_PREFS.remindersOn,
    reminder_time: hm(data?.reminder_time, DEFAULT_PREFS.reminderTime),
    partner_pushes_on: data?.partner_pushes_on ?? DEFAULT_PREFS.partnerPushesOn,
    nudges_muted: data?.nudges_muted ?? DEFAULT_PREFS.nudgesMuted,
    quiet_start: hm(data?.quiet_start, DEFAULT_PREFS.quietStart),
    quiet_end: hm(data?.quiet_end, DEFAULT_PREFS.quietEnd),
  };
}
