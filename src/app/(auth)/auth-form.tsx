"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { t } from "@/i18n";
import type { AuthState } from "@/app/auth-actions";

export function AuthForm({
  mode,
  action,
}: {
  mode: "login" | "signup";
  action: (prev: AuthState, fd: FormData) => Promise<AuthState>;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className="flex flex-col gap-4">
      {mode === "signup" && (
        <div>
          <Label htmlFor="displayName">{t("auth.displayName")}</Label>
          <Input id="displayName" name="displayName" autoComplete="nickname" required maxLength={40} />
        </div>
      )}
      <div>
        <Label htmlFor="email">{t("auth.email")}</Label>
        <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required />
      </div>
      <div>
        <Label htmlFor="password">{t("auth.password")}</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          minLength={8}
          required
        />
        {mode === "signup" && <p className="mt-1 text-xs text-muted-foreground">{t("auth.passwordHint")}</p>}
      </div>
      {state?.error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {t(state.error)}
        </p>
      )}
      <Button type="submit" size="lg" block disabled={pending}>
        {mode === "login" ? t("auth.logIn") : t("auth.signUp")}
      </Button>
      <Link
        href={mode === "login" ? "/signup" : "/login"}
        className="text-center text-sm font-medium text-accent-text underline-offset-4 hover:underline"
      >
        {mode === "login" ? t("auth.needAccount") : t("auth.haveAccount")}
      </Link>
    </form>
  );
}
