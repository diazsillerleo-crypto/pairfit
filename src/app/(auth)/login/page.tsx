import type { Metadata } from "next";
import { logIn } from "@/app/auth-actions";
import { AuthForm } from "../auth-form";
import { t } from "@/i18n";

export const metadata: Metadata = { title: t("auth.logIn") };

export default function LoginPage() {
  return (
    <section className="animate-fade-up">
      <h2 className="mb-4 text-xl font-semibold">{t("auth.loginTitle")}</h2>
      <AuthForm mode="login" action={logIn} />
    </section>
  );
}
