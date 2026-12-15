import Image from "next/image";
import { InstallBanner } from "@/components/install-banner";
import { t } from "@/i18n";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="pt-safe pb-safe px-safe mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 py-10">
      <InstallBanner />
      <div className="text-center">
        <Image src="/icons/icon-192.png" alt="" width={72} height={72} priority unoptimized className="mx-auto mb-4 rounded-2xl" />
        <h1 className="text-3xl font-bold tracking-tight">{t("app.name")}</h1>
        <p className="mt-1 text-muted-foreground">{t("app.tagline")}</p>
      </div>
      {children}
    </main>
  );
}
