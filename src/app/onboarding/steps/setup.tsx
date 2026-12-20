"use client";

import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Chip, Field, MultiChips, OptionList, Toggle } from "@/components/ui/choice";
import { DEFAULT_SELECTION, defaultsIn, EQUIPMENT, EQUIPMENT_BY_ID, type EquipmentDef, type SetupKind, type WeightUnit } from "@/data/equipment";
import { preferredUnit } from "@/engine/loadspec";
import { convertItem } from "@/lib/equipment-units";
import {
  SETUP_KINDS,
  SPEEDIANCE_MODELS,
  SPEEDIANCE_MODES,
  stepFromReadings,
  type EquipmentItem,
  type SetupInput,
} from "@/lib/onboarding-schemas";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import { StepShell } from "../step-shell";
import { saveSetup } from "../actions";
import { useSave, type StepProps } from "../use-save";

const SPEEDIANCE = "speediance_gym_monster";
type Speediance = NonNullable<SetupInput["speediance"]>;

export interface SetupDraft {
  kind: SetupKind | null;
  equipment: EquipmentItem[];
  speediance: Speediance | null;
}

function defaultItem(def: EquipmentDef, unit: WeightUnit): EquipmentItem {
  // The Gym Monster keeps its own unit (asked separately); everything else follows your gym.
  const d = def.id === SPEEDIANCE ? def.defaults : def.defaults && defaultsIn(def, unit);
  return {
    equipmentId: def.id,
    unit: d?.unit ?? null,
    loadMode: d?.loadMode ?? null,
    minLoad: d?.min ?? null,
    step: d?.step ?? null,
    maxLoad: d?.max ?? null,
  };
}

function defaultsFor(kind: SetupKind, unit: WeightUnit): Record<string, EquipmentItem> {
  return Object.fromEntries(DEFAULT_SELECTION[kind].map((id) => [id, defaultItem(EQUIPMENT_BY_ID[id], unit)]));
}

