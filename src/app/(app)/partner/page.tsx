import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { PairSetup } from "@/components/partner/pair-setup";
import { PartnerFeed } from "@/components/partner/feed";
import { NudgeButton } from "@/components/partner/nudge-button";
import { loadPartnerState } from "@/lib/partner";
import { serverEnv } from "@/lib/server-env";
import { createClient } from "@/lib/supabase/server";
import { t } from "@/i18n";

export const metadata: Metadata = { title: t("nav.partner") };

export default async function PartnerPage() {
  const state = await loadPartnerState();
  if (!state) redirect("/login");
  if (!state.partner) {
    return (
      <>
        <PageHeader title={t("nav.partner")} />
        <PairSetup pendingUntil={state.pendingInviteExpiresAt} timeZone={state.me.timezone} />
      </>
    );
  }
  const pushOn = serverEnv.vapid !== null;
  const canNudge = pushOn ? (await (await createClient()).rpc("can_nudge_partner")).data === true : false;
  return (
    <>
      <PageHeader title={t("partner.pairedWith", { name: state.partner.name })} subtitle={t("partner.pairedHint")} />
      {pushOn && <NudgeButton partnerName={state.partner.name} available={canNudge} />}
      <PartnerFeed items={state.feed} partnerName={state.partner.name} timeZone={state.me.timezone} />
    </>
  );
}
