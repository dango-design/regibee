"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, Check, Flag, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/base/textarea/textarea";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { RowActionsMenu } from "@/components/row-actions-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { answerFrom } from "@/lib/action-answer";
import { blockUser } from "@/lib/actions/follows";
import { sendReport } from "@/lib/actions/reports";
import {
  MAX_REPORT_NOTE_LENGTH,
  REPORT_REASONS,
  REPORT_SENT_BODY,
  REPORT_SENT_TITLE,
  blockLabel,
  reportPrivacyLine,
  reportTitle,
  type ReportReason,
  type ReportTarget,
} from "@/lib/reports";
import { HEADER_INK } from "@/lib/list-header-style";
import { cx } from "@/lib/utils/cx";

// Reporting a profile, a comment, an invitation or a list (see "Reports" in
// .claude/rules/reports.md). Few people ever need it, so it never draws the
// eye: it's in a "…" menu, or quiet gray text in a page's footer.

/** Offered after reporting a profile while signed in. */
export interface BlockAfterReport {
  publicId: string;
  name: string;
  blockAction?: typeof blockUser;
}

/**
 * The form: what's wrong, an optional note, then a thank-you. The thank-you
 * offers to block the person when `block` is given.
 */
export function ReportDialog({
  open,
  onOpenChange,
  target,
  name,
  block,
  sendAction = sendReport,
  initialReason = null,
  initialSent = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: ReportTarget;
  /** The person's name: the profile's, or the comment's writer. */
  name?: string | null;
  block?: BlockAfterReport | null;
  /** Stands in for sending, for stories and the demo. */
  sendAction?: typeof sendReport;
  /** For stories. */
  initialReason?: ReportReason | null;
  /** For stories: opens on the thank-you. */
  initialSent?: boolean;
}) {
  const router = useRouter();
  const [reason, setReason] = useState<ReportReason | null>(initialReason);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(initialSent);
  const [error, setError] = useState("");
  const [blocking, setBlocking] = useState(false);
  const [blockError, setBlockError] = useState("");

  const close = (next: boolean) => {
    if (sending || blocking) return;
    onOpenChange(next);
    if (!next) {
      // Ready for the next time it opens.
      setReason(initialReason);
      setNote("");
      setSent(initialSent);
      setError("");
      setBlockError("");
    }
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reason) {
      setError("Pick what's wrong first.");
      return;
    }
    setSending(true);
    setError("");
    const result = await answerFrom(sendAction({ target, reason, note }));
    setSending(false);
    if (result.error !== null) {
      setError(result.error);
      return;
    }
    setSent(true);
  };

  const blockNow = async () => {
    if (!block) return;
    setBlocking(true);
    setBlockError("");
    const result = await answerFrom((block.blockAction ?? blockUser)(block.publicId));
    setBlocking(false);
    if (result.error) {
      setBlockError(result.error);
      return;
    }
    onOpenChange(false);
    router.refresh();
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        {sent ? (
          <>
            <DialogHeader>
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-success-secondary text-success-primary">
                  <Check aria-hidden="true" className="size-5" />
                </span>
                <div className="flex flex-col gap-1">
                  <DialogTitle>{REPORT_SENT_TITLE}</DialogTitle>
                  <DialogDescription>{REPORT_SENT_BODY}</DialogDescription>
                </div>
              </div>
            </DialogHeader>
            {blockError && (
              <p role="alert" className="text-sm text-error-primary">
                {blockError}
              </p>
            )}
            <DialogFooter>
              {block && (
                <Button type="button" variant="outline" className="text-error-primary" onClick={blockNow} disabled={blocking}>
                  <span className="inline-flex items-center gap-1.5">
                    {blocking && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
                    {blockLabel(block.name)}
                  </span>
                </Button>
              )}
              <Button type="button" onClick={() => close(false)} disabled={blocking}>
                Done
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={send} className="flex flex-col gap-5">
            <DialogHeader>
              <DialogTitle>{reportTitle(target.kind, name)}</DialogTitle>
              <DialogDescription>{reportPrivacyLine(target.kind, name)}</DialogDescription>
            </DialogHeader>
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-secondary">What&apos;s wrong?</legend>
              <div className="flex flex-col gap-2">
                {REPORT_REASONS.map((option) => {
                  const selected = reason === option.id;
                  return (
                    <label
                      key={option.id}
                      className={cx(
                        "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-solid",
                        selected
                          ? "border-brand-solid bg-brand-solid/5 ring-1 ring-brand-solid"
                          : "border-secondary hover:border-primary",
                      )}
                    >
                      <input
                        type="radio"
                        name="reportReason"
                        value={option.id}
                        checked={selected}
                        onChange={() => {
                          setReason(option.id);
                          setError("");
                        }}
                        disabled={sending}
                        className="size-4 shrink-0 accent-fg-brand-primary"
                      />
                      <span className="text-sm font-medium text-primary">{option.label}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <TextArea
              label="Note (optional)"
              value={note}
              onChange={setNote}
              maxLength={MAX_REPORT_NOTE_LENGTH}
              rows={3}
              isDisabled={sending}
            />
            {error && (
              <p role="alert" className="text-sm text-error-primary">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => close(false)} disabled={sending}>
                Cancel
              </Button>
              <Button type="submit" disabled={sending}>
                <span className="inline-flex items-center gap-1.5">
                  {sending && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
                  {sending ? "Sending…" : "Send report"}
                </span>
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** "Report", as quiet gray text, for the footer of an invitation or a list. */
export function ReportLink({
  target,
  sendAction,
}: {
  target: Extract<ReportTarget, { kind: "event" | "list" }>;
  sendAction?: typeof sendReport;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="cursor-pointer text-tertiary hover:text-secondary hover:underline max-sm:min-h-11"
      >
        Report
      </button>
      <ReportDialog open={open} onOpenChange={setOpen} target={target} sendAction={sendAction} />
    </>
  );
}

/**
 * The "…" at the top right of someone else's profile, on its band: Report,
 * and Block for a signed-in viewer who hasn't blocked them. No background,
 * and see-through in the band's own ink until the pointer is on it.
 */
export function ProfileActionsMenu({
  publicId,
  name,
  canBlock,
  sendAction,
  blockAction = blockUser,
}: {
  /** The id in the profile's link. */
  publicId: string;
  name: string;
  canBlock: boolean;
  sendAction?: typeof sendReport;
  blockAction?: typeof blockUser;
}) {
  const router = useRouter();
  const [reporting, setReporting] = useState(false);
  const [askingToBlock, setAskingToBlock] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [error, setError] = useState("");

  const block = async () => {
    setBlocking(true);
    setError("");
    const result = await answerFrom(blockAction(publicId));
    setBlocking(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setAskingToBlock(false);
    router.refresh();
  };

  return (
    <>
      <RowActionsMenu
        label={`More actions for ${name}`}
        className={cx(
          "size-10 opacity-60 hover:bg-transparent hover:opacity-100 aria-expanded:opacity-100 max-sm:size-11",
          HEADER_INK,
        )}
        actions={[
          { id: "report", label: "Report", icon: Flag },
          ...(canBlock ? [{ id: "block", label: "Block", icon: Ban, destructive: true }] : []),
        ]}
        onAction={(id) => (id === "block" ? setAskingToBlock(true) : setReporting(true))}
      />
      <ReportDialog
        open={reporting}
        onOpenChange={setReporting}
        target={{ kind: "profile", profile: publicId }}
        name={name}
        block={canBlock ? { publicId, name, blockAction } : null}
        sendAction={sendAction}
      />
      <ConfirmActionDialog
        open={askingToBlock}
        onOpenChange={(open) => {
          setAskingToBlock(open);
          if (!open) setError("");
        }}
        title={`Block ${name}?`}
        description="You'll stop following each other. They can't ask to follow you or find you in search."
        confirmLabel="Block"
        working={blocking}
        error={error}
        onConfirm={block}
      />
    </>
  );
}
