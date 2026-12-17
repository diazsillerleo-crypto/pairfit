"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { snapLoad, type LoadSpec } from "@/engine/progression";

/** − / + by the equipment's real step, or tap the number to type it (snapped to the grid). */
export function LoadInput({ value, onChange, spec, unit, label }: { value: number; onChange: (v: number) => void; spec: LoadSpec; unit: string; label: string }) {
  const [text, setText] = useState<string | null>(null);
  const max = spec.max ?? 999;
  const set = (v: number) => onChange(snapLoad(Math.min(max, Math.max(spec.min, v)), spec, "nearest"));
  return (
    <div className="flex items-center gap-3" role="group" aria-label={label}>
      <button
        type="button"
        aria-label={`${label} −`}
        onClick={() => set(value - spec.step)}
        disabled={value <= spec.min}
        className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft active:scale-95 disabled:opacity-40"
      >
        <Minus aria-hidden className="h-6 w-6" />
      </button>
      <label className="flex flex-1 items-baseline justify-center gap-1">
        <input
          aria-label={label}
          inputMode="decimal"
          className="num w-24 bg-transparent text-center text-3xl font-bold outline-none"
          value={text ?? String(value)}
          onFocus={(e) => {
            setText(String(value));
            e.currentTarget.select();
          }}
          onChange={(e) => setText(e.target.value.replace(",", "."))}
          onBlur={() => {
            const n = Number(text);
            if (text !== null && text.trim() !== "" && Number.isFinite(n)) set(n);
            setText(null);
          }}
        />
        <span className="text-muted-foreground">{unit}</span>
      </label>
      <button
        type="button"
        aria-label={`${label} +`}
        onClick={() => set(value + spec.step)}
        disabled={value >= max}
        className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft active:scale-95 disabled:opacity-40"
      >
        <Plus aria-hidden className="h-6 w-6" />
      </button>
    </div>
  );
}
