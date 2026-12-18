"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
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
import { CONFIRM_CLOSE_MS, SendConfirmDialog } from "@/components/send-confirm-dialog";
import { CHANGE_ACTIONS, startHeldSend, type ChangeInput, type HeldSendActions } from "@/components/held-send";
import { changeConfirm, type SendConfirm } from "@/lib/send-confirm";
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

type PreviewAction = (
  eventId: string,
  input: { before: PendingChange["before"]; audience: ChangeAudience },
) => ReturnType<LoadEmail>;

/**
 * Asks, after a host saved a new date, time or place, whether to email
 * guests about it, and whom, with the email beside the choices. Send asks
 * once more, naming who gets it, and then it waits for Undo
 * (src/components/held-send.ts). "Don't send", Escape and a click outside
 * all close it without sending. `onDone` runs once it's closed, sent or not.
 */
export function ChangeNoticeDialog({
  eventId,
  change,
  onDone,
  actions = CHANGE_ACTIONS,
  previewAction = previewEventChange,
}: {
  eventId: string;
  /** What updateEvent handed back, or null while there's nothing to ask. */
  change: PendingChange | null;
  onDone: () => void;
  actions?: HeldSendActions<ChangeInput>;
  previewAction?: PreviewAction;
}) {
  const [audience, setAudience] = useState<ChangeAudience>(DEFAULT_CHANGE_AUDIENCE);
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  // The last look before it goes (checkEventChange).
  const [confirm, setConfirm] = useState<SendConfirm | "loading" | null>(null);
  const [confirmError, setConfirmError] = useState("");

  const send = async () => {
    if (!change) return;
    setError("");
    setConfirmError("");
    setConfirm("loading");
    const result = await answerFrom(actions.check(eventId, { before: change.before, audience }));
    if (result.error !== null) {
      setConfirm(null);
      setError(result.error);
      return;
    }
    setConfirm(changeConfirm({ names: result.names, emails: result.emails, subject: result.subject ?? "" }));
  };

  // Confirmed: it waits for Undo, then goes (startHeldSend), and the page moves on.
  const confirmSend = async () => {
    if (!change) return;
    setSending(true);
    setConfirmError("");
    const result = await answerFrom(
      actions.hold(eventId, { before: change.before, audience }),
      "Your email may have been saved. Look in Messages before you send it again.",
    );
    if (result.error !== null) {
      setSending(false);
      setConfirmError(result.error);
      return;
    }
    // The question closes first, so focus goes back to where the host was
    // when this closes too (CONFIRM_CLOSE_MS). Its buttons stay off until then.
    setConfirm(null);
    startHeldSend({
      eventId,
      heldId: result.heldId,
      emails: result.emails,
      actions,
      sentLine: ({ sent }) => (sent === 0 ? "Posted on the invitation" : sent === 1 ? "Emailed 1 guest" : `Emailed ${sent} guests`),
      onDone: () => router.refresh(),
    });
    setTimeout(() => {
      setSending(false);
      onDone();
    }, CONFIRM_CLOSE_MS);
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
    <>
      <Dialog open={change !== null} onOpenChange={(next) => !next && !sending && confirm === null && onDone()}>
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
                <Button type="button" variant="outline" onClick={() => onDone()} disabled={sending}>
                  Don&apos;t send
                </Button>
                <Button type="button" onClick={send} disabled={sending || confirm !== null}>
                  <span className="inline-flex items-center gap-1.5">
                    {confirm === "loading" ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                    {changeSendLabel(count)}
                  </span>
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
      <SendConfirmDialog
        confirm={confirm}
        working={sending}
        error={confirmError}
        onConfirm={confirmSend}
        onCancel={() => setConfirm(null)}
      />
    </>
  );
}
