import type { Metadata } from "next";
import { signUp } from "@/app/auth-actions";
import { AuthForm } from "../auth-form";
import { t } from "@/i18n";

export const metadata: Metadata = { title: t("auth.signUp") };

export default function SignupPage() {
  return (
    <section className="animate-fade-up">
      <h2 className="mb-4 text-xl font-semibold">{t("auth.signupTitle")}</h2>
      <AuthForm mode="signup" action={signUp} />
    </section>
  );
}
