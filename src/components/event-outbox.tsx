"use client";

// The emails a host sent to guests they picked, on the event's Messages tab:
// drafts, scheduled sends and sent ones, with how each went
// (src/lib/event-sends.ts). A draft opens in the composer; a scheduled send
// can go back to being a draft; a sent one shows its email.

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Eye, FilePen, Inbox, Pencil, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { EventSendComposer, formatSendTime, type ComposerStart, type SendActions } from "@/components/event-send-composer";
import { eventInvitationHtml } from "@/lib/email-templates";
import { defaultSendSubject, sendKindLabel, type EventSendSummary } from "@/lib/event-sends";
import type { EventGuest } from "@/lib/events";
import type { SendSetup } from "@/lib/events-page-types";
import { cancelEventSend, deleteSendDraft } from "@/lib/actions/event-sends";

type ActionResult = { error: string | null };

export interface OutboxActions {
  cancel: (eventId: string, sendId: string, opts?: { undo?: boolean }) => Promise<ActionResult>;
  deleteDraft: (eventId: string, sendId: string) => Promise<ActionResult>;
}

const DEFAULT_ACTIONS: OutboxActions = { cancel: cancelEventSend, deleteDraft: deleteSendDraft };

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many.replace("#", String(n)));

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** The line under a send: who it's for, when, and how it went. */
function sendLine(send: EventSendSummary): string {
  if (send.status === "draft") return `Draft · ${send.guestIds.length === 0 ? "No guests yet" : plural(send.guestIds.length, "1 guest", "# guests")}`;
  if (send.status === "scheduled") {
    return `${send.sendAt ? `Goes ${formatSendTime(send.sendAt)}` : "Scheduled"} · ${plural(send.guestIds.length, "1 guest", "# guests")}`;
  }
  if (send.status === "sending") return "Sending…";
  const parts = [
    `${send.automatic ? "Sent by Regibee" : "Sent"} ${formatDay(send.sentAt ?? send.createdAt)}`,
    plural(send.sentCount, "to 1 guest", "to # guests"),
  ];
  if (send.delivered > 0) parts.push(`${send.delivered} delivered`);
  if (send.opened > 0) parts.push(`${send.opened} opened`);
  if (send.bounced > 0) parts.push(plural(send.bounced, "1 bounced", "# bounced"));
  return parts.join(" · ");
}

export function EventOutbox({
  eventId,
  sends,
  guests,
  setup,
  replyToEmail,
  readOnly = false,
  actions: overrides,
  sendActions,
}: {
  eventId: string;
  sends: EventSendSummary[];
  guests: EventGuest[];
  setup: SendSetup;
  replyToEmail: string | null;
  /** For a co-host who can only view, and the support page: the list, with nothing to change. */
  readOnly?: boolean;
  actions?: Partial<OutboxActions>;
  sendActions?: Partial<SendActions>;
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

  const latest = useMemo(() => {
    const out: Partial<Record<EventSendSummary["kind"], EventSendSummary["content"]>> = {};
    for (const s of sends) if (s.status === "sent" && !s.automatic && !out[s.kind]) out[s.kind] = s.content;
    return out;
  }, [sends]);

  const run = async (action: () => Promise<ActionResult>, done: string) => {
    setWorking(true);
    const result = await action();
    setWorking(false);
    if (result.error) toast.error(result.error);
    else toast.success(done);
    router.refresh();
    return !result.error;
  };

  const viewedHtml = viewing
    ? eventInvitationHtml({
        guestName: "Guest",
        hostName: setup.hostName,
        event: setup.details,
        rsvpUrl: "#",
        send: {
          kind: viewing.kind,
          content: viewing.content,
          greeting: "Alex",
          designUrl: setup.designUrl,
          gifts: setup.gifts,
          colors: setup.colors,
        },
      })
    : "";

  return (
    <Card className="py-0">
      <CardContent className="flex flex-col gap-3 p-4">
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

        {ordered.length > 0 && (
          <ul className="flex flex-col gap-2 border-t border-secondary pt-3">
            {ordered.map((send) => {
              const subject = send.content.subject || defaultSendSubject(send.kind, setup.details.title);
              const menu =
                readOnly
                  ? send.status === "sent"
                    ? [{ id: "view", label: "See the email", icon: Eye }]
                    : []
                  : send.status === "draft"
                    ? [
                        { id: "open", label: "Open", icon: Pencil },
                        { id: "delete", label: "Delete draft", icon: Trash2, destructive: true },
                      ]
                    : send.status === "scheduled"
                      ? [{ id: "unschedule", label: "Don't send, keep as a draft", icon: Undo2 }]
                      : send.status === "sent"
                        ? [{ id: "view", label: "See the email", icon: Eye }]
                        : [];
              const Icon = send.status === "draft" ? FilePen : send.status === "scheduled" ? CalendarClock : null;
              return (
                <li key={send.id} className="rounded-lg bg-secondary p-3">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 font-medium break-words text-primary">
                        {Icon && <Icon aria-hidden="true" className="size-4 shrink-0 text-tertiary" />}
                        {subject}
                      </p>
                      <p className="mt-0.5 text-sm text-tertiary">
                        {sendKindLabel(send.kind)} · {sendLine(send)}
                      </p>
                      {send.error && send.status === "sent" && (
                        <p className="mt-1 text-sm text-error-primary">{send.error}</p>
                      )}
                    </div>
                    <RowActionsMenu
                      label={`More actions for "${subject}"`}
                      className="-mt-1 -mr-1 max-sm:size-11"
                      disabled={working}
                      actions={menu}
                      onAction={async (id) => {
                        if (id === "view") setViewing(send);
                        else if (id === "open") {
                          setComposing({ kind: send.kind, guestIds: send.guestIds, content: send.content, draftId: send.id });
                        } else if (id === "delete") {
                          setDeleting(send);
                        } else if (id === "unschedule") {
                          await run(() => actions.cancel(eventId, send.id), "It won't go. It's a draft now.");
                        }
                      }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>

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
          guests={guests}
          setup={setup}
          start={composing}
          latest={latest}
          replyToEmail={replyToEmail}
          actions={sendActions}
        />
      )}

      <Dialog open={Boolean(viewing)} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{viewing ? viewing.content.subject || defaultSendSubject(viewing.kind, setup.details.title) : ""}</DialogTitle>
            <DialogDescription>
              {viewing ? `${sendKindLabel(viewing.kind)} · ${sendLine(viewing)}` : ""}
            </DialogDescription>
          </DialogHeader>
          <iframe
            title="The email"
            srcDoc={viewedHtml}
            sandbox=""
            className="h-[32rem] w-full rounded-xl border border-secondary bg-white"
          />
        </DialogContent>
      </Dialog>
    </Card>
  );
}
