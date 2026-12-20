"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Info,
  Trophy,
  X,
  Flame,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Stepper } from "@/components/ui/choice";
import { UID_KEY } from "@/components/offline/offline-sync";
import { addDays } from "@/engine/calendar";
import { db, type LocalSet, type LocalWorkout } from "@/lib/offline/db";
import { enqueue, flush } from "@/lib/offline/outbox";
import {
  displayToKg,
  effectiveExercise,
  finishWorkout,
  newWorkout,
  suggest,
  toSyncSet,
  toSyncWorkout,
} from "@/lib/logger-logic";
import type { Pack, PackExercise, PackItem } from "@/lib/pack-types";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import { ADDED_WEIGHT } from "@/engine/loadspec";
import { LoadInput } from "./load-input";
import { RestTimer, unlockAudio } from "./rest-timer";
import { ExerciseSheet } from "./exercise-sheet";

type State =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "ready"; pack: Pack; workout: LocalWorkout }
  | { kind: "done"; workout: LocalWorkout; synced: boolean };

const uuid = () => crypto.randomUUID();
/** Wall-clock time for event handlers (kept out of render). */
const nowMs = () => Date.now();

export function Logger() {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    (async () => {
      const uid = localStorage.getItem(UID_KEY);
      const pack = uid ? await db().packs.get(uid) : undefined;
      if (!uid || !pack) return setState({ kind: "missing" });
      const today = new Date();
      // Tidy up: finished workouts older than two weeks have long been synced.
      const cutoff = addDays(today.toISOString().slice(0, 10), -14);
      await db()
        .workouts.where("localDate")
        .below(cutoff)
        .filter((w) => w.status === "finished")
        .delete();

      let w = await db()
        .workouts.where("userId")
        .equals(uid)
        .filter((x) => x.status === "active")
        .first();
      if (!w) {
        const sessionId = new URLSearchParams(window.location.search).get(
          "session",
        );
        const session = pack.sessions.find((s) => s.id === sessionId);
        if (!session) return setState({ kind: "missing" });
        w = newWorkout(pack, session, today, uuid());
        await db().workouts.put(w);
        await enqueue({
          userId: uid,
          kind: "workout",
          payload: toSyncWorkout(w),
        });
      }
      setState({ kind: "ready", pack, workout: w });
    })().catch(() => setState({ kind: "missing" }));
  }, []);

  if (state.kind === "loading")
    return <div className="flex-1" aria-busy="true" />;
  if (state.kind === "missing")
    return (
      <div className="pt-safe px-safe mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-4 p-6 text-center">
        <p>{t("log.noData")}</p>
        <a href="/today" className="font-semibold text-accent-text underline">
          {t("log.goToday")}
        </a>
      </div>
    );
  if (state.kind === "done")
    return <Summary workout={state.workout} synced={state.synced} />;
  return (
    <ActiveWorkout
      pack={state.pack}
      initial={state.workout}
      onFinished={(workout, synced) =>
        setState({ kind: "done", workout, synced })
      }
    />
  );
}

