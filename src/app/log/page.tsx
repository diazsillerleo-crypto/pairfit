import type { Metadata } from "next";
import { Logger } from "@/components/logger/logger";
import { t } from "@/i18n";

export const metadata: Metadata = { title: t("log.title") };

/** No server data here on purpose: the page works from the phone's copy, even offline. */
export default function LogPage() {
  return <Logger />;
}
