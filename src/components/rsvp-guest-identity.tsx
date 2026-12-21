"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/base/input/input";
import { Button } from "@/components/ui/button";
import { answerFrom } from "@/lib/action-answer";
import { requestEmailChange, type EmailChangeInput } from "@/lib/actions/events";
import { canAskForEmailChange, emailChangeProblem } from "@/lib/guest-email-change";
import type { RsvpGuest } from "@/lib/invitation-page-types";

const LINK = "cursor-pointer text-sm text-tertiary underline-offset-2 hover:text-secondary hover:underline max-sm:min-h-11";

/**
 * The name and email on a guest's own RSVP link, filled in and locked, since
 * anyone holding the link could change them. "Not you?" opens the plain
 * event link (src/app/e/[slug]/not-you/route.ts), except for the signed-in
 * viewer's own row, which that link would open again. "Wrong email?" sends a new
 * address for a host to approve (src/lib/guest-email-change.ts).
 */
export function RsvpGuestIdentity({
  slug,
  token,
  guest,
  requestAction = requestEmailChange,
}: {
  slug: string;
  token: string | null;
  guest: RsvpGuest;
  requestAction?: (input: EmailChangeInput) => Promise<{ error: string | null }>;
}) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [next, setNext] = useState("");
  const [pending, setPending] = useState<string | null>(guest.requestedEmail ?? null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const canAsk = Boolean(token) && canAskForEmailChange(guest);
  const current = guest.email ?? null;

  const send = async () => {
    const problem = emailChangeProblem(current, next);
    if (problem) {
      setError(problem);
      return;
    }
    setSending(true);
    setError("");
    const result = await answerFrom(requestAction({ slug, token: token ?? "", email: next }));
    setSending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setPending(next.trim().toLowerCase());
    setAsking(false);
    setNext("");
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Input label="Your name" name="name" value={guest.name} isDisabled />
        {!guest.yours && (
          <a href={`/e/${slug}/not-you`} className={`${LINK} self-start`}>
            Not you?
          </a>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <Input label="Email" name="email" type="email" value={current ?? ""} placeholder="No email yet" isDisabled />
        {pending && !asking && (
          <p className="text-sm text-tertiary">
            Waiting for the host to approve <span className="font-medium text-secondary">{pending}</span>.
          </p>
        )}
        {canAsk && !asking && (
          <button
            type="button"
            onClick={() => {
              setAsking(true);
              setError("");
            }}
            className={`${LINK} self-start`}
          >
            {pending ? "Use a different email" : current ? "Wrong email?" : "Add your email"}
          </button>
        )}
        {asking && (
          <div
            className="mt-1 flex flex-col gap-3 rounded-xl border border-secondary p-3"
            // The field sits inside the RSVP form: Enter sends this, not the RSVP.
            onKeyDown={(event) => {
              if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement)) return;
              event.preventDefault();
              void send();
            }}
          >
            <Input
              label="New email"
              name="new-email"
              type="email"
              value={next}
              onChange={(value) => {
                setNext(value);
                setError("");
              }}
              autoComplete="email"
              autoFocus
              hint={error || "The host approves it before emails go there."}
              isInvalid={Boolean(error)}
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setAsking(false);
                  setNext("");
                  setError("");
                }}
              >
                Cancel
              </Button>
              <Button type="button" size="sm" disabled={sending} onClick={send}>
                {sending ? "Sending…" : "Send to host"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
