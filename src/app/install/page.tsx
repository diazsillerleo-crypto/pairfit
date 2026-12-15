import type { Metadata } from "next";
import Link from "next/link";
import { Share, SquarePlus, Smartphone, Bell, Globe } from "lucide-react";
import { Card } from "@/components/ui/card";
import { InstalledNote } from "./installed-note";
import { t, type MessageKey } from "@/i18n";

export const metadata: Metadata = { title: t("install.title") };

const steps: { icon: typeof Share; key: MessageKey }[] = [
  { icon: Globe, key: "install.step1" },
  { icon: Share, key: "install.step2" },
  { icon: SquarePlus, key: "install.step3" },
  { icon: Smartphone, key: "install.step4" },
  { icon: Bell, key: "install.step5" },
];

export default function InstallPage() {
  return (
    <main className="pt-safe pb-safe px-safe mx-auto flex w-full max-w-md flex-1 flex-col gap-6 py-8">
      <h1 className="text-2xl font-bold tracking-tight">{t("install.title")}</h1>
      <InstalledNote />
      <p className="text-muted-foreground">{t("install.intro")}</p>
      <ol className="flex flex-col gap-3">
        {steps.map(({ icon: Icon, key }, i) => (
          <li key={key}>
            <Card className="flex items-center gap-4 p-4">
              <span className="num flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground font-bold">
                {i + 1}
              </span>
              <span className="flex-1">{t(key)}</span>
              <Icon aria-hidden className="h-6 w-6 shrink-0 text-accent-text" />
            </Card>
          </li>
        ))}
      </ol>
      <p className="text-sm text-muted-foreground">{t("install.note")}</p>
      <Link href="/login" className="text-center text-sm font-medium text-accent-text">
        {t("install.continueInBrowser")}
      </Link>
    </main>
  );
}
