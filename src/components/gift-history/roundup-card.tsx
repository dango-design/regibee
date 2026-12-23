"use client";

import Link from "next/link";
import { useState } from "react";
import { GiftFaces } from "@/components/gift-history/gift-faces";
import { GiftArt } from "@/components/item-image";
import { Button } from "@/components/ui/button";
import { answerFrom } from "@/lib/action-answer";
import { hideRoundup } from "@/lib/actions/gift-history";
import type { DashboardGiftRoundup } from "@/lib/dashboard-page-types";
import { roundupPath } from "@/lib/gift-history";

const PICTURES = ["blanket", "gift", "mug", "book"] as const;

/**
 * Home's question after Christmas or the viewer's own party: "Who gave you
 * what this Christmas?" It's asked once. "Not now" and Done both end it.
 * ph-no-capture keeps it out of PostHog's session recordings.
 */
export function RoundupCard({
  roundup,
  hideAction = hideRoundup,
}: {
  roundup: DashboardGiftRoundup;
  hideAction?: typeof hideRoundup;
}) {
  const [hiding, setHiding] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState("");
  if (hidden) return null;

  const hide = async () => {
    setHiding(true);
    setError("");
    const result = await answerFrom(hideAction(roundup.key));
    setHiding(false);
    if (!("success" in result)) return setError(result.error);
    setHidden(true);
  };

  return (
    <div className="ph-no-capture rounded-2xl border border-secondary bg-primary p-5 shadow-xs">
      <div aria-hidden="true" className="flex gap-2">
        {PICTURES.map((art) => (
          <GiftArt key={art} art={art} className="size-14 rounded-xl" />
        ))}
      </div>
      <h3 className="mt-3 font-display text-xl font-bold break-words">{roundup.question}</h3>
      <p className="mt-1 break-words text-secondary">{roundup.line}</p>
      <div aria-hidden="true" className="mt-3 flex flex-wrap items-center gap-2">
        {roundup.faces.map((people, i) => (
          <GiftFaces key={i} people={people} size="sm" />
        ))}
        {roundup.more > 0 && <span className="text-sm text-tertiary">+{roundup.more}</span>}
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-error-primary">
          {error}
        </p>
      )}
      <div className="mt-4 flex gap-2">
        <Button asChild className="flex-1 sm:flex-none sm:px-8">
          <Link href={roundupPath(roundup.key)}>Fill it in</Link>
        </Button>
        <Button variant="outline" loading={hiding} onClick={hide}>
          Not now
        </Button>
      </div>
    </div>
  );
}
