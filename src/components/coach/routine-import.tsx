"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClipboardPaste, Plus, Sparkles, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardText, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { importProblems, type ParsedDay } from "@/engine/routine-text";
import { t, type MessageKey } from "@/i18n";
import { cn } from "@/lib/utils";
import { readRoutine, saveRoutinePlan } from "@/app/(app)/plan/import/actions";

const WEEK = [1, 2, 3, 4, 5, 6, 0];
const select = "h-12 w-full rounded-2xl border border-border bg-card px-3 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-accent";

type Option = { id: string; name: string; timed: boolean };

const errorText = (code: string, max: number) => {
  const s = t(`routineImport.errors.${code}` as MessageKey, { max });
  return s.startsWith("routineImport.") ? t("routineImport.errors.error") : s;
};

function problemText(p: string) {
  const [code, day = "", ...rest] = p.split(":");
  return t(`routineImport.problems.${code}` as MessageKey, { day, text: rest.join(":") });
}

function NumberField({ value, onChange, label, testId }: { value: number; onChange: (v: number) => void; label: string; testId: string }) {
  const [text, setText] = useState(String(value));
  return (
    <div className="flex-1">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Input
        inputMode="numeric"
        value={text}
        aria-label={label}
        data-testid={testId}
        className="h-11 px-3"
        onChange={(e) => {
          const raw = e.target.value;
          if (!/^\d{0,3}$/.test(raw)) return;
          setText(raw);
          onChange(raw === "" ? 0 : Number(raw));
        }}
      />
    </div>
  );
}