export function SetupStep({ initial, onBack, onDone }: StepProps<SetupDraft>) {
  const [kind, setKind] = useState<SetupKind | null>(initial.kind);
  const [items, setItems] = useState<Record<string, EquipmentItem>>(() =>
    initial.kind ? Object.fromEntries(initial.equipment.map((e) => [e.equipmentId, e])) : {},
  );
  const [gymUnit, setGymUnit] = useState<WeightUnit>(() =>
    preferredUnit(initial.equipment.filter((e) => e.equipmentId !== SPEEDIANCE && EQUIPMENT_BY_ID[e.equipmentId]?.loaded)),
  );
  const [sp, setSp] = useState<Speediance>(
    initial.speediance ?? { model: "not_sure", footboardLock: true, modes: ["standard"], comfortableMaxPerArm: null },
  );
  const machine = items[SPEEDIANCE] ?? defaultItem(EQUIPMENT_BY_ID[SPEEDIANCE], "lb");
  const [afterTap, setAfterTap] = useState<string>(
    machine.minLoad !== null && machine.step !== null ? String(machine.minLoad + machine.step) : "",
  );
  const { pending, error, save } = useSave();

  function chooseKind(k: SetupKind) {
    setKind(k);
    // Keep what's already ticked if the kind didn't change; otherwise start from sensible defaults.
    if (k !== kind) setItems(k === initial.kind ? Object.fromEntries(initial.equipment.map((e) => [e.equipmentId, e])) : defaultsFor(k, gymUnit));
  }

  const visible = useMemo(() => (kind ? EQUIPMENT.filter((e) => e.setups.includes(kind) && e.id !== SPEEDIANCE) : []), [kind]);
  const groups = useMemo(() => {
    const g = new Map<EquipmentDef["group"], EquipmentDef[]>();
    for (const e of visible) g.set(e.group, [...(g.get(e.group) ?? []), e]);
    return [...g.entries()];
  }, [visible]);

  function toggle(def: EquipmentDef) {
    setItems((prev) => {
      const next = { ...prev };
      if (next[def.id]) delete next[def.id];
      else next[def.id] = defaultItem(def, gymUnit);
      return next;
    });
  }
  function chooseGymUnit(u: WeightUnit) {
    setGymUnit(u);
    setItems((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([id, item]) => [id, id === SPEEDIANCE ? item : convertItem(EQUIPMENT_BY_ID[id], item, u)]),
      ),
    );
  }
  function patch(id: string, p: Partial<EquipmentItem>) {
    setItems((prev) => ({ ...prev, [id]: { ...prev[id], ...p } }));
  }

  const derivedStep = machine.minLoad !== null && afterTap !== "" ? stepFromReadings(machine.minLoad, Number(afterTap)) : null;

  const payload: SetupInput | null = kind
    ? {
        kind,
        equipment: Object.values(
          kind === "home_speediance"
            ? { ...items, [SPEEDIANCE]: { ...machine, step: derivedStep ?? machine.step } }
            : Object.fromEntries(Object.entries(items).filter(([id]) => id !== SPEEDIANCE)),
        ),
        speediance: kind === "home_speediance" ? sp : null,
      }
    : null;
  const speedianceReady = kind !== "home_speediance" || (machine.unit && machine.loadMode && machine.minLoad !== null && derivedStep !== null);

  return (
    <StepShell
      step={5}
      title={t("onboarding.setup.title")}
      onBack={onBack}
      nextDisabled={!payload || !speedianceReady}
      pending={pending}
      error={error}
      onNext={() => payload && save(() => saveSetup(payload), onDone)}
    >
      <OptionList
        options={SETUP_KINDS}
        value={kind}
        onChange={chooseKind}
        label={(k) => t(`onboarding.setup.kinds.${k}`)}
        hints={(k) => t(`onboarding.setup.kindHints.${k}`)}
      />

      {kind === "home_speediance" && (
        <Card className="animate-fade-up flex flex-col gap-5">
          <h2 className="text-lg font-semibold">{t("onboarding.setup.speediance.title")}</h2>
          <Field label={t("onboarding.setup.speediance.model")}>
            <div className="flex flex-wrap gap-2">
              {SPEEDIANCE_MODELS.map((m) => (
                <Chip key={m} selected={sp.model === m} onClick={() => setSp({ ...sp, model: m })}>
                  {t(`onboarding.setup.speediance.models.${m}`)}
                </Chip>
              ))}
            </div>
          </Field>
          <Field label={t("onboarding.setup.speediance.unit")}>
            <div className="flex gap-2">
              {(["kg", "lb"] as const).map((u) => (
                <Chip key={u} selected={machine.unit === u} onClick={() => setItems({ ...items, [SPEEDIANCE]: { ...machine, unit: u } })}>
                  {t(`common.${u}`)}
                </Chip>
              ))}
            </div>
          </Field>
          <Field label={t("onboarding.setup.speediance.lowest")}>
            <NumberInput value={machine.minLoad} onChange={(v) => setItems({ ...items, [SPEEDIANCE]: { ...machine, minLoad: v } })} suffix={machine.unit ?? ""} />
          </Field>
          <Field
            label={t("onboarding.setup.speediance.afterTap")}
            hint={derivedStep !== null ? t("onboarding.setup.speediance.stepResult", { step: derivedStep, unit: machine.unit ?? "" }) : undefined}
          >
            <NumberInput value={afterTap === "" ? null : Number(afterTap)} onChange={(v) => setAfterTap(v === null ? "" : String(v))} suffix={machine.unit ?? ""} />
          </Field>
          <Field label={t("onboarding.setup.speediance.perArm")} hint={t("onboarding.setup.speediance.perArmHelp")}>
            <div className="flex gap-2">
              {(["per_arm", "total"] as const).map((m) => (
                <Chip key={m} selected={machine.loadMode === m} onClick={() => setItems({ ...items, [SPEEDIANCE]: { ...machine, loadMode: m } })}>
                  {t(`onboarding.setup.loadModes.${m}`)}
                </Chip>
              ))}
            </div>
          </Field>
          <Field label={t("onboarding.setup.speediance.comfortableMax")}>
            <NumberInput value={sp.comfortableMaxPerArm} onChange={(v) => setSp({ ...sp, comfortableMaxPerArm: v })} suffix={machine.unit ?? ""} />
          </Field>
          <Field label={t("onboarding.setup.speediance.machineMax")}>
            <NumberInput value={machine.maxLoad} onChange={(v) => setItems({ ...items, [SPEEDIANCE]: { ...machine, maxLoad: v } })} suffix={machine.unit ?? ""} />
          </Field>
          <Toggle label={t("onboarding.setup.speediance.footboard")} checked={sp.footboardLock} onChange={(footboardLock) => setSp({ ...sp, footboardLock })} />
          <Field label={t("onboarding.setup.speediance.modes")} hint={t("onboarding.setup.speediance.modesHint")}>
            <MultiChips options={SPEEDIANCE_MODES} value={sp.modes} onChange={(modes) => setSp({ ...sp, modes })} label={(m) => t(`onboarding.setup.speediance.modeOptions.${m}`)} />
          </Field>
        </Card>
      )}

      {kind && (
        <section className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold">
            {kind === "home_speediance" ? t("onboarding.setup.speediance.otherItems") : t("onboarding.setup.checklist")}
          </h2>
          <Field label={t("onboarding.setup.gymUnit")} hint={t("onboarding.setup.gymUnitHint")}>
            <div className="flex gap-2">
              {(["lb", "kg"] as const).map((u) => (
                <Chip key={u} selected={gymUnit === u} onClick={() => chooseGymUnit(u)}>
                  {t(`common.${u}`)}
                </Chip>
              ))}
            </div>
          </Field>
          {groups.map(([group, defs]) => (
            <div key={group} className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t(`onboarding.setup.groups.${group}`)}</span>
              {defs.map((def) => (
                <EquipmentRow key={def.id} def={def} item={items[def.id]} onToggle={() => toggle(def)} onPatch={(p) => patch(def.id, p)} />
              ))}
            </div>
          ))}
        </section>
      )}
    </StepShell>
  );
}