function ActiveWorkout({
  pack,
  initial,
  onFinished,
}: {
  pack: Pack;
  initial: LocalWorkout;
  onFinished: (w: LocalWorkout, synced: boolean) => void;
}) {
  const [w, setW] = useState(initial);
  const [sheet, setSheet] = useState(false);
  const [confirm, setConfirm] = useState<null | "finish" | "discard">(null);
  const session = pack.sessions.find((s) => s.id === w.sessionId);
  const items = useMemo(() => session?.items ?? [], [session]);
  const index = Math.min(w.currentItem, Math.max(0, items.length - 1));
  const item = items[index];
  const ex = item ? effectiveExercise(pack, w, index, item) : undefined;

  // Save to the phone first, then show it: anything on screen survives the app being closed.
  const save = useCallback(async (next: LocalWorkout) => {
    await db().workouts.put(next);
    setW(next);
  }, []);

  if (!session || !item || !ex) {
    return (
      <div className="p-6">
        <a href="/today" className="font-semibold text-accent-text underline">
          {t("log.goToday")}
        </a>
      </div>
    );
  }

  const sug = suggest(pack, w, item, ex);
  const done = w.sets.filter((s) => s.itemIndex === index);

  const logSet = async (
    load: number | null,
    reps: number,
    rir: number | null,
  ) => {
    unlockAudio();
    const s: LocalSet = {
      id: uuid(),
      itemIndex: index,
      exerciseId: ex.id,
      swappedFrom: ex.id !== item.exerciseId ? item.exerciseId : null,
      setIndex: done.length,
      load,
      loadKg: displayToKg(load, ex),
      reps,
      rir,
      loggedAt: new Date().toISOString(),
    };
    const next = {
      ...w,
      sets: [...w.sets, s],
      restEndsAt: nowMs() + item.restS * 1000,
      restTotalS: item.restS,
    };
    await save(next);
    await enqueue({
      userId: w.userId,
      kind: "set",
      payload: toSyncSet(next, s),
    });
  };

  const removeSet = async (id: string) => {
    const remaining = w.sets.filter((s) => s.id !== id);
    // Renumber this exercise's sets so they stay 0, 1, 2…
    let i = 0;
    const renumbered = remaining.map((s) =>
      s.itemIndex === index ? { ...s, setIndex: i++ } : s,
    );
    const next = { ...w, sets: renumbered };
    await save(next);
    await enqueue([
      { userId: w.userId, kind: "deleteSet", payload: { id } },
      ...renumbered
        .filter((s) => s.itemIndex === index)
        .map((s) => ({
          userId: w.userId,
          kind: "set" as const,
          payload: toSyncSet(next, s),
        })),
    ]);
  };

  const go = (i: number) =>
    save({ ...w, currentItem: Math.max(0, Math.min(items.length - 1, i)) });

  const finish = async () => {
    const { workout, pack: nextPack } = finishWorkout(pack, w, new Date());
    await db().workouts.put(workout);
    await db().packs.put(nextPack);
    await enqueue({
      userId: w.userId,
      kind: "workout",
      payload: toSyncWorkout(workout),
    });
    const r = navigator.onLine ? await flush() : { status: "offline" as const };
    onFinished(workout, r.status === "synced" || r.status === "empty");
  };

  const discard = async () => {
    await db().workouts.delete(w.id);
    await enqueue({
      userId: w.userId,
      kind: "deleteWorkout",
      payload: { id: w.id },
    });
    // A full page load on purpose: it works from the offline cache, client navigation does not.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/today");
  };

  const loadLabel =
    ex.load && ADDED_WEIGHT.has(ex.load.equipmentId)
      ? t("log.loadAdded")
      : ex.load?.loadMode === "per_arm"
        ? t("log.loadPerArm")
        : ex.load?.loadMode === "per_dumbbell"
          ? t("log.loadPerDumbbell")
          : t("log.load");
  const rirText =
    sug.rir.min === sug.rir.max
      ? String(sug.rir.min)
      : `${sug.rir.min}–${sug.rir.max}`;

  return (
    <div className="flex flex-1 flex-col">
      <header className="pt-safe px-safe sticky top-0 z-10 border-b border-border bg-background/95 pb-3 backdrop-blur">
        <div className="mx-auto flex max-w-lg items-center gap-2 pt-1">
          <a
            href="/today"
            aria-label={t("log.close")}
            className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full active:bg-accent-soft"
          >
            <X aria-hidden className="h-6 w-6" />
          </a>
          <div className="flex-1">
            <p className="font-semibold">{w.sessionName}</p>
            <p className="num text-xs text-muted-foreground">
              {t("log.of", { i: index + 1, n: items.length })}
            </p>
          </div>
          <div className="flex gap-1" aria-hidden>
            {items.map((_, i) => {
              const n = w.sets.filter((s) => s.itemIndex === i).length;
              return (
                <span
                  key={i}
                  className={cn(
                    "h-2 w-2 rounded-full",
                    i === index
                      ? "bg-accent"
                      : n
                        ? "bg-accent/40"
                        : "bg-border",
                  )}
                />
              );
            })}
          </div>
        </div>
      </header>

      <main className="px-safe mx-auto flex w-full max-w-lg flex-1 flex-col gap-4 py-4 pb-40">
        <section className="flex flex-col gap-1">
          <div className="flex items-start gap-2">
            <h1 className="flex-1 text-2xl font-bold tracking-tight">
              {ex.name}
            </h1>
            <button
              type="button"
              onClick={() => setSheet(true)}
              className="flex h-10 items-center gap-1 rounded-xl bg-accent-soft px-3 text-sm font-semibold"
            >
              <Info aria-hidden className="h-4 w-4" /> {t("log.details")}
            </button>
          </div>
          {ex.id !== item.exerciseId && (
            <p className="text-xs text-muted-foreground">
              {t("log.swappedFrom", {
                name: pack.exercises[item.exerciseId]?.name ?? item.exerciseId,
              })}
            </p>
          )}
          <p className="num text-muted-foreground">
            {ex.timed
              ? t("log.targetTimed", {
                  sets: sug.sets,
                  repMin: item.repMin,
                  repMax: item.repMax,
                })
              : t("log.target", {
                  sets: sug.sets,
                  repMin: item.repMin,
                  repMax: item.repMax,
                  rir: rirText,
                })}
            {ex.perSide ? ` (${t("log.perSide")})` : ""}
          </p>
          {ex.neverToFailure && (
            <p className="text-xs text-muted-foreground">
              {t("log.neverToFailure")}
            </p>
          )}
        </section>

        <Card className="flex flex-col gap-2 p-4">
          <p className="text-sm font-semibold">{t("log.lastTime")}</p>
          {sug.last ? (
            <p className="num text-sm text-muted-foreground">
              {sug.last.sets
                .map(
                  (s) =>
                    `${s.load !== null ? `${s.load} ${ex.load?.unit ?? ""} × ` : ""}${s.reps}${ex.timed ? " s" : ""}${s.rir !== null ? ` @${s.rir}` : ""}`,
                )
                .join(" · ")}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {item.startLoad !== null && ex.id === item.exerciseId ? t("log.fromRoutine") : ex.timed
                  ? t("log.firstTimeTimed")
                  : t("log.firstTime", { rir: sug.rir.max })}
            </p>
          )}
          {sug.load !== null && (
            <p className="text-sm">
              <span className="font-semibold">
                {t("log.suggested")}: {sug.load} {ex.load?.unit}
              </span>
              {sug.decision === "increase"
                ? ` · ${t("log.increase")}`
                : sug.decision === "hold"
                  ? ` · ${t("log.hold", { repMax: item.repMax })}`
                  : ""}
            </p>
          )}
        </Card>

        {done.length > 0 && (
          <ol className="flex flex-col gap-2" aria-label={t("log.sets")}>
            {done.map((s) => (
              <li
                key={s.id}
                className="flex items-center gap-3 rounded-2xl bg-card px-4 py-3 shadow-sm"
              >
                <Check aria-hidden className="h-5 w-5 text-accent-text" />
                <span className="text-sm text-muted-foreground">
                  {t("log.setDone", { n: s.setIndex + 1 })}
                </span>
                <span className="num flex-1 font-semibold">
                  {s.load !== null ? `${s.load} ${ex.load?.unit ?? ""} × ` : ""}
                  {s.reps}
                  {ex.timed ? " s" : ""}
                  {s.rir !== null ? ` · RIR ${s.rir}` : ""}
                </span>
                <button
                  type="button"
                  aria-label={t("log.removeSet", { n: s.setIndex + 1 })}
                  onClick={() => removeSet(s.id)}
                  className="flex h-9 w-9 items-center justify-center rounded-full active:bg-accent-soft"
                >
                  <X aria-hidden className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ol>
        )}

        {w.restEndsAt && w.restTotalS ? (
          <RestTimer
            endsAt={w.restEndsAt}
            totalS={w.restTotalS}
            onAdd={() =>
              save({
                ...w,
                restEndsAt: Math.max(nowMs(), w.restEndsAt!) + 30_000,
                restTotalS: w.restTotalS! + 30,
              })
            }
            onSkip={() => save({ ...w, restEndsAt: null, restTotalS: null })}
          />
        ) : null}

        <SetEntry
          key={`${index}-${ex.id}-${done.length}`}
          ex={ex}
          item={item}
          done={done}
          suggestion={sug}
          loadLabel={loadLabel}
          onLog={logSet}
          setNumber={done.length + 1}
        />

        <div className="flex gap-3">
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => go(index - 1)}
            disabled={index === 0}
          >
            <ChevronLeft aria-hidden className="h-5 w-5" /> {t("log.prev")}
          </Button>
          {index < items.length - 1 ? (
            <Button
              variant={done.length >= sug.sets ? "primary" : "outline"}
              className="flex-1"
              onClick={() => go(index + 1)}
            >
              {t("log.next")} <ChevronRight aria-hidden className="h-5 w-5" />
            </Button>
          ) : null}
        </div>

        {confirm === "finish" ? (
          <Card className="flex flex-col gap-3 p-4">
            <p className="text-sm">{t("log.finishConfirm")}</p>
            <div className="flex gap-3">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setConfirm(null)}
              >
                {t("common.cancel")}
              </Button>
              <Button className="flex-1" onClick={finish}>
                {t("log.finish")}
              </Button>
            </div>
          </Card>
        ) : (
          <Button
            variant={index === items.length - 1 ? "primary" : "secondary"}
            size="lg"
            block
            onClick={() => {
              const allDone = items.every(
                (it, i) =>
                  w.sets.filter((s) => s.itemIndex === i).length >=
                    it.setsByPhase[0] && w.sets.some((s) => s.itemIndex === i),
              );
              if (allDone) void finish();
              else setConfirm("finish");
            }}
            disabled={w.sets.length === 0}
          >
            {t("log.finish")}
          </Button>
        )}

        {confirm === "discard" ? (
          <Card className="flex flex-col gap-3 p-4">
            <p className="text-sm">{t("log.discardConfirm")}</p>
            <div className="flex gap-3">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setConfirm(null)}
              >
                {t("common.cancel")}
              </Button>
              <Button variant="danger" className="flex-1" onClick={discard}>
                {t("log.discard")}
              </Button>
            </div>
          </Card>
        ) : (
          <button
            type="button"
            onClick={() => setConfirm("discard")}
            className="self-center py-2 text-sm text-muted-foreground underline"
          >
            {t("log.discard")}
          </button>
        )}
      </main>

      {sheet && (
        <ExerciseSheet
          ex={ex}
          swaps={[item.exerciseId, ...item.swaps]
            .filter((id) => id !== ex.id)
            .map((id) => pack.exercises[id])
            .filter((x): x is PackExercise => !!x)}
          onSwap={(id) => {
            setSheet(false);
            const swaps = { ...w.swaps };
            if (id === item.exerciseId) delete swaps[index];
            else swaps[index] = id;
            void save({ ...w, swaps });
          }}
          onClose={() => setSheet(false)}
        />
      )}
    </div>
  );
}

