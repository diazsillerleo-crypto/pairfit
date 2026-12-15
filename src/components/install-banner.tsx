"use client";

import Link from "next/link";
import { useStandalone } from "@/hooks/use-standalone";
import { t } from "@/i18n";

/** Shown only in a normal browser tab, nudging towards the Home Screen app. */
export function InstallBanner() {
  const standalone = useStandalone();
  if (standalone !== false) return null;
  return (
    <div className="animate-fade-up flex items-center justify-between gap-3 rounded-2xl bg-accent-soft px-4 py-3 text-sm">
      <span>{t("install.banner")}</span>
      <Link href="/install" className="shrink-0 font-semibold text-accent-text">
        {t("install.bannerCta")}
      </Link>
    </div>
  );
}
