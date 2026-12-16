"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { answerFrom } from "@/lib/action-answer";
import { uncancelEvent } from "@/lib/actions/events";

/**
 * At the top of a cancelled event's page for its hosts: the note guests see,
 * and for the owner, a button to take the cancellation back.
 */
export function EventCancelledBanner({
  eventId,
  note,
  isOwner,
  uncancelAction = uncancelEvent,
}: {
  eventId: string;
  note: string | null;
  isOwner: boolean;
  uncancelAction?: typeof uncancelEvent;
}) {
  const router = useRouter();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  const undo = async () => {
    setWorking(true);
    setError("");
    const result = await answerFrom(uncancelAction(eventId));
    setWorking(false);
    if (result.error !== null) {
      setError(result.error);
      return;
    }
    router.refresh();
  };

  return (
    <section
      aria-labelledby="cancelled-banner-heading"
      className="mt-6 flex flex-col gap-3 rounded-xl border border-error_subtle bg-error-primary p-4 sm:flex-row sm:items-start sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <Ban aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-error-primary" />
        <div className="min-w-0">
          <h2 id="cancelled-banner-heading" className="font-medium text-primary">
            This event is cancelled
          </h2>
          <p className="text-sm text-secondary">
            {note ? `The invitation says it's cancelled, with the note: "${note}"` : "The invitation says it's cancelled."}
          </p>
          {error && (
            <p role="alert" className="mt-1 text-sm text-error-primary">
              {error}
            </p>
          )}
        </div>
      </div>
      {isOwner && (
        <Button variant="outline" onClick={undo} disabled={working} className="shrink-0">
          <span className="inline-flex items-center gap-1.5">
            {working && <Loader2 className="size-4 animate-spin" />}
            Undo cancellation
          </span>
        </Button>
      )}
    </section>
  );
}