function SetEntry({
  ex,
  item,
  done,
  suggestion,
  loadLabel,
  onLog,
  setNumber,
}: {
  ex: PackExercise;
  item: PackItem;
  done: LocalSet[];
  suggestion: ReturnType<typeof suggest>;
  loadLabel: string;
  onLog: (load: number | null, reps: number, rir: number | null) => void;
  setNumber: number;
}) {
  const prev = done[done.length - 1];
  const lastTime =
    suggestion.last?.sets[done.length] ?? suggestion.last?.sets[0];
  const [load, setLoad] = useState<number | null>(
    prev?.load ?? suggestion.load,
  );
  const [reps, setReps] = useState<number>(
    prev?.reps ?? lastTime?.reps ?? item.repMin,
  );
  const [rir, setRir] = useState<number>(prev?.rir ?? suggestion.rir.min);
  return (
    <Card className="flex flex-col gap-4 p-4">
      {ex.load && load !== null && (
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold">{loadLabel}</p>
          <LoadInput
            value={load}
            onChange={setLoad}
            spec={ex.load}
            unit={ex.load.unit}
            label={loadLabel}
          />
        </div>
      )}
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">
          {ex.timed ? t("log.seconds") : t("log.reps")}
        </p>
        <Stepper
          value={reps}
          onChange={setReps}
          step={ex.timed ? 5 : 1}
          min={0}
          max={ex.timed ? 180 : 100}
          label={ex.timed ? t("log.seconds") : t("log.reps")}
        />
      </div>
      {!ex.timed && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold">{t("log.rir")}</p>
          <div
            className="flex gap-2"
            role="radiogroup"
            aria-label={t("log.rir")}
          >
            {[0, 1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rir === n}
                onClick={() => setRir(n)}
                className={cn(
                  "num h-12 flex-1 rounded-xl text-lg font-semibold",
                  rir === n
                    ? "bg-accent text-accent-foreground"
                    : "bg-accent-soft",
                )}
              >
                {n}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{t("log.rirHelp")}</p>
        </div>
      )}
      <Button
        size="lg"
        block
        onClick={() =>
          onLog(ex.load ? load : null, reps, ex.timed ? null : rir)
        }
        disabled={reps <= 0}
      >
        {t("log.logSet", { n: setNumber })}
      </Button>
    </Card>
  );
}

