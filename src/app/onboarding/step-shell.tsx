"use client";

import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

import { TOTAL_STEPS } from "./steps-count";
export { TOTAL_STEPS };

export function StepShell({
  step,
  title,
  intro,
  children,
  onBack,
  onNext,
  nextLabel,
  nextDisabled,
  pending,
  error,
}: {
  step: number;
  title: string;
  intro?: string;
  children: React.ReactNode;
  onBack?: () => void;
  onNext: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  pending?: boolean;
  error?: string | null;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <div className="pt-safe px-safe sticky top-0 z-10 bg-background/90 pb-3 backdrop-blur">
        <div className="flex items-center gap-2 pt-2">
          {onBack ? (
            <button type="button" onClick={onBack} aria-label={t("common.back")} className="-ml-2 flex h-10 w-10 items-center justify-center rounded-full active:bg-accent-soft">
              <ChevronLeft aria-hidden className="h-6 w-6" />
            </button>
          ) : (
            <span className="h-10 w-2" />
          )}
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-border" aria-hidden>
            <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${(step / TOTAL_STEPS) * 100}%` }} />
          </div>
          <span className="num w-12 text-right text-xs text-muted-foreground">
            {step}/{TOTAL_STEPS}
          </span>
        </div>
      </div>
      <div className="px-safe mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 pb-32">
        <header className="animate-fade-up">
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          {intro && <p className="mt-1 text-muted-foreground">{intro}</p>}
        </header>
        {children}
      </div>
      <div className="pb-safe px-safe fixed inset-x-0 bottom-0 z-20 border-t border-border bg-card/95 pt-3 backdrop-blur">
        <div className="mx-auto flex max-w-lg flex-col gap-2">
          {error && (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          )}
          <Button type="button" size="lg" block onClick={onNext} disabled={nextDisabled || pending}>
            {pending ? t("common.saving") : (nextLabel ?? t("common.next"))}
          </Button>
        </div>
      </div>
    </div>
  );
}
