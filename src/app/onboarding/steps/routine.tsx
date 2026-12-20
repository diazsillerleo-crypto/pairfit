"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2, X, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Chip, Field, MultiChips, OptionList, Stepper, Toggle } from "@/components/ui/choice";
import { auditRoutine, type RoutineDay } from "@/engine/audit";
import { AuditCard } from "@/components/coach/audit-card";
import { availableExercises, LIBRARY, LIBRARY_BY_ID, searchExercises } from "@/engine/library";
import { MUSCLES, PLANNED_MUSCLES, type Exercise, type Experience, type Muscle } from "@/engine/types";
import type { RoutineInput } from "@/lib/onboarding-schemas";
import { cn } from "@/lib/utils";
import { t, type MessageKey } from "@/i18n";
import { StepShell } from "../step-shell";
import { createCustomExercise, saveRoutine } from "../actions";
import { useSave, type StepProps } from "../use-save";
import { NumberInput } from "./setup";
import { loadSpecFor, preferredUnit, type OwnedEquipment } from "@/engine/loadspec";
import { loadLabel as describeLoad } from "@/lib/load-label";

const WEEK = [1, 2, 3, 4, 5, 6, 0];

export interface RoutineCtx {
  experience: Experience;
  priorityMuscles: Muscle[];
  sessionMinutes: number;
  owned: string[];
  /** Your equipment with its own unit and load settings, from the setup step. */
  equipment: OwnedEquipment[];
  customExercises: Exercise[];
}

