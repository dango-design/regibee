"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, Loader2, MoreHorizontal, Repeat, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dropdown } from "@/components/base/dropdown/dropdown";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { PreviewEmailButton, WithEmailPreview, type EventEmailAbout } from "@/components/email-pane";
import { TextArea } from "@/components/base/textarea/textarea";
import { eventCancelledHtml, eventCancelledSubject } from "@/lib/email-templates";
import { cancelEvent, deleteEvent, planEventAgain } from "@/lib/actions/events";
import { cancellationNotice } from "@/lib/event-updates";
import { stoppedNotice } from "@/lib/email-bounces";
import { deletePhrase } from "@/lib/delete-confirmation";

type Choice = "plan-again" | "cancel" | "delete";

type PlanAction = (eventId: string) => Promise<{ error: string } | { error: null; id: string }>;
type DeleteAction = (eventId: string) => Promise<{ error: string | null } | undefined | void>;
type CancelAction = (eventId: string, note: string) => Promise<{ error: string } | { error: null; emailed: number }>;

/**
 * The "More actions" menu beside Edit on an event's page. It holds actions
 * hosts use rarely: "Plan it again" and, for the owner, "Cancel event" and
 * "Delete event". Each one opens a dialog that says what it does and asks
 * before doing it. Cancelling keeps the page up, saying it's cancelled.
 */
