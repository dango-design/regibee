"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { answerFrom } from "@/lib/action-answer";
import { approveJoinRequest, declineJoinRequest } from "@/lib/actions/events";
import type { EventGuest } from "@/lib/events";
import { initialsFor } from "@/lib/initials";
import { answerLabel, answerLines, storedAnswers, type RsvpQuestion } from "@/lib/rsvp-questions";
import { byHousehold, firstName } from "@/lib/households";
import { cx } from "@/lib/utils/cx";

type ActionResult = { error: string | null };

export interface JoinRequestActions {
  approve: (eventId: string, guestId: string) => Promise<ActionResult & { status?: "yes" | "maybe" | "waitlist" }>;
  decline: (eventId: string, guestId: string) => Promise<ActionResult>;
}

const DEFAULT_ACTIONS: JoinRequestActions = { approve: approveJoinRequest, decline: declineJoinRequest };

/** What approving told the host, by what the request saved as. */
function approvedToast(name: string, status: "yes" | "maybe" | "waitlist" | undefined): string {
  if (status === "waitlist") return `${name} is on the waitlist. The event is full.`;
  if (status === "maybe") return `${name} is on the guest list as a maybe.`;
  return `${name} is going.`;
}

/**
 * Requests to join, above the host's guest list, on an event set to "Ask to
 * join" (src/lib/event-rsvp-rules.ts). Each waiting request has Approve and
 * Decline. Declined ones fold away below, and can still be approved.
 */
export function JoinRequests({
  eventId,
  requests,
  maxPartySize,
  askKids = false,
  questions = [],
  actions: overrides,
  readOnly = false,
}: {
  eventId: string;
  requests: EventGuest[];
  maxPartySize: number;
  askKids?: boolean;
  questions?: RsvpQuestion[];
  actions?: Partial<JoinRequestActions>;
  /** For a co-host who can only view: the requests show, with no buttons. */
  readOnly?: boolean;
}) {
  const router = useRouter();
  const actions = { ...DEFAULT_ACTIONS, ...overrides };
  const [busy, setBusy] = useState<string | null>(null);
  const [showDeclined, setShowDeclined] = useState(false);
  // A family asks together: one card each, for the person who asked (src/lib/households.ts).
  const firstOfEach = (list: EventGuest[]) => byHousehold(list).map((family) => family[0]);
  const waiting = firstOfEach(requests.filter((r) => r.rsvp_status === "requested"));
  const declined = firstOfEach(requests.filter((r) => r.rsvp_status === "declined"));
  const othersIn = (request: EventGuest) =>
    request.household_id ? requests.filter((r) => r.id !== request.id && r.household_id === request.household_id) : [];
  if (requests.length === 0) return null;

  const approve = async (request: EventGuest) => {
    setBusy(request.id);
    const result = await answerFrom(actions.approve(eventId, request.id));
    setBusy(null);
    if (result.error) {
      toast.error(result.error);
      return;
    }
    toast.success(approvedToast(request.name, result.status));
    router.refresh();
  };

  const decline = async (request: EventGuest) => {
    setBusy(request.id);
    const result = await answerFrom(actions.decline(eventId, request.id));
    setBusy(null);
    if (result.error) {
      toast.error(result.error);
      return;
    }
    toast.success(`Declined ${request.name}`);
    router.refresh();
  };

  const row = (request: EventGuest) => {
    const answer = request.requested_status === "maybe" ? "Maybe" : "Going";
    const others = othersIn(request);
    const party = others.length > 0 ? ` · ${others.length + 1}` : "";
    const kidCount = [request, ...others].filter((r) => r.is_kid).length;
    const kids = askKids && kidCount > 0 ? ` (${kidCount} ${kidCount === 1 ? "child" : "children"})` : "";
    const isDeclined = request.rsvp_status === "declined";
    return (
      <li key={request.id} className="flex flex-wrap items-start gap-3 p-4">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-secondary"
        >
          {initialsFor(request.name)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-primary">{request.name}</span>
            <span
              className={cx(
                "rounded-full px-2 py-0.5 text-xs font-medium",
                isDeclined ? "bg-secondary text-tertiary" : "bg-brand-primary text-brand-secondary",
              )}
            >
              {isDeclined ? "Declined" : `${answer}${party}${kids}`}
            </span>
          </div>
          {request.email && <p className="truncate text-sm text-tertiary">{request.email}</p>}
          {others.length > 0 && (
            <p className="mt-1 text-sm text-secondary">
              With {others.map((r) => `${r.unnamed ? r.name : firstName(r.name)}${r.is_kid ? " (child)" : ""}`).join(", ")}
            </p>
          )}
          {!isDeclined &&
            [request, ...others].flatMap((person) =>
              answerLines(questions, storedAnswers(person.answers)).map((line) => (
                <p key={`${person.id}:${line.label}`} className="mt-1 text-sm text-secondary">
                  <span className="font-medium text-primary">
                    {others.length > 0 ? `${firstName(person.name)}: ` : ""}
                    {answerLabel(line.label)}
                  </span>{" "}
                  {line.value}
                </p>
              )),
            )}
          {!isDeclined && request.rsvp_note && (
            <p className="mt-1 text-sm whitespace-pre-line text-secondary">“{request.rsvp_note}”</p>
          )}
        </div>
        {!readOnly && (
          <div className="flex gap-2 max-sm:w-full max-sm:pl-12">
            {!isDeclined && (
              <Button
                variant="outline"
                size="sm"
                disabled={busy !== null}
                onClick={() => decline(request)}
                aria-label={`Decline ${request.name}`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <X className="size-4" />
                  Decline
                </span>
              </Button>
            )}
            <Button
              size="sm"
              variant={isDeclined ? "outline" : "default"}
              disabled={busy !== null}
              onClick={() => approve(request)}
              aria-label={`Approve ${request.name}`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-4" />
                Approve
              </span>
            </Button>
          </div>
        )}
      </li>
    );
  };

  return (
    <section aria-labelledby="join-requests-heading">
      <h2 id="join-requests-heading" className="text-xl font-semibold">
        Asking to join{waiting.length > 0 ? ` (${waiting.length})` : ""}
      </h2>
      {waiting.length > 0 ? (
        <>
          {!readOnly && <p className="mt-1 text-sm text-tertiary">Approving or declining emails them.</p>}
          <ul className="mt-3 divide-y divide-secondary rounded-xl border border-secondary">{waiting.map(row)}</ul>
        </>
      ) : (
        <p className="mt-1 text-sm text-tertiary">No requests waiting.</p>
      )}
      {declined.length > 0 && (
        <div className="mt-3">
          <button
            type="button"
            aria-expanded={showDeclined}
            onClick={() => setShowDeclined(!showDeclined)}
            className="inline-flex cursor-pointer items-center gap-1 text-sm font-medium text-brand-tertiary hover:underline max-sm:min-h-11"
          >
            Declined ({declined.length})
            <ChevronDown aria-hidden="true" className={cx("size-4 transition-transform", showDeclined && "rotate-180")} />
          </button>
          {showDeclined && (
            <ul className="mt-2 divide-y divide-secondary rounded-xl border border-secondary">{declined.map(row)}</ul>
          )}
        </div>
      )}
    </section>
  );
}