export function RoutineImport({ options, today, maxCoachReads }: { options: Option[]; today: string; maxCoachReads: number }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [days, setDays] = useState<ParsedDay[] | null>(null);
  const [by, setBy] = useState<"app" | "coach">("app");
  const [startDate, setStartDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Editing a line counts as checking it, so its Check mark goes.
  // Bump to re-mount the number fields after a new reading.
  const [round, setRound] = useState(0);
  const byId = useMemo(() => new Map(options.map((o) => [o.id, o])), [options]);
  const problems = days ? importProblems(days) : [];

  const read = (coach: boolean) =>
    start(async () => {
      setError(null);
      const r = await readRoutine({ text, coach });
      if (!r.ok) return setError(errorText(r.error, maxCoachReads));
      setDays(r.days);
      setBy(r.by);
      setRound((n) => n + 1);
    });

  const edit = (di: number, f: (d: ParsedDay) => ParsedDay) => setDays((ds) => ds && ds.map((d, i) => (i === di ? f(d) : d)));
  const editEx = (di: number, ei: number, patch: Partial<ParsedDay["exercises"][number]>) =>
    edit(di, (d) => ({ ...d, exercises: d.exercises.map((e, j) => (j === ei ? { ...e, match: e.exerciseId ? ("name" as const) : e.match, ...patch, unsure: false } : e)) }));

  const save = () =>
    start(async () => {
      setError(null);
      const r = await saveRoutinePlan({
        startDate,
        days: days!.map((d) => ({
          name: d.name,
          weekday: d.weekday,
          exercises: d.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets, repMin: e.repMin, repMax: e.repMax })),
        })),
      });
      if (!r.ok) return setError(errorText(r.error, maxCoachReads));
      router.push("/plan");
      router.refresh();
    });

  if (!days) {
    return (
      <div className="flex flex-col gap-4" data-testid="import-paste">
        <Card className="animate-fade-up">
          <CardText>{t("routineImport.intro")}</CardText>
          <CardText className="mt-2 text-sm text-muted-foreground">{t("routineImport.hint")}</CardText>
        </Card>
        <div>
          <Label htmlFor="routine-text">{t("routineImport.textLabel")}</Label>
          <textarea
            id="routine-text"
            data-testid="import-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("routineImport.placeholder")}
            rows={12}
            className="w-full rounded-2xl border border-border bg-card p-4 text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        <Button block onClick={() => read(false)} disabled={pending || !text.trim()} data-testid="import-read">
          <ClipboardPaste aria-hidden className="h-5 w-5" />
          {pending ? t("routineImport.reading") : t("routineImport.read")}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" data-testid="import-check">
      <Card className="animate-fade-up">
        <CardText data-testid="import-by">{by === "app" ? t("routineImport.readByApp") : t("routineImport.readByCoach")}</CardText>
      </Card>

      {days.map((d, di) => (
        <Card key={`${round}-${di}`} className="flex flex-col gap-3" data-testid="import-day">
          <div className="flex gap-2">
            <div className="flex-1">
              <Label className="text-xs text-muted-foreground">{t("routineImport.dayName")}</Label>
              <Input value={d.name} maxLength={30} className="h-11 px-3" onChange={(e) => edit(di, (x) => ({ ...x, name: e.target.value }))} data-testid="import-day-name" />
            </div>
            <div className="w-32">
              <Label className="text-xs text-muted-foreground">{t("routineImport.weekday")}</Label>
              <select
                className={cn(select, "h-11")}
                value={d.weekday ?? ""}
                data-testid="import-weekday"
                onChange={(e) => edit(di, (x) => ({ ...x, weekday: e.target.value === "" ? null : Number(e.target.value) }))}
              >
                <option value="">{t("routineImport.pickWeekday")}</option>
                {WEEK.map((w) => (
                  <option key={w} value={w}>
                    {t(`weekdays.short.${w}` as MessageKey)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <ul className="flex flex-col gap-3">
            {d.exercises.map((e, ei) => {
              const opt = e.exerciseId ? byId.get(e.exerciseId) : undefined;
              const flag = e.match === "guess" || e.match === "coach" || e.match === "none" || e.unsure;
              return (
                <li key={ei} className={cn("flex flex-col gap-2 rounded-2xl border p-3", flag ? "border-amber-400" : "border-border")} data-testid="import-exercise">
                  <div className="flex items-start gap-2">
                    <select
                      className={cn(select, "flex-1")}
                      value={e.exerciseId ?? ""}
                      data-testid="import-exercise-select"
                      aria-label={t("routineImport.pickExercise")}
                      onChange={(ev) => editEx(di, ei, { exerciseId: ev.target.value || null, match: ev.target.value ? "name" : "none" })}
                    >
                      <option value="">{t("routineImport.pickExercise")}</option>
                      {options.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="flex h-12 w-10 items-center justify-center text-muted-foreground"
                      aria-label={t("routineImport.remove", { name: opt?.name ?? e.text })}
                      onClick={() => edit(di, (x) => ({ ...x, exercises: x.exercises.filter((_, j) => j !== ei) }))}
                    >
                      <X aria-hidden className="h-5 w-5" />
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {flag && <span className="mr-2 rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-900">{t("routineImport.check")}</span>}
                    {t("routineImport.asWritten", { text: e.text })}
                  </p>
                  <div className="flex gap-2">
                    <NumberField label={t("routineImport.sets")} value={e.sets} onChange={(v) => editEx(di, ei, { sets: v })} testId="import-sets" />
                    <NumberField label={t("routineImport.repMin")} value={e.repMin} onChange={(v) => editEx(di, ei, { repMin: v })} testId="import-repmin" />
                    <NumberField
                      label={`${t("routineImport.repMax")}${opt?.timed ? ` (${t("routineImport.seconds")})` : ""}`}
                      value={e.repMax}
                      onChange={(v) => editEx(di, ei, { repMax: v })}
                      testId="import-repmax"
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="flex justify-between">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => edit(di, (x) => ({ ...x, exercises: [...x.exercises, { text: "", exerciseId: null, match: "none", sets: 3, repMin: 8, repMax: 12 }] }))}
            >
              <Plus aria-hidden className="h-4 w-4" />
              {t("routineImport.pickExercise")}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setDays((ds) => ds && ds.filter((_, i) => i !== di))}>
              <Trash2 aria-hidden className="h-4 w-4" />
              {t("routineImport.removeDay")}
            </Button>
          </div>
        </Card>
      ))}

      {problems.length > 0 && (
        <Card className="border-amber-400" data-testid="import-problems">
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
            {problems.map((p) => (
              <li key={p}>{problemText(p)}</li>
            ))}
          </ul>
          {by === "app" && (
            <>
              <CardText className="mt-3 text-sm text-muted-foreground">{t("routineImport.askCoachHint", { max: maxCoachReads })}</CardText>
              <Button variant="secondary" block className="mt-2" disabled={pending} onClick={() => read(true)} data-testid="import-ask-coach">
                <Sparkles aria-hidden className="h-5 w-5" />
                {pending ? t("routineImport.reading") : t("routineImport.askCoach")}
              </Button>
            </>
          )}
        </Card>
      )}

      <Card className="flex flex-col gap-2">
        <CardTitle className="text-base">{t("routineImport.startLabel")}</CardTitle>
        <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} data-testid="import-start" />
        <CardText className="text-sm text-muted-foreground">{t("routineImport.startHint")}</CardText>
      </Card>

      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      <Button block onClick={save} disabled={pending || problems.length > 0 || !startDate} data-testid="import-save">
        {pending ? t("routineImport.saving") : t("routineImport.save")}
      </Button>
      <Button variant="ghost" block onClick={() => { setDays(null); setError(null); }}>
        {t("routineImport.startOver")}
      </Button>
      <p className="text-center text-xs text-muted-foreground">{t("coach.notMedical")}</p>
    </div>
  );
}
