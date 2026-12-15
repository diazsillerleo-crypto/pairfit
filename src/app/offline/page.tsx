import { WifiOff } from "lucide-react";
import { RetryButton } from "./retry-button";
import { t } from "@/i18n";

export const dynamic = "force-static";

export default function OfflinePage() {
  return (
    <main className="pt-safe pb-safe px-safe mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 text-center">
      <WifiOff aria-hidden className="h-12 w-12 text-muted-foreground" />
      <h1 className="text-2xl font-bold">{t("offline.title")}</h1>
      <p className="text-muted-foreground">{t("offline.body")}</p>
      <RetryButton />
    </main>
  );
}
