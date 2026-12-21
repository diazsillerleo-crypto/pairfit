"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardText, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import type { MessageKey } from "@/i18n";
import { t } from "@/i18n";
import { createInvite, redeemInvite } from "@/app/(app)/partner/actions";

const errorText = (code: string) => t(`partner.errors.${code}` as MessageKey);

export function PairSetup({ pendingUntil, timeZone }: { pendingUntil: string | null; timeZone: string }) {
  const router = useRouter();
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [entry, setEntry] = useState("");
  const [makeError, setMakeError] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [making, startMaking] = useTransition();
  const [joining, startJoining] = useTransition();

  const make = () =>
    startMaking(async () => {
      setMakeError(null);
      const r = await createInvite();
      if (r.ok && r.value) setCode(r.value);
      else if (!r.ok) setMakeError(errorText(r.error));
    });
  const join = () =>
    startJoining(async () => {
      setJoinError(null);
      const r = await redeemInvite(entry);
      if (r.ok) router.refresh();
      else setJoinError(errorText(r.error));
    });
  const pretty = code ? `${code.slice(0, 3)} ${code.slice(3)}` : "";

  return (
    <>
      <Card className="animate-fade-up flex flex-col gap-4">
        <CardTitle>{t("partner.pairTitle")}</CardTitle>
        <CardText>{t("partner.pairIntro")}</CardText>
        {code ? (
          <div className="flex flex-col gap-3 rounded-2xl bg-background p-4">
            <span className="text-sm font-medium">{t("partner.yourCode")}</span>
            <span className="num text-4xl font-bold tracking-[0.2em]" data-testid="invite-code">
              {pretty}
            </span>
            <span className="text-sm text-muted-foreground">{t("partner.codeHelp")}</span>
            <div className="flex gap-2">
              {typeof navigator !== "undefined" && "share" in navigator && (
                <Button
                  variant="secondary"
                  onClick={() => navigator.share({ text: t("partner.shareText", { code: pretty }) }).catch(() => {})}
                >
                  <Share2 aria-hidden className="h-5 w-5" />
                  {t("partner.share")}
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() =>
                  navigator.clipboard
                    ?.writeText(code)
                    .then(() => setCopied(true))
                    .catch(() => {})
                }
              >
                <Copy aria-hidden className="h-5 w-5" />
                {copied ? t("partner.copied") : t("partner.copy")}
              </Button>
            </div>
          </div>
        ) : (
          <>
            {pendingUntil && (
              <CardText>
                {t("partner.pending", {
                  time: new Date(pendingUntil).toLocaleString("en-US", { timeZone, weekday: "short", hour: "numeric", minute: "2-digit" }),
                })}
              </CardText>
            )}
            <Button onClick={make} disabled={making} block>
              {pendingUntil ? t("partner.makeNewCode") : t("partner.makeCode")}
            </Button>
          </>
        )}
        {makeError && (
          <p role="alert" className="text-sm text-danger">
            {makeError}
          </p>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <CardTitle>{t("partner.haveCode")}</CardTitle>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            join();
          }}
        >
          <div>
            <Label htmlFor="invite-code">{t("partner.codeLabel")}</Label>
            <Input
              id="invite-code"
              value={entry}
              onChange={(e) => setEntry(e.target.value.toUpperCase().slice(0, 8))}
              autoCapitalize="characters"
              autoComplete="one-time-code"
              autoCorrect="off"
              spellCheck={false}
              inputMode="text"
              className="num text-center text-2xl tracking-[0.3em]"
              placeholder="ABC 123"
            />
          </div>
          {joinError && (
            <p role="alert" className="text-sm text-danger">
              {joinError}
            </p>
          )}
          <Button type="submit" disabled={joining || entry.replace(/[^A-Za-z0-9]/g, "").length !== 6} block>
            {t("partner.join")}
          </Button>
        </form>
      </Card>
    </>
  );
}
