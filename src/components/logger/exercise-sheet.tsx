"use client";

import { X } from "lucide-react";
import type { PackExercise } from "@/lib/pack-types";
import { t } from "@/i18n";

export function ExerciseSheet({ ex, swaps, onSwap, onClose }: { ex: PackExercise; swaps: PackExercise[]; onSwap: (id: string) => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ex.name}
        className="pb-safe px-safe max-h-[85vh] overflow-y-auto rounded-t-3xl bg-background pt-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto flex max-w-lg flex-col gap-5 pb-4">
          <div className="flex items-center gap-2">
            <h2 className="flex-1 text-xl font-bold">{ex.name}</h2>
            <button type="button" aria-label={t("log.close")} onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft">
              <X aria-hidden className="h-5 w-5" />
            </button>
          </div>
          {ex.setup && <Section title={t("log.setup")} items={[ex.setup]} />}
          {ex.cues.length > 0 && <Section title={t("log.cues")} items={ex.cues} />}
          {ex.mistakes.length > 0 && <Section title={t("log.mistakes")} items={ex.mistakes} />}
          <div className="flex flex-col gap-2">
            <h3 className="font-semibold">{t("log.swap")}</h3>
            {swaps.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("log.swapNone")}</p>
            ) : (
              swaps.map((s) => (
                <button key={s.id} type="button" onClick={() => onSwap(s.id)} className="rounded-2xl border border-border bg-card px-4 py-3 text-left font-medium">
                  {s.name}
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="font-semibold">{title}</h3>
      <ul className="list-disc pl-5 text-sm text-muted-foreground">
        {items.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
    </div>
  );
}
