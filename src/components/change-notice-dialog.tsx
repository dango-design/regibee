"use client";

import { useEffect, useState } from "react";
import { Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { WithEmailPreview, type LoadEmail, type PreviewedEmail } from "@/components/email-pane";
import { answerFrom } from "@/lib/action-answer";
import { previewEventChange } from "@/lib/actions/email-previews";
import { sendEventChange } from "@/lib/actions/events";
import {
  CHANGE_AUDIENCES,
  CHANGE_AUDIENCE_ORDER,
  DEFAULT_CHANGE_AUDIENCE,
  changePromptTitle,
  changeSendLabel,
  type ChangeAudience,
  type PendingChange,
} from "@/lib/event-updates";
import { cx } from "@/lib/utils/cx";
import { stoppedNotice } from "@/lib/email-bounces";

type SendAction = (
  eventId: string,
  input: { before: PendingChange["before"]; audience: ChangeAudience },
) => Promise<{ error: string | null; sent?: number }>;

type PreviewAction = (
  eventId: string,
  input: { before: PendingChange["before"]; audience: ChangeAudience },
) => ReturnType<LoadEmail>;

/**
 * Asks, after a host saved a new date, time or place, whether to email
 * guests about it, and whom, with the email beside the choices. Nothing is sent until they press Send. "Don't
 * send", Escape and a click outside all close it without sending.
 * `onDone` gets how many were emailed, or null when nothing was sent.
 */
export function ChangeNoticeDialog({
  eventId,
  change,
  onDone,
  sendAction = sendEventChange,
  previewAction = previewEventChange,
}: {
  eventId: string;
  /** What updateEvent handed back, or null while there's nothing to ask. */
  change: PendingChange | null;
  onDone: (sent: number | null) => void;
  sendAction?: SendAction;
  previewAction?: PreviewAction;
}) {
  const [audience, setAudience] = useState<ChangeAudience>(DEFAULT_CHANGE_AUDIENCE);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const send = async () => {
    if (!change) return;
    setSending(true);
    setError("");
    const result = await answerFrom(
      sendAction(eventId, { before: change.before, audience }),
      "Your email may have been sent. Look in Messages before you send it again.",
    );
    if (result.error) {
      setError(result.error);
      setSending(false);
      return;
    }
    onDone(result.sent ?? 0);
  };

  const count = change?.counts[audience] ?? 0;

  // The email says the new details the server just saved, so it draws it. On
  // a meal train, what a guest sees depends on whether they signed up, so
  // each audience asks again. The last one stays up until the next arrives.
  // Until the first one, the dialog keeps its room, so the buttons don't move.
  const [email, setEmail] = useState<PreviewedEmail | "loading" | "failed">("loading");
  useEffect(() => {
    if (!change || count === 0) return;
    let stale = false;
    previewAction(eventId, { before: change.before, audience })
      .then((result) => {
        if (!stale) setEmail(result.error === null ? result : "failed");
      })
      // Sending still works without the preview.
      .catch(() => !stale && setEmail("failed"));
    return () => {
      stale = true;
    };
  }, [eventId, change, audience, count, previewAction]);
  const preview =
    count === 0 ? null : typeof email === "string" ? email : { ...email, to: count === 1 ? "1 guest" : `${count} guests` };
  // Guests whose address bounced too often aren't emailed (src/lib/email-bounces.ts).
  const skipped = stoppedNotice(change?.stopped?.[audience] ?? 0, count);

  return (
    <Dialog open={change !== null} onOpenChange={(next) => !next && !sending && onDone(null)}>
      <DialogContent size={count > 0 ? "wide" : "default"} showCloseButton={false}>
        {change && (
          <>
            <DialogHeader>
              <DialogTitle>{changePromptTitle(change.parts)}</DialogTitle>
              <DialogDescription>
                Your changes are saved. The guests you choose get an email with the old and new details.
              </DialogDescription>
            </DialogHeader>

            <WithEmailPreview email={preview}>
              <fieldset>
                <legend className="mb-2 text-sm font-medium text-secondary">Send to</legend>
                <div className="flex flex-col gap-2">
                  {CHANGE_AUDIENCE_ORDER.map((value) => {
                    const selected = audience === value;
                    return (
                      <label
                        key={value}
                        className={cx(
                          "flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-solid",
                          selected
                            ? "border-brand-solid bg-brand-solid/5 ring-1 ring-brand-solid"
                            : "border-secondary hover:border-primary",
                        )}
                      >
                        <input
                          type="radio"
                          name="changeAudience"
                          value={value}
                          checked={selected}
                          onChange={() => setAudience(value)}
                          disabled={sending}
                          className="size-4 shrink-0 accent-fg-brand-primary"
                        />
                        <span className="min-w-0 flex-1 text-sm font-medium text-primary">
                          {CHANGE_AUDIENCES[value].label}
                        </span>
                        <span className="shrink-0 text-sm text-tertiary">{change.counts[value]}</span>
                      </label>
                    );
                  })}
                </div>
                {skipped && <p className="mt-2 text-sm text-tertiary">{skipped}</p>}
              </fieldset>
            </WithEmailPreview>

            {error && (
              <p role="alert" className="text-sm text-error-primary">
                {error}
              </p>
            )}

            <DialogFooter sticky>
              <Button type="button" variant="outline" onClick={() => onDone(null)} disabled={sending}>
                Don&apos;t send
              </Button>
              <Button type="button" onClick={send} disabled={sending}>
                <span className="inline-flex items-center gap-1.5">
                  {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                  {sending ? "Sending…" : changeSendLabel(count)}
                </span>
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
