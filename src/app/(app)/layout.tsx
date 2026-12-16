import { redirect } from "next/navigation";
import { TabBar } from "@/components/tab-bar";
import { InstallBanner } from "@/components/install-banner";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // New accounts go through onboarding before seeing the tabs.
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("onboarded_at").maybeSingle();
  if (data && !data.onboarded_at) redirect("/onboarding");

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
