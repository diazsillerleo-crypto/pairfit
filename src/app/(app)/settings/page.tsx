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
import { t } from "@/i18n";

export const metadata: Metadata = { title: t("nav.settings") };

export default async function SettingsPage() {
  const user = await getCurrentUser();
  const theme = decodeTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <>
      <PageHeader title={t("settings.title")} />
      <Card className="animate-fade-up">
        <CardTitle className="mb-4">{t("settings.appearance")}</CardTitle>
        <ThemePicker initialAccent={theme.accent} initialMode={theme.mode} />
      </Card>
      <Card>
        <CardTitle className="mb-1">{t("settings.notifications")}</CardTitle>
        <CardText>{t("settings.notificationsLater")}</CardText>
      </Card>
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
