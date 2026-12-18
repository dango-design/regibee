"use client";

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
import type { SendConfirm } from "@/lib/send-confirm";

/**
 * How long the dialog takes to close (its exit animation), plus a little.
 * A form that closes once the host says yes waits this long after closing
 * the question, so focus goes back into the form first, and then to the
 * button that opened the form. Closed together, focus is lost.
 */
export const CONFIRM_CLOSE_MS = 250;

/**
 * The host's last look before an email to guests goes: who gets it and what
 * it's called, with one button to send (src/lib/send-confirm.ts). `confirm`
 * is "loading" while the server works out who it reaches. An email to go
 * now still waits for Undo after this.
 */
export function SendConfirmDialog({
  confirm,
  onConfirm,
  onCancel,
  working = false,
  error,
}: {
  /** What to ask, "loading" while it loads, or null when closed. */
  confirm: SendConfirm | "loading" | null;
  onConfirm: () => void;
  onCancel: () => void;
  /** The send is being saved. The buttons are off. */
  working?: boolean;
  error?: string;
}) {
  const ready = confirm !== null && confirm !== "loading";
  return (
    <Dialog open={confirm !== null} onOpenChange={(next) => !next && !working && onCancel()}>
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{ready ? confirm.title : "Checking who gets it…"}</DialogTitle>
          {/* The rows say it all; this keeps the dialog's description for screen readers. */}
          <DialogDescription className="sr-only">Check who gets this email and what it says before it goes.</DialogDescription>
        </DialogHeader>
        {ready ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            {confirm.rows.map((row) => (
              <div key={row.label} className="contents">
                <dt className="text-tertiary">{row.label}</dt>
                <dd className="min-w-0 break-words text-primary">{row.value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <div className="space-y-2" aria-hidden="true">
            <div className="h-4 w-3/4 animate-pulse rounded bg-secondary" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-secondary" />
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-error-primary">
            {error}
          </p>
        )}
        <DialogFooter sticky>
          <Button type="button" variant="outline" onClick={onCancel} disabled={working}>
            Go back
          </Button>
          <Button type="button" onClick={onConfirm} disabled={!ready || working} autoFocus>
            <span className="inline-flex items-center gap-1.5">
              {working ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              {ready ? confirm.confirmLabel : "Send now"}
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
