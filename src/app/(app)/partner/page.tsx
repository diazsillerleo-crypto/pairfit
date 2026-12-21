import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { PairSetup } from "@/components/partner/pair-setup";
import { PartnerFeed } from "@/components/partner/feed";
import { loadPartnerState } from "@/lib/partner";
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
  return (
    <>
      <PageHeader title={t("partner.pairedWith", { name: state.partner.name })} subtitle={t("partner.pairedHint")} />
      <PartnerFeed items={state.feed} partnerName={state.partner.name} timeZone={state.me.timezone} />
    </>
  );
}
