"use client";

import { useState, useTransition } from "react";
import { HandHeart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { nudgePartner } from "@/app/(app)/partner/actions";

type Shown = "idle" | "sent" | "already" | "muted" | "error";

/** Once a day: a friendly push to the partner. */
export function NudgeButton({ partnerName, available }: { partnerName: string; available: boolean }) {
  const [shown, setShown] = useState<Shown>(available ? "idle" : "already");
  const [pending, startTransition] = useTransition();
  const done = shown !== "idle" && shown !== "error";
  const message =
    shown === "sent"
      ? t("partner.nudgeSent", { name: partnerName })
      : shown === "already"
        ? t("partner.nudgeAlready", { name: partnerName })
        : shown === "muted"
          ? t("partner.nudgeMuted", { name: partnerName })
          : shown === "error"
            ? t("partner.errors.generic")
            : t("partner.nudgeHint");
  return (
    <div className="flex flex-col gap-2" data-testid="nudge" data-state={shown}>
      <Button
        variant="secondary"
        block
        disabled={pending || done}
        onClick={() =>
          startTransition(async () => {
            const r = await nudgePartner();
            if (!r.ok || !r.value || r.value === "unpaired" || r.value === "push_off") return setShown("error");
            setShown(r.value);
          })
        }
      >
        <HandHeart aria-hidden className="h-5 w-5" />
        {t("partner.nudge", { name: partnerName })}
      </Button>
      <p role="status" className="text-center text-xs text-muted-foreground">
        {message}
      </p>
    </div>
  );
}