function EquipmentRow({
  def,
  item,
  onToggle,
  onPatch,
}: {
  def: EquipmentDef;
  item?: EquipmentItem;
  onToggle: () => void;
  onPatch: (p: Partial<EquipmentItem>) => void;
}) {
  const [open, setOpen] = useState(false);
  const checked = Boolean(item);
  return (
    <div className={cn("rounded-2xl border bg-card", checked ? "border-accent" : "border-border")}>
      <div className="flex min-h-14 items-center gap-3 px-4">
        <button type="button" role="checkbox" aria-checked={checked} onClick={onToggle} className="flex flex-1 items-center gap-3 py-3 text-left">
          <span
            className={cn(
              "flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 text-xs font-bold",
              checked ? "border-accent bg-accent text-accent-foreground" : "border-muted-foreground/50",
            )}
          >
            {checked ? "✓" : ""}
          </span>
          <span className="font-medium">{def.name}</span>
        </button>
        {checked && def.loaded && item && (
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="flex items-center gap-1 rounded-xl px-2 py-2 text-xs font-medium text-accent-text"
          >
            <span className="num">
              {item.minLoad ?? "–"} / +{item.step ?? "–"} {item.unit}
            </span>
            <ChevronDown aria-hidden className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
          </button>
        )}
      </div>
      {checked && def.loaded && item && open && (
        <div className="grid grid-cols-2 gap-3 border-t border-border p-4">
          <Field label={t("onboarding.setup.unit")}>
            <div className="flex gap-2">
              {(["kg", "lb"] as const).map((u) => (
                <Chip key={u} selected={item.unit === u} onClick={() => onPatch({ unit: u })}>
                  {t(`common.${u}`)}
                </Chip>
              ))}
            </div>
          </Field>
          <Field label={t("onboarding.setup.minLoad")}>
            <NumberInput value={item.minLoad} onChange={(v) => onPatch({ minLoad: v })} />
          </Field>
          <Field label={t("onboarding.setup.step")}>
            <NumberInput value={item.step} onChange={(v) => onPatch({ step: v })} />
          </Field>
          <Field label={`${t("onboarding.setup.maxLoad")} (${t("common.optional")})`}>
            <NumberInput value={item.maxLoad} onChange={(v) => onPatch({ maxLoad: v })} />
          </Field>
        </div>
      )}
    </div>
  );
}

export function NumberInput({ value, onChange, suffix }: { value: number | null; onChange: (v: number | null) => void; suffix?: string }) {
  const [text, setText] = useState(value === null ? "" : String(value));
  return (
    <div className="relative">
      <Input
        inputMode="decimal"
        value={text}
        onChange={(e) => {
          const raw = e.target.value.replace(",", ".");
          if (!/^\d*\.?\d*$/.test(raw)) return;
          setText(raw);
          onChange(raw === "" || raw === "." ? null : Number(raw));
        }}
        className={suffix ? "pr-12" : undefined}
      />
      {suffix && <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm text-muted-foreground">{suffix}</span>}
    </div>
  );
}
