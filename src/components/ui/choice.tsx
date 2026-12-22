"use client";

import { Minus, Plus, Check } from "lucide-react";
import { cn } from "@/lib/utils";

export function Chip({
  selected,
  onClick,
  children,
  disabled,
  className,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      className={cn(
        "min-h-11 rounded-2xl border px-4 py-2 text-left text-sm font-medium transition-[transform,background-color,border-color] active:scale-[0.97] disabled:opacity-40",
        selected ? "border-accent bg-accent text-accent-foreground" : "border-border bg-card text-foreground",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Single choice as a vertical list of large rows. */
export function OptionList<T extends string>({
  options,
  value,
  onChange,
  label,
  hints,
  disabled,
}: {
  options: readonly T[];
  value: T | null;
  onChange: (v: T) => void;
  label: (v: T) => string;
  hints?: (v: T) => string | undefined;
  disabled?: (v: T) => boolean;
}) {
  return (
    <div role="radiogroup" className="flex flex-col gap-2">
      {options.map((o) => {
        const sel = value === o;
        const hint = hints?.(o);
        return (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={sel}
            disabled={disabled?.(o)}
            onClick={() => onChange(o)}
            className={cn(
              "flex min-h-14 items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-colors active:scale-[0.99] disabled:opacity-40",
              sel ? "border-accent bg-accent-soft" : "border-border bg-card",
            )}
          >
            <span
              className={cn(
                "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2",
                sel ? "border-accent bg-accent text-accent-foreground" : "border-muted-foreground/50",
              )}
            >
              {sel && <Check aria-hidden className="h-4 w-4" />}
            </span>
            <span className="flex flex-col">
              <span className="font-medium">{label(o)}</span>
              {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function MultiChips<T extends string | number>({
  options,
  value,
  onChange,
  label,
  max,
}: {
  options: readonly T[];
  value: T[];
  onChange: (v: T[]) => void;
  label: (v: T) => string;
  max?: number;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const sel = value.includes(o);
        const full = max !== undefined && value.length >= max && !sel;
        return (
          <Chip key={String(o)} selected={sel} disabled={full} onClick={() => onChange(sel ? value.filter((x) => x !== o) : [...value, o])}>
            {label(o)}
          </Chip>
        );
      })}
    </div>
  );
}

export function Stepper({
  value,
  onChange,
  step = 1,
  min = 0,
  max = 999,
  format,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  format?: (v: number) => string;
  label: string;
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v * 1000) / 1000));
  return (
    <div className="flex items-center gap-3" role="group" aria-label={label}>
      <button
        type="button"
        aria-label={`${label} −`}
        onClick={() => onChange(clamp(value - step))}
        disabled={value <= min}
        className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft active:scale-95 disabled:opacity-40"
      >
        <Minus aria-hidden className="h-5 w-5" />
      </button>
      <span className="num min-w-16 text-center text-2xl font-bold">{format ? format(value) : value}</span>
      <button
        type="button"
        aria-label={`${label} +`}
        onClick={() => onChange(clamp(value + step))}
        disabled={value >= max}
        className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft active:scale-95 disabled:opacity-40"
      >
        <Plus aria-hidden className="h-5 w-5" />
      </button>
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4">
      <span className="text-sm font-medium">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn("relative h-8 w-14 shrink-0 rounded-full transition-colors", checked ? "bg-accent" : "bg-border")}
      >
        <span className={cn("absolute left-0 top-1 h-6 w-6 rounded-full bg-white shadow transition-transform", checked ? "translate-x-7" : "translate-x-1")} />
      </button>
    </label>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </div>
  );
}
