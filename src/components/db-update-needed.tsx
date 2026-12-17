import { DatabaseZap } from "lucide-react";
import { t } from "@/i18n";

/** Shown when the app is newer than the database (a migration hasn't been pushed yet). */
export function DbUpdateNeeded() {
  return (
    <main className="pt-safe px-safe mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-4 py-10">
      <DatabaseZap aria-hidden className="h-10 w-10 text-accent-text" />
      <h1 className="text-2xl font-bold tracking-tight">{t("dbUpdate.title")}</h1>
      <p className="text-muted-foreground">{t("dbUpdate.body")}</p>
      <pre className="overflow-x-auto rounded-2xl bg-card p-4 text-sm shadow-sm">
        <code>npx supabase db push --remote</code>
      </pre>
      <p className="text-sm text-muted-foreground">{t("dbUpdate.after")}</p>
    </main>
  );
}
