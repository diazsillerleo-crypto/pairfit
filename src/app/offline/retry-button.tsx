"use client";

import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

export function RetryButton() {
  return <Button onClick={() => window.location.reload()}>{t("offline.retry")}</Button>;
}