export function RoutineStep({ initial, onBack, onDone, ctx }: StepProps<RoutineInput> & { ctx: RoutineCtx }) {
  const [hasRoutine, setHasRoutine] = useState<boolean | null>(initial.days.length ? true : initial.hasRoutine ? true : null);
  const [days, setDays] = useState<RoutineInput["days"]>(initial.days.length ? initial.days : [{ name: "Day 1", weekday: null, exercises: [] }]);
  const [custom, setCustom] = useState<Exercise[]>(ctx.customExercises);
  const [picker, setPicker] = useState<number | null>(null);
  const { pending, error, save } = useSave();
  const unitPref = preferredUnit(ctx.equipment);

  const lookup = useMemo(() => {
    const all: Record<string, Exercise> = { ...LIBRARY_BY_ID };
    for (const c of custom) all[c.id] = c;
    return (id: string) => all[id];
  }, [custom]);

  const audit = useMemo(
    () =>
      hasRoutine
        ? auditRoutine({ days: days as RoutineDay[] }, { experience: ctx.experience, priorityMuscles: ctx.priorityMuscles, sessionMinutes: ctx.sessionMinutes, lookup })
        : null,
    [hasRoutine, days, ctx, lookup],
  );

  const valid = hasRoutine === false || (hasRoutine === true && days.some((d) => d.exercises.length > 0) && days.every((d) => d.exercises.every((e) => e.repMax >= e.repMin)));

  function updateDay(i: number, patch: Partial<RoutineInput["days"][number]>) {
    setDays(days.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  }
  function updateEx(di: number, ei: number, patch: Partial<RoutineInput["days"][number]["exercises"][number]>) {
    updateDay(di, { exercises: days[di].exercises.map((e, j) => (j === ei ? { ...e, ...patch } : e)) });
  }

  return (
    <StepShell
      step={6}
      title={t("onboarding.routine.title")}
      onBack={onBack}
      nextDisabled={!valid}
      pending={pending}
      error={error}
      onNext={() =>
        save(
          () => saveRoutine({ hasRoutine: Boolean(hasRoutine), days: hasRoutine ? days.filter((d) => d.exercises.length) : [] }),
          onDone,
        )
      }
    >
      <Field label={t("onboarding.routine.question")}>
        <OptionList
          options={["yes", "no"] as const}
          value={hasRoutine === null ? null : hasRoutine ? "yes" : "no"}
          onChange={(v) => setHasRoutine(v === "yes")}
          label={(v) => t(`common.${v}`)}
          hints={(v) => (v === "yes" ? t("onboarding.routine.yesHint") : t("onboarding.routine.noHint"))}
        />
      </Field>

      {hasRoutine &&
        days.map((day, di) => (
          <Card key={di} className="animate-fade-up flex flex-col gap-4 p-4">
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Label htmlFor={`day-${di}`}>{t("onboarding.routine.dayName")}</Label>
                <Input id={`day-${di}`} value={day.name} maxLength={30} onChange={(e) => updateDay(di, { name: e.target.value })} />
              </div>
              {days.length > 1 && (
                <Button variant="ghost" size="icon" aria-label={t("common.remove")} onClick={() => setDays(days.filter((_, j) => j !== di))}>
                  <Trash2 aria-hidden className="h-5 w-5" />
                </Button>
              )}
            </div>
            <Field label={t("onboarding.routine.dayWeekday")}>
              <div className="flex flex-wrap gap-1.5">
                {WEEK.map((w) => (
                  <Chip key={w} className="min-h-9 px-3" selected={day.weekday === w} onClick={() => updateDay(di, { weekday: day.weekday === w ? null : w })}>
                    {t(`weekdays.short.${w}` as MessageKey)}
                  </Chip>
                ))}
              </div>
            </Field>

            {day.exercises.map((ex, ei) => {
              const def = lookup(ex.exerciseId);
              const unit = def?.timed ? t("common.seconds") : t("common.reps");
              const maxReps = def?.timed ? 180 : 60;
              const spec = def ? loadSpecFor(def, ctx.equipment) : null;
              return (
                <div key={ei} className="flex flex-col gap-3 rounded-2xl bg-background p-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold">{def?.name ?? ex.exerciseId}</span>
                    <button type="button" aria-label={t("common.remove")} onClick={() => updateDay(di, { exercises: day.exercises.filter((_, j) => j !== ei) })} className="p-1 text-muted-foreground">
                      <X aria-hidden className="h-5 w-5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                    <Stepper label={t("common.sets")} value={ex.sets} min={1} max={10} onChange={(sets) => updateEx(di, ei, { sets })} format={(v) => `${v}×`} />
                    <div className="flex items-center gap-2">
                      <SmallNumber label={`${unit} min`} value={ex.repMin} max={maxReps} onChange={(repMin) => updateEx(di, ei, { repMin })} />
                      <span className="text-muted-foreground">–</span>
                      <SmallNumber label={`${unit} max`} value={ex.repMax} max={maxReps} onChange={(repMax) => updateEx(di, ei, { repMax })} />
                      <span className="text-sm text-muted-foreground">{unit}</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {spec ? (
                      <Field label={describeLoad(spec, { twoStacks: def?.twoStacks, fallbackUnit: unitPref })}>
                        <NumberInput value={ex.load} onChange={(load) => updateEx(di, ei, { load })} suffix={spec.unit} />
                      </Field>
                    ) : (
                      <p className="self-end pb-3 text-sm text-muted-foreground">{t("onboarding.routine.bodyweightOnly")}</p>
                    )}
                    <Field label={t("onboarding.routine.usualRir")}>
                      <select
                        value={ex.rir === null ? "" : String(ex.rir)}
                        onChange={(e) => updateEx(di, ei, { rir: e.target.value === "" ? null : Number(e.target.value) })}
                        className="h-12 w-full rounded-2xl border border-border bg-card px-3 text-base"
                      >
                        <option value="">{t("onboarding.routine.rirUnknown")}</option>
                        {[0, 1, 2, 3, 4, 5].map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                </div>
              );
            })}

            <Button variant="secondary" onClick={() => setPicker(di)}>
              <Plus aria-hidden className="h-5 w-5" />
              {t("onboarding.routine.addExercise")}
            </Button>
          </Card>
        ))}

      {hasRoutine && days.length < 7 && (
        <Button variant="outline" onClick={() => setDays([...days, { name: `Day ${days.length + 1}`, weekday: null, exercises: [] }])}>
          <Plus aria-hidden className="h-5 w-5" />
          {t("onboarding.routine.addDay")}
        </Button>
      )}

      {audit && days.some((d) => d.exercises.length) && <AuditCard findings={audit.findings} passes={audit.passes} lookup={lookup} />}

      {picker !== null && (
        <ExercisePicker
          owned={ctx.owned}
          custom={custom}
          onClose={() => setPicker(null)}
          onCreated={(ex) => setCustom([...custom, ex])}
          onPick={(ex) => {
            const reps = ex.repRange ?? (ex.compound ? [8, 12] : [10, 15]);
            updateDay(picker, { exercises: [...days[picker].exercises, { exerciseId: ex.id, sets: 3, repMin: reps[0], repMax: reps[1], rir: null, load: null }] });
            setPicker(null);
          }}
        />
      )}
    </StepShell>
  );
}

function SmallNumber({ value, onChange, label, max = 60 }: { value: number; onChange: (v: number) => void; label: string; max?: number }) {
  return (
    <input
      aria-label={label}
      inputMode="numeric"
      value={value}
      onChange={(e) => {
        const n = Number(e.target.value.replace(/\D/g, ""));
        if (!Number.isNaN(n)) onChange(Math.min(max, n));
      }}
      className="num h-11 w-14 rounded-xl border border-border bg-card text-center text-base"
    />
  );
}

function ExercisePicker({
  owned,
  custom,
  onPick,
  onClose,
  onCreated,
}: {
  owned: string[];
  custom: Exercise[];
  onPick: (e: Exercise) => void;
  onClose: () => void;
  onCreated: (e: Exercise) => void;
}) {
  const [q, setQ] = useState("");
  const [showCustom, setShowCustom] = useState(false);
  const pool = useMemo(() => {
    const mine = availableExercises(owned);
    // Show everything owned first, then the rest of the library (people can borrow equipment).
    const rest = LIBRARY.filter((e) => !mine.includes(e));
    return [...custom, ...mine, ...rest];
  }, [owned, custom]);
  const results = useMemo(() => {
    return searchExercises(pool, q);
  }, [q, pool]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background" role="dialog" aria-modal="true" aria-label={t("onboarding.routine.addExercise")}>
      <div className="pt-safe px-safe flex items-center gap-2 border-b border-border pb-3">
        <div className="relative flex-1">
          <Search aria-hidden className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <Input autoFocus placeholder={t("onboarding.routine.search")} value={q} onChange={(e) => setQ(e.target.value)} className="pl-11" />
        </div>
        <Button variant="ghost" size="icon" aria-label={t("common.cancel")} onClick={onClose}>
          <X aria-hidden className="h-6 w-6" />
        </Button>
      </div>
      <div className="px-safe pb-safe flex-1 overflow-y-auto py-2">
        {showCustom ? (
          <CustomExerciseForm
            initialName={q}
            onCancel={() => setShowCustom(false)}
            onCreated={(e) => {
              onCreated(e);
              onPick(e);
            }}
          />
        ) : (
          <>
            {results.length === 0 && <p className="py-4 text-sm text-muted-foreground">{t("onboarding.routine.noMatch")}</p>}
            <ul className="flex flex-col">
              {results.map((e) => (
                <li key={e.id}>
                  <button type="button" onClick={() => onPick(e)} className="flex w-full flex-col items-start gap-0.5 border-b border-border py-3 text-left">
                    <span className="font-medium">{e.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {(Object.entries(e.muscles) as [Muscle, number][])
                        .filter(([, w]) => w === 1)
                        .map(([m]) => t(`muscles.${m}`))
                        .join(", ")}
                      {e.id.startsWith("custom:") ? ` · ${t("onboarding.routine.custom")}` : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <Button variant="outline" block className="mt-4" onClick={() => setShowCustom(true)}>
              <Plus aria-hidden className="h-5 w-5" />
              {t("onboarding.routine.custom")}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function CustomExerciseForm({ initialName, onCancel, onCreated }: { initialName: string; onCancel: () => void; onCreated: (e: Exercise) => void }) {
  const [name, setName] = useState(initialName);
  const [primary, setPrimary] = useState<Muscle | null>(null);
  const [secondary, setSecondary] = useState<Muscle[]>([]);
  const [compound, setCompound] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-col gap-5 py-3">
      <h2 className="text-lg font-semibold">{t("onboarding.routine.custom")}</h2>
      <div>
        <Label htmlFor="custom-name">{t("onboarding.routine.customName")}</Label>
        <Input id="custom-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      </div>
      <Field label={t("onboarding.routine.customPrimary")}>
        <div className="flex flex-wrap gap-2">
          {PLANNED_MUSCLES.map((m) => (
            <Chip key={m} selected={primary === m} onClick={() => setPrimary(m)}>
              {t(`muscles.${m}`)}
            </Chip>
          ))}
        </div>
      </Field>
      <Field label={t("onboarding.routine.customSecondary")}>
        <MultiChips options={MUSCLES.filter((m) => m !== primary)} value={secondary} max={3} onChange={setSecondary} label={(m) => t(`muscles.${m}`)} />
      </Field>
      <Toggle label={t("onboarding.routine.customCompound")} checked={compound} onChange={setCompound} />
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      <div className="flex gap-2">
        <Button variant="outline" className="flex-1" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button
          className={cn("flex-1")}
          disabled={busy || !primary || name.trim().length < 2}
          onClick={async () => {
            if (!primary) return;
            setBusy(true);
            setErr(null);
            const r = await createCustomExercise({ name, primary, secondary, compound, equipmentId: null });
            setBusy(false);
            if (r.ok) onCreated(r.exercise);
            else setErr(t("common.errorGeneric"));
          }}
        >
          {t("onboarding.routine.createCustom")}
        </Button>
      </div>
    </div>
  );
}
