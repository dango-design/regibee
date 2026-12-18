"use client";

// The emails a host sent to guests they picked, on the event's Messages tab:
// drafts, scheduled sends and sent ones, with how each went
// (src/lib/event-sends.ts). A draft opens in the composer; a scheduled send
// can go back to being a draft. A click on a scheduled or sent one shows its
// email and who it's for.

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, FilePen, Inbox, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AutomaticEmailRow, EmailRow, SentEmailDialog, type SentEmail } from "@/components/sent-email-dialog";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { EventSendComposer, formatSendTime, type ComposerStart, type SendActions } from "@/components/event-send-composer";
import { answerFrom } from "@/lib/action-answer";
import { eventInvitationHtml } from "@/lib/email-templates";
import { defaultSendSubject, greetingName, replyNames, sendFromName, sendKindLabel, type EventSendSummary } from "@/lib/event-sends";
import { SETTINGS_PART } from "@/lib/event-tabs";
import { recipientsLine, sendOutcome, sendRecipients } from "@/lib/recipients";
import type { EventGuest } from "@/lib/events";
import type { GuestTag } from "@/lib/guest-tags";
import type { SendSetup } from "@/lib/events-page-types";
import { cancelEventSend, deleteSendDraft } from "@/lib/actions/event-sends";

type ActionResult = { error: string | null };

export interface OutboxActions {
  cancel: (eventId: string, sendId: string, opts?: { undo?: boolean }) => Promise<ActionResult>;
  deleteDraft: (eventId: string, sendId: string) => Promise<ActionResult>;
}

const DEFAULT_ACTIONS: OutboxActions = { cancel: cancelEventSend, deleteDraft: deleteSendDraft };

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** When a send went or goes: "Sent Dec 6". `full` adds the day and the time, for the open email. */
function sendWhen(send: EventSendSummary, full = false): string {
  if (send.status === "draft") return "Draft";
  if (send.status === "scheduled") return send.sendAt ? `Goes ${formatSendTime(send.sendAt)}` : "Scheduled";
  if (send.status === "sending") return "Sending…";
  const at = send.sentAt ?? send.createdAt;
  return `${send.automatic ? "Sent by Regibee" : "Sent"} ${full ? formatSendTime(at) : formatDay(at)}`;
}

