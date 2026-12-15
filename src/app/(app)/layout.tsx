import { TabBar } from "@/components/tab-bar";
import { InstallBanner } from "@/components/install-banner";

export default function AppLayout({ children }: { children: React.ReactNode }) {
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