function Summary({
  workout,
  synced,
}: {
  workout: LocalWorkout;
  synced: boolean;
}) {
  const s = workout.summary!;
  const mins = Math.round(s.durationS / 60);
  return (
    <div className="pt-safe px-safe mx-auto flex w-full max-w-lg flex-1 flex-col gap-4 py-6">
      <h1 className="animate-fade-up text-3xl font-bold tracking-tight">
        {t("log.summaryTitle")}
      </h1>
      <p className="text-muted-foreground">{workout.sessionName}</p>
      <div className="grid grid-cols-3 gap-3">
        <Stat label={t("log.duration")} value={`${mins} ${t("common.min")}`} />
        <Stat
          label={t("log.volume")}
          value={`${Math.round(s.volume).toLocaleString("en")} ${s.volumeUnit}`}
        />
        <Stat label={t("log.sets")} value={String(s.setCount)} />
      </div>
      {s.prs.length > 0 && (
        <Card className="flex flex-col gap-2">
          <p className="flex items-center gap-2 font-semibold">
            <Trophy aria-hidden className="h-5 w-5 text-accent-text" />{" "}
            {t("log.prs")}
          </p>
          <ul className="flex flex-col gap-1 text-sm">
            {s.prs.map((p) => (
              <li key={`${p.exerciseId}-${p.kind}`}>
                {p.kind === "e1rm" && p.load !== null
                  ? t("log.prE1rm", {
                      name: p.name,
                      load: p.load,
                      unit: p.unit ?? "kg",
                      reps: p.reps,
                    })
                  : t("log.prReps", { name: p.name, reps: p.reps })}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {s.streak > 0 && (
        <Card className="flex items-center gap-3">
          <Flame aria-hidden className="h-6 w-6 text-accent-text" />
          <p>
            {s.streak === 1
              ? t("log.streakOne")
              : t("log.streak", { n: s.streak })}
          </p>
        </Card>
      )}
      <p role="status" className="text-sm text-muted-foreground">
        {synced ? t("log.synced") : t("log.savedOffline")}
      </p>
      <a
        href="/today"
        className="inline-flex h-14 items-center justify-center rounded-2xl bg-accent text-lg font-semibold text-accent-foreground"
      >
        {t("log.done")}
      </a>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-card p-3 shadow-sm">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="num text-xl font-bold">{value}</p>
    </div>
  );
}