export function EventOutbox({
  eventId,
  sends,
  guests,
  sendableGuests = guests,
  setup,
  replyToEmail,
  readOnly = false,
  canChangeReminder = !readOnly,
  actions: overrides,
  sendActions,
  messages,
  tags,
}: {
  eventId: string;
  sends: EventSendSummary[];
  guests: EventGuest[];
  /** The guests the viewer can email, for the composer. A co-host who can only add guests emails the ones they added. */
  sendableGuests?: EventGuest[];
  setup: SendSetup;
  replyToEmail: string | null;
  /** For a co-host who can only view, and the support page: the list, with nothing to change. */
  readOnly?: boolean;
  /** Links to Settings from the automatic reminder. Only a host who can edit the event changes it. */
  canChangeReminder?: boolean;
  actions?: Partial<OutboxActions>;
  sendActions?: Partial<SendActions>;
  /** For the composer's guest picker: the messages sent to guests, and the event's tags. */
  messages?: { guest_ids?: string[] | null }[];
  tags?: GuestTag[];
}) {
  const router = useRouter();
  const actions = { ...DEFAULT_ACTIONS, ...overrides };
  const [composing, setComposing] = useState<ComposerStart | null>(null);
  const [viewing, setViewing] = useState<EventSendSummary | null>(null);
  const [working, setWorking] = useState(false);
  // The draft "Delete draft" asks about.
  const [deleting, setDeleting] = useState<EventSendSummary | null>(null);

  // The scheduled and the drafts first, since they still need the host.
  const ordered = useMemo(() => {
    const rank = (s: EventSendSummary) => (s.status === "scheduled" ? 0 : s.status === "draft" ? 1 : 2);
    return [...sends].sort((a, b) => rank(a) - rank(b));
  }, [sends]);

  const run = async (action: () => Promise<ActionResult>, done: string) => {
    setWorking(true);
    const result = await answerFrom(action());
    setWorking(false);
    if (result.error) toast.error(result.error);
    else toast.success(done);
    router.refresh();
    return !result.error;
  };

  const subjectOf = (send: EventSendSummary) => send.content.subject || defaultSendSubject(send.kind, setup.details.title);

  const emailOf = (send: EventSendSummary): SentEmail => {
    const recipients = sendRecipients(send, guests);
    const gone = send.status === "sent" ? send.sentCount - recipients.filter((r) => r.result !== "Skipped").length : 0;
    return {
      subject: subjectOf(send),
      kind: sendKindLabel(send.kind),
      from: `${sendFromName(send.content, setup.hostName)} via Regibee`,
      when: sendWhen(send, true),
      recipients,
      recipientsNote: recipients.length === 0 ? recipientsLine([], send.sentCount) : null,
      notes: [
        gone > 0 && recipients.length > 0
          ? gone === 1
            ? "1 more isn't on the guest list anymore."
            : `${gone} more aren't on the guest list anymore.`
          : "",
        send.error ?? "",
      ].filter(Boolean),
      html: eventInvitationHtml({
        guestName: "Guest",
        hostName: setup.hostName,
        event: setup.details,
        rsvpUrl: "#",
        giftsUrl: "#",
        send: {
          kind: send.kind,
          content: send.content,
          // Each guest's email has their own name. This shows the first one's.
          greeting: greetingName(recipients[0]?.name ?? "Alex"),
          designUrl: setup.designUrl,
          gifts: setup.gifts,
          colors: setup.colors,
          // "Null" is whoever sent it, whom the line names as the host.
          replyNames: replyNames(send.content, "", setup.replyHosts ?? []),
        },
      }),
    };
  };

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <CardContent className="flex flex-col gap-3 p-5">
        <div className="flex items-start gap-3 max-sm:flex-wrap">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-primary">
            <Inbox aria-hidden="true" className="size-4.5 text-brand-tertiary" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1 max-sm:basis-[calc(100%-3rem)]">
            <p className="font-medium text-primary">Invitations and reminders</p>
            <p className="text-sm text-tertiary">
              {sends.length === 0 ? "To send one, pick guests on the Guests tab." : "Pick guests on the Guests tab to send another."}
            </p>
          </div>
          {/* Before the host has picked or added anyone: to write it, see it and send themself a test. */}
          {!readOnly && (
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 max-sm:ml-12"
              onClick={() => setComposing({ kind: "invitation", guestIds: [] })}
            >
              Write an invitation
            </Button>
          )}
        </div>

      </CardContent>
      {(setup.autoReminderOn || ordered.length > 0) && (
        <ul className="divide-y divide-secondary border-t border-secondary">
          {setup.autoReminderOn && (
            <AutomaticEmailRow
              title={defaultSendSubject("reminder", setup.details.title)}
              to="guests who haven't replied"
              what="Reminder to RSVP"
              on={setup.autoReminderOn}
              part={canChangeReminder ? SETTINGS_PART.rsvps : null}
            />
          )}
          {ordered.map((send) => {
            const subject = subjectOf(send);
            const Icon = send.status === "draft" ? FilePen : send.status === "scheduled" ? CalendarClock : null;
            const names = sendRecipients(send, guests)
              .filter((r) => r.result !== "Skipped")
              .map((r) => r.name);
            // A co-host who can only add guests leaves other hosts' emails alone.
            const canChange = !readOnly && send.can_change !== false;
            const menu = !canChange
              ? []
              : send.status === "draft"
                ? [{ id: "delete", label: "Delete draft", icon: Trash2, destructive: true }]
                : send.status === "scheduled"
                  ? [{ id: "unschedule", label: "Don't send, keep as a draft", icon: Undo2 }]
                  : [];
            return (
              <EmailRow
                key={send.id}
                title={subject}
                icon={Icon && <Icon aria-hidden="true" className="size-4 shrink-0 text-tertiary" />}
                to={
                  send.status === "sent"
                    ? recipientsLine(names, send.sentCount)
                    : send.guestIds.length === 0
                      ? "no guests yet"
                      : recipientsLine(names, send.guestIds.length)
                }
                detail={`${sendKindLabel(send.kind)} · ${sendWhen(send)}`}
                outcome={
                  send.status === "sent" &&
                  (send.bounced > 0 ? <span className="text-error-primary">{sendOutcome(send)}</span> : sendOutcome(send))
                }
                error={send.status === "sent" ? send.error : null}
                onOpen={
                  send.status !== "draft"
                    ? () => setViewing(send)
                    : !canChange
                      ? undefined
                      : () => setComposing({ kind: send.kind, guestIds: send.guestIds, content: send.content, draftId: send.id })
                }
                menu={
                  <RowActionsMenu
                    label={`More actions for "${subject}"`}
                    className="max-sm:size-11"
                    disabled={working}
                    actions={menu}
                    onAction={async (id) => {
                      if (id === "delete") setDeleting(send);
                      else if (id === "unschedule") await run(() => actions.cancel(eventId, send.id), "It won't go. It's a draft now.");
                    }}
                  />
                }
              />
            );
          })}
        </ul>
      )}

      <ConfirmDeleteDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this draft?"
        description="It won't be sent."
        phrase={null}
        confirmLabel="Delete draft"
        working={working}
        onConfirm={async () => {
          if (!deleting) return;
          await run(() => actions.deleteDraft(eventId, deleting.id), "Draft deleted");
          setDeleting(null);
        }}
      />

      {composing && (
        <EventSendComposer
          open
          onOpenChange={(open) => !open && setComposing(null)}
          eventId={eventId}
          guests={sendableGuests}
          setup={setup}
          start={composing}
          sends={sends}
          messages={messages}
          tags={tags}
          replyToEmail={replyToEmail}
          actions={sendActions}
        />
      )}

      <SentEmailDialog email={viewing && emailOf(viewing)} onClose={() => setViewing(null)} />
    </Card>
  );
}
