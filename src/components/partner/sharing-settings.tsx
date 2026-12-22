"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/choice";
import type { MessageKey } from "@/i18n";
import { t } from "@/i18n";
import type { ShareKey, ShareSettings } from "@/lib/partner";
import { leavePair, saveSharing } from "@/app/(app)/partner/actions";

const KEYS: ShareKey[] = ["workouts", "prs", "streaks", "checkin_done", "nutrition_adherence", "body_weight", "photos"];

export function SharingSettings({ initial }: { initial: ShareSettings }) {
  const [values, setValues] = useState(initial);
  const [, startTransition] = useTransition();
  return (
    <div className="flex flex-col">
      {KEYS.map((k) => (
        <Toggle
          key={k}
          label={t(`settings.shareKeys.${k}` as MessageKey)}
          checked={values[k]}
          onChange={(v) => {
            const before = values[k];
            setValues({ ...values, [k]: v });
            startTransition(async () => {
              const r = await saveSharing(k, v);
              if (!r.ok) setValues((cur) => ({ ...cur, [k]: before }));
            });
          }}
        />
      ))}
    </div>
  );
}

export function PairStatus({ partnerName }: { partnerName: string | null }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  if (!partnerName) {
    return (
      <>
        <p className="mb-3 text-sm text-muted-foreground">{t("settings.notPaired")}</p>
        <Button asChild variant="secondary" block>
          <Link href="/partner">{t("settings.goPair")}</Link>
        </Button>
      </>
    );
  }
  return (
    <>
      <p className="mb-3 text-sm text-muted-foreground">{t("settings.pairedWith", { name: partnerName })}</p>
      {confirming && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {t("settings.leaveConfirm", { name: partnerName })}
        </p>
      )}
      <Button
        variant="outline"
        block
        disabled={pending}
        onClick={() => {
          if (!confirming) return setConfirming(true);
          startTransition(async () => {
            await leavePair();
            setConfirming(false);
            router.refresh();
          });
        }}
      >
        {t("settings.leave")}
      </Button>
    </>
  );
}