export function EventActionsMenu({
  eventId,
  isOwner,
  guestCount,
  cancellationCount = 0,
  cancellationStopped = 0,
  cancelled = false,
  emailAbout,
  planAction = planEventAgain,
  deleteAction = deleteEvent,
  cancelAction = cancelEvent,
}: {
  eventId: string;
  /** Only the owner can delete the event. */
  isOwner: boolean;
  guestCount: number;
  /** How many guests get the "cancelled" email if the event is cancelled or deleted (cancellationRecipients). */
  cancellationCount?: number;
  /** How many more would get it but for addresses Regibee stopped emailing (src/lib/email-bounces.ts). */
  cancellationStopped?: number;
  /** The event is already cancelled: no Cancel, and deleting emails nobody. */
  cancelled?: boolean;
  /** What the "cancelled" email says about the event, for its preview. Without it, there's no preview. */
  emailAbout?: EventEmailAbout;
  /** Stand-ins for the server actions. The demo and stories pass them. */
  planAction?: PlanAction;
  deleteAction?: DeleteAction;
  cancelAction?: CancelAction;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<Choice | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  // The email cancelling or deleting sends. A deleted event has no invitation
  // left to link, and takes no note.
  const cancelledEmail = (deleting: boolean) =>
    emailAbout && cancellationCount > 0
      ? {
          subject: eventCancelledSubject(emailAbout.eventTitle),
          html: eventCancelledHtml({
            guestName: "Guest",
            hostName: emailAbout.hostName,
            eventTitle: emailAbout.eventTitle,
            date: emailAbout.eventDate,
            note: deleting ? null : note,
            invitationUrl: deleting ? null : "#",
          }),
          from: `${emailAbout.hostName} via Regibee`,
          to: cancellationCount === 1 ? "1 guest" : `${cancellationCount} guests`,
        }
      : null;
  const cancelEmail = cancelledEmail(false);
  const deleteEmail = cancelled ? null : cancelledEmail(true);

  const choose = (choice: Choice) => {
    setError("");
    setOpen(choice);
  };

  // The dialog stays open while the action runs.
  const onOpenChange = (value: boolean) => {
    if (!value && !working) setOpen(null);
  };

  const planAgain = async () => {
    setWorking(true);
    setError("");
    const result = await planAction(eventId);
    if (result.error !== null) {
      setError(result.error);
      setWorking(false);
      return;
    }
    router.push(`/dashboard/events/${result.id}/edit`);
  };

  const cancel = async () => {
    setWorking(true);
    setError("");
    const result = await cancelAction(eventId, note);
    setWorking(false);
    if (result.error !== null) {
      setError(result.error);
      return;
    }
    setOpen(null);
    router.refresh();
  };

  const remove = async () => {
    setWorking(true);
    setError("");
    const result = await deleteAction(eventId);
    // On success the action redirects, so only errors come back.
    if (result?.error) {
      setError(result.error);
      setWorking(false);
    }
  };

  return (
    <>
      <Dropdown.Root>
        {/* size-9 matches the height of the Share Link, Preview and Edit buttons beside it. */}
        <Button variant="outline" size="icon" aria-label="More actions" className="size-9">
          <MoreHorizontal className="size-4" />
        </Button>
        <Dropdown.Popover placement="bottom end" className="w-56">
          <Dropdown.Menu
            aria-label="More actions"
            selectionMode="none"
            onAction={(key) => choose(key as Choice)}
          >
            <Dropdown.Item id="plan-again" icon={Repeat} label="Plan it again" />
            {isOwner && <Dropdown.Separator />}
            {isOwner && !cancelled && <Dropdown.Item id="cancel" icon={Ban} label="Cancel event" destructive />}
            {isOwner && <Dropdown.Item id="delete" icon={Trash2} label="Delete event" destructive />}
          </Dropdown.Menu>
        </Dropdown.Popover>
      </Dropdown.Root>

      <Dialog open={open === "plan-again"} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Plan this event again?</DialogTitle>
            <DialogDescription>
              A new event a year later, with the same guests and settings. Replies start over. No one is emailed.
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-sm text-error-primary">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(null)} disabled={working}>
              Cancel
            </Button>
            <Button onClick={planAgain} disabled={working}>
              <span className="inline-flex items-center gap-1.5">
                {working && <Loader2 className="size-4 animate-spin" />}
                Plan it again
              </span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {isOwner && !cancelled && (
        <Dialog open={open === "cancel"} onOpenChange={onOpenChange}>
          <DialogContent size={cancelEmail ? "wide" : "default"}>
            <DialogHeader>
              <DialogTitle>Cancel this event?</DialogTitle>
              <DialogDescription>
                {[
                  "The invitation stays up and says it's cancelled. RSVPs and reminders stop.",
                  cancellationNotice(cancellationCount),
                  stoppedNotice(cancellationStopped, cancellationCount),
                ]
                  .filter(Boolean)
                  .join(" ")}
              </DialogDescription>
            </DialogHeader>
            <WithEmailPreview email={cancelEmail}>
              <TextArea
                label="Note to guests (optional)"
                value={note}
                onChange={setNote}
                maxLength={1000}
                rows={cancelEmail ? 5 : 3}
                placeholder="So sorry, we're under the weather. We'll pick a new date soon!"
              />
            </WithEmailPreview>
            {error && (
              <p role="alert" className="text-sm text-error-primary">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(null)} disabled={working}>
                Keep it
              </Button>
              <Button variant="destructive" onClick={cancel} disabled={working}>
                <span className="inline-flex items-center gap-1.5">
                  {working && <Loader2 className="size-4 animate-spin" />}
                  Cancel event
                </span>
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {isOwner && (
        <ConfirmDeleteDialog
          open={open === "delete"}
          onOpenChange={onOpenChange}
          title="Delete this event?"
          description={[
            guestCount > 0
              ? `The event page stops working and the guest list of ${guestCount} is deleted.`
              : "The event page stops working.",
            cancelled ? "" : cancellationNotice(cancellationCount),
            cancelled ? "" : stoppedNotice(cancellationStopped, cancellationCount),
            "This can't be undone.",
          ]
            .filter(Boolean)
            .join(" ")}
          // An event with guests asks the owner to type a sentence first.
          phrase={guestCount > 0 ? deletePhrase("event") : null}
          confirmLabel="Delete event"
          cancelLabel="Keep it"
          working={working}
          error={error}
          onConfirm={remove}
        >
          {deleteEmail && <PreviewEmailButton email={deleteEmail} />}
        </ConfirmDeleteDialog>
      )}
    </>
  );
}
