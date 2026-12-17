import { redirect } from "next/navigation";
import { TabBar } from "@/components/tab-bar";
import { InstallBanner } from "@/components/install-banner";
import { DbUpdateNeeded } from "@/components/db-update-needed";
import { onboardingState } from "@/lib/schema-check";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // New accounts go through onboarding before seeing the tabs.
  const state = await onboardingState();
  if (state === "outdated") return <DbUpdateNeeded />;
  if (state === "needs_onboarding") redirect("/onboarding");

  return (
    <>
      <main className="pt-safe px-safe mx-auto flex w-full max-w-lg flex-1 flex-col gap-4 pb-28">
        <InstallBanner />
        {children}
      </main>
      <TabBar />
    </>
  );
}
