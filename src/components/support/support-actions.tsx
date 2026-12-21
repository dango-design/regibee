"use client";

// The support team's two actions (see "Support actions" in
// .claude/rules/support-view.md): marking a report handled, and suspending an
// account. Each asks in a dialog first. The server actions check the support
// team again and record what was done. Stories pass their own actions, so
// nothing is saved there.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/base/textarea/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { answerFrom } from "@/lib/action-answer";
import { liftSuspension, markReportHandled, reopenReport, suspendAccount } from "@/lib/actions/support";
import { SUPPORT_NOTE_MAX } from "@/lib/suspensions";

type Answer = { error: string | null };

/** A dialog that asks once, with an optional or required note, then runs the action. */
function NoteDialog({
  open,
  onOpenChange,
  title,
  description,
  noteLabel,
  required,
  confirm,
  busyLabel,
  danger,
  run,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  noteLabel: string | null;
  required: boolean;
  confirm: string;
  busyLabel: string;
  danger?: boolean;
  run: (note: string) => Promise<Answer>;
}) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const close = (next: boolean) => {
    if (busy) return;
    if (!next) {
      setNote("");
      setError("");
    }
    onOpenChange(next);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (required && !note.trim()) {
      setError("Write a reason.");
      return;
    }
    setBusy(true);
    setError("");
    const result = await answerFrom(run(note));
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setNote("");
    onOpenChange(false);
    router.refresh();
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="ph-no-capture sm:max-w-md" showCloseButton={false}>
        <form onSubmit={submit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {noteLabel && (
            <TextArea
              label={noteLabel}
              value={note}
              onChange={(value) => {
                setNote(value);
                setError("");
              }}
              maxLength={SUPPORT_NOTE_MAX}
              rows={3}
              isDisabled={busy}
            />
          )}
          {error && (
            <p role="alert" className="text-sm text-error-primary">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" variant={danger ? "destructive" : "default"} disabled={busy}>
              <span className="inline-flex items-center gap-1.5">
                {busy && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
                {busy ? busyLabel : confirm}
              </span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Mark handled on an open report, and Reopen on a handled one. */
export function ReportHandledButton({
  reportId,
  handled,
  markAction = markReportHandled,
  reopenAction = reopenReport,
  defaultOpen = false,
}: {
  reportId: string;
  handled: boolean;
  /** Opens the dialog at once, for a story. */
  defaultOpen?: boolean;
  markAction?: (reportId: string, note?: string | null) => Promise<Answer>;
  reopenAction?: (reportId: string) => Promise<Answer>;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        {handled ? "Reopen" : "Mark handled"}
      </Button>
      {/* A key for each, so a refresh that turns one into the other while it
          closes doesn't show the other's words as it fades out. */}
      {handled ? (
        <NoteDialog
          key="reopen"
          open={open}
          onOpenChange={setOpen}
          title="Reopen this report?"
          description="It goes back to the open reports, and its note is removed."
          noteLabel={null}
          required={false}
          confirm="Reopen"
          busyLabel="Reopening…"
          run={() => reopenAction(reportId)}
        />
      ) : (
        <NoteDialog
          key="handle"
          open={open}
          onOpenChange={setOpen}
          title="Mark this report handled?"
          description="Nobody else is told."
          noteLabel="Note (optional)"
          required={false}
          confirm="Mark handled"
          busyLabel="Saving…"
          run={(note) => markAction(reportId, note)}
        />
      )}
    </>
  );
}

/** Suspend on an account's support page, or Lift suspension on a suspended one. */
export function SuspendButton({
  accountId,
  suspended,
  suspendAction = suspendAccount,
  liftAction = liftSuspension,
  defaultOpen = false,
}: {
  accountId: string;
  suspended: boolean;
  /** Opens the dialog at once, for a story. */
  defaultOpen?: boolean;
  suspendAction?: (userId: string, reason: string) => Promise<Answer>;
  liftAction?: (userId: string) => Promise<Answer>;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={suspended ? undefined : "text-error-primary"}
        onClick={() => setOpen(true)}
      >
        {suspended ? "Lift suspension" : "Suspend account"}
      </Button>
      {/* A key for each, as above: after Suspend, the page's refresh can come
          while the dialog still fades out. */}
      {suspended ? (
        <NoteDialog
          key="lift"
          open={open}
          onOpenChange={setOpen}
          title="Lift this suspension?"
          description="They can sign in again, and their profile, lists and invitations show again. Nobody is emailed."
          noteLabel={null}
          required={false}
          confirm="Lift suspension"
          busyLabel="Lifting…"
          run={() => liftAction(accountId)}
        />
      ) : (
        <NoteDialog
          key="suspend"
          open={open}
          onOpenChange={setOpen}
          title="Suspend this account?"
          description="They're signed out and can't sign in. Their profile, lists and invitations stop showing to anyone else, and nothing more goes out in their name. Nobody is emailed."
          noteLabel="Reason"
          required
          confirm="Suspend"
          busyLabel="Suspending…"
          danger
          run={(reason) => suspendAction(accountId, reason)}
        />
      )}
    </>
  );
}
