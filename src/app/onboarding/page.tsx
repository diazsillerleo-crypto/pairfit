import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loadUserData } from "@/lib/profile";
import { DbUpdateNeeded } from "@/components/db-update-needed";
import { onboardingState } from "@/lib/schema-check";
import { OnboardingFlow } from "./onboarding-flow";
import { TOTAL_STEPS } from "./steps-count";

export const metadata: Metadata = { title: "Set up" };

export default async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  if ((await onboardingState()) === "outdated") return <DbUpdateNeeded />;
  const data = await loadUserData();
  if (!data) redirect("/login");
  const sp = await searchParams;
  const requested = Number(Array.isArray(sp.step) ? sp.step[0] : sp.step);
  // You can revisit any completed step, but not skip ahead of where you are.
  const furthest = Math.min(TOTAL_STEPS, data.profile.onboardingStep + 1);
  const step = Number.isInteger(requested) && requested >= 1 ? Math.min(requested, furthest) : furthest;
  const rawReturn = Array.isArray(sp.return) ? sp.return[0] : sp.return;
  const returnTo = rawReturn && /^\/[a-z/]*$/.test(rawReturn) ? rawReturn : "/today";
  return (
    <main className="flex flex-1 flex-col">
      <OnboardingFlow key={step} data={data} initialStep={step} returnTo={returnTo} />
    </main>
  );
}
