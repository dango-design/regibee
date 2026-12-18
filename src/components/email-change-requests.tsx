"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { answerFrom } from "@/lib/action-answer";
import { approveEmailChange, declineEmailChange } from "@/lib/actions/events";
import type { EventGuest } from "@/lib/events";
import { emailChangeRequests } from "@/lib/guest-email-change";
import { initialsFor } from "@/lib/initials";

type ActionResult = { error: string | null };

export interface EmailChangeActions {
  approve: (eventId: string, guestId: string) => Promise<ActionResult>;
  decline: (eventId: string, guestId: string) => Promise<ActionResult>;
}

const DEFAULT_ACTIONS: EmailChangeActions = { approve: approveEmailChange, decline: declineEmailChange };

/**
 * Guests who asked for a new email on their own link, above the host's guest
 * list (src/lib/guest-email-change.ts). Approve makes it their email; Decline
 * keeps the one they had. Neither emails the guest.
 */
export function EmailChangeRequests({
  eventId,
  guests,
  actions: overrides,
  readOnly = false,
  canAnswer = () => true,
}: {
  eventId: string;
  guests: EventGuest[];
  /** Whether the viewer answers for this guest: a co-host who can only add guests does for the ones they added. */
  canAnswer?: (guest: EventGuest) => boolean;
  actions?: Partial<EmailChangeActions>;
  /** For a co-host who can only view: the requests show, with no buttons. */
  readOnly?: boolean;
}) {
  const router = useRouter();
  const actions = { ...DEFAULT_ACTIONS, ...overrides };
  const [busy, setBusy] = useState<string | null>(null);
  const waiting = emailChangeRequests(guests);
  if (waiting.length === 0) return null;

  const answer = async (guest: EventGuest, approve: boolean) => {
    setBusy(guest.id);
    const result = await answerFrom((approve ? actions.approve : actions.decline)(eventId, guest.id));
    setBusy(null);
    if (result.error) {
      toast.error(result.error);
      return;
    }
    toast.success(approve ? `${guest.name}'s email is now ${guest.requested_email}` : `Kept ${guest.name}'s email`);
    router.refresh();
  };

  return (
    <section aria-labelledby="email-changes-heading">
      <h2 id="email-changes-heading" className="text-xl font-semibold">
        New emails ({waiting.length})
      </h2>
      <ul className="mt-3 divide-y divide-secondary rounded-xl border border-secondary">
        {waiting.map((guest) => (
          <li key={guest.id} className="flex flex-wrap items-start gap-3 p-4">
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-secondary"
            >
              {initialsFor(guest.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-medium text-primary">{guest.name}</p>
              <p className="flex flex-wrap items-center gap-x-1.5 text-sm">
                {guest.email && (
                  <>
                    <span className="truncate text-tertiary line-through">{guest.email}</span>
                    <ArrowRight aria-label="to" className="size-3.5 shrink-0 text-quaternary" />
                  </>
                )}
                <span className="truncate font-medium text-secondary">{guest.requested_email}</span>
              </p>
            </div>
            {!readOnly && canAnswer(guest) && (
              <div className="flex gap-2 max-sm:w-full max-sm:pl-12">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy !== null}
                  onClick={() => answer(guest, false)}
                  aria-label={`Decline ${guest.name}'s new email`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <X className="size-4" />
                    Decline
                  </span>
                </Button>
                <Button
                  size="sm"
                  disabled={busy !== null}
                  onClick={() => answer(guest, true)}
                  aria-label={`Approve ${guest.name}'s new email`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="size-4" />
                    Approve
                  </span>
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
