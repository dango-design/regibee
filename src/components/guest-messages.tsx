"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Mail, Pencil, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { SelectField } from "@/components/base/select/select-field";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { ReadOnly } from "@/components/read-only";
import { WithEmailPreview } from "@/components/email-pane";
import { guestMessageHtml } from "@/lib/email-templates";
import { deleteEventUpdate, editEventUpdate, sendEventMessage } from "@/lib/actions/event-messages";
import {
  MAX_MESSAGE_BODY_LENGTH,
  MAX_MESSAGE_SUBJECT_LENGTH,
  MESSAGE_AUDIENCES,
  noEmailNotice,
  postsForEveryone,
  showsOnInvitation,
  type EventMessage,
  type MessageAudience,
} from "@/lib/event-updates";
import { sortTags, type GuestTag } from "@/lib/guest-tags";
import { stoppedNotice } from "@/lib/email-bounces";

export type SendMessageAction = (
  eventId: string,
  input: { audience: MessageAudience; subject: string; body: string; guestId?: string | null; tagId?: string | null },
) => Promise<{ error: string | null; sent?: number; posted?: boolean }>;
type SendAction = SendMessageAction;

type EditAction = (
  eventId: string,
  messageId: string,
  input: { subject?: string; body: string },
) => Promise<{ error: string | null }>;

type DeleteAction = (eventId: string, messageId: string) => Promise<{ error: string | null }>;

const KIND_LABELS: Record<EventMessage["kind"], string> = {
  message: "Message",
  change: "New details",
  reminder: "Day-before reminder",
};

function formatSent(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** Who a sent message went to, as the Sent list says it. */
function sentTo(message: EventMessage): string {
  if (message.audience === "guest") return message.guest_name ? `To ${message.guest_name}` : "To 1 guest";
  if (message.recipients === 0 && message.kind !== "reminder") return "Invitation only";
  return message.recipients === 1 ? "1 guest" : `${message.recipients} guests`;
}

function sentToast(sent: number | undefined, toOne: boolean, everyone: boolean, posted?: boolean): string {
  if (toOne) return "Sent";
  // A message to a tag is emailed only.
  if (posted === false) return `Sent to ${sent === 1 ? "1 guest" : `${sent ?? 0} guests`}`;
  if (!sent) return everyone ? "Posted on the invitation" : "Posted on their invitations";
  const who = sent === 1 ? "1 guest" : `${sent} guests`;
  return everyone ? `Sent to ${who}, and posted on the invitation` : `Sent to ${who}`;
}

export interface MessageGuestsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  eventTitle: string;
  /** How many guests with an email each audience reaches now. */
  counts?: Record<MessageAudience, number>;
  /** How many guests each audience holds, email or not. */
  totals?: Record<MessageAudience, number>;
  /** How many guests in each audience have an address Regibee stopped emailing (src/lib/email-bounces.ts). */
  stopped?: Record<MessageAudience, number>;
  /** The audience chosen when it opens. */
  initialAudience?: MessageAudience;
  /** Writes to this one guest instead of an audience. */
  guest?: { id: string; name: string } | null;
  /** The name the email comes from, for the preview. */
  hostName?: string | null;
  /** The event's guest tags, to send to the guests with one (src/lib/guest-tags.ts). */
  tags?: GuestTag[];
  /** For each tag's id, how many guests with an email each audience reaches among those with the tag. */
  tagCounts?: Record<string, Record<MessageAudience, number>>;
  sendAction?: SendAction;
  onSent?: () => void;
}

/**
 * Writing to guests by email, with the email as they'll get it beside the
 * form: to an audience by their answer, or to one guest
 * from their row on the guest list. A message to everyone going, going and
 * maybe, or everyone who hasn't said no also shows on the invitation for
 * anyone with its link. A message to a narrower group, or to one guest, shows
 * only on their own links (updateShowsTo in src/lib/event-updates.ts). A
 * message to the guests with a tag is emailed only, and isn't posted.
 */
export function MessageGuestsDialog({
  open,
  onOpenChange,
  eventId,
  eventTitle,
  counts,
  totals,
  stopped,
  initialAudience = "going",
  guest = null,
  hostName,
  tags = [],
  tagCounts = {},
  sendAction = sendEventMessage,
  onSent,
}: MessageGuestsDialogProps) {
  const router = useRouter();
  const [audience, setAudience] = useState<MessageAudience>(initialAudience);
  const [subject, setSubject] = useState(`About ${eventTitle}`.slice(0, MAX_MESSAGE_SUBJECT_LENGTH));
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  // A tag narrows the audience to the guests who have it. "" is everyone.
  const [chosenTagId, setTagId] = useState("");
  const tag = guest ? null : (tags.find((t) => t.id === chosenTagId) ?? null);
  const tagged = tag ? (tagCounts[tag.id] ?? ({} as Record<MessageAudience, number>)) : null;

  const emailed = (tagged ?? counts)?.[audience] ?? 0;
  const total = tagged ? emailed : (totals?.[audience] ?? emailed);
  const everyone = !guest && !tag && postsForEveryone(audience);
  // Nobody in a narrow group: nothing to email and no link to post it on. A
  // message to a tag isn't posted, so it needs someone to email.
  const nobody = !guest && (tag ? emailed === 0 : !everyone && total === 0);
  // Guests whose address bounced too often are in the total but aren't emailed.
  const skipped = stopped?.[audience] ?? 0;
  const notice =
    guest || tag ? "" : [noEmailNotice(total - skipped, emailed), stoppedNotice(skipped, emailed)].filter(Boolean).join(" ");
  const audiences = (Object.keys(MESSAGE_AUDIENCES) as MessageAudience[]).filter(
    // The waitlist only matters on an event with one.
    (value) => value !== "waitlist" || (totals?.waitlist ?? counts?.waitlist ?? 0) > 0 || audience === "waitlist",
  );

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!subject.trim()) {
      setError("Add a subject.");
      return;
    }
    if (!body.trim()) {
      setError("Write your message.");
      return;
    }
    setSending(true);
    setError("");
    const result = await sendAction(eventId, {
      audience,
      subject,
      body,
      ...(guest ? { guestId: guest.id } : tag ? { tagId: tag.id } : {}),
    });
    setSending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    toast.success(sentToast(result.sent, Boolean(guest), everyone, result.posted));
    onOpenChange(false);
    setBody("");
    onSent?.();
    router.refresh();
  };

  // With nobody to email, the message is only posted on the invitation.
  const from = hostName?.trim() || "Your host";
  const email =
    guest || emailed > 0
      ? {
          subject: subject.trim() || "No subject yet",
          html: guestMessageHtml({
            guestName: guest?.name ?? "Guest",
            hostName: from,
            eventTitle,
            body: body.trim() || "Your message shows here.",
            rsvpUrl: "#",
          }),
          from: `${from} via Regibee`,
          to: guest ? guest.name : emailed === 1 ? "1 guest" : `${emailed} guests`,
        }
      : null;

  return (
    <Dialog open={open} onOpenChange={(next) => !sending && onOpenChange(next)}>
      <DialogContent size={email ? "wide" : "default"}>
        <DialogHeader>
          <DialogTitle>{guest ? `Message ${guest.name}` : "Message guests"}</DialogTitle>
          <DialogDescription>
            {guest
              ? "They get this by email, and see it on their invitation under “Updates from the host”."
              : tag
                ? `It's emailed only to guests tagged ${tag.name}. It isn't posted on the invitation.`
                : everyone
                ? "It's emailed to guests, and anyone with the invitation's link can see it there."
                : "They get this by email, and see it on their own invitations under “Updates from the host”."}
          </DialogDescription>
        </DialogHeader>
        {/* noValidate: send() checks the fields, which may be hidden behind the preview on a phone. */}
        <form onSubmit={send} noValidate className="flex flex-col gap-4">
          <WithEmailPreview email={email}>
            {!guest && (
              <div className="flex flex-col gap-1.5">
                <SelectField
                  label="Send to"
                  value={audience}
                  onChange={(value) => setAudience(value as MessageAudience)}
                  options={audiences.map((value) => ({
                    value,
                    // "Everyone going · 12", as the app's Send to row says it.
                    label: `${MESSAGE_AUDIENCES[value].label} · ${tagged ? (tagged[value] ?? 0) : (totals?.[value] ?? counts?.[value] ?? 0)}`,
                  }))}
                />
                {notice && <p className="text-sm text-tertiary">{notice}</p>}
              </div>
            )}
            {!guest && tags.length > 0 && (
              <SelectField
                label="Tag"
                value={chosenTagId || "any"}
                onChange={(value) => setTagId(value === "any" ? "" : value)}
                options={[{ value: "any", label: "Any tag" }, ...sortTags(tags).map((t) => ({ value: t.id, label: t.name }))]}
              />
            )}
            <Input
              label="Subject"
              value={subject}
              onChange={setSubject}
              maxLength={MAX_MESSAGE_SUBJECT_LENGTH}
              isRequired
            />
            <TextArea
              label="Message"
              value={body}
              onChange={setBody}
              rows={5}
              maxLength={MAX_MESSAGE_BODY_LENGTH}
              placeholder={
                guest || audience === "pending"
                  ? "Hope you can make it! Let me know if you can come."
                  : "Parking is behind the building. See you Saturday!"
              }
              isRequired
            />
          </WithEmailPreview>
          {error && (
            <p role="alert" className="text-sm text-error-primary">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" disabled={sending || nobody}>
              <span className="inline-flex items-center gap-1.5">
                {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                {sending
                  ? "Sending…"
                  : guest
                    ? "Send"
                    : emailed === 0
                      ? tag
                        ? "Nobody to email"
                        : everyone
                        ? "Post on the invitation"
                        : "Post on their invitations"
                      : `Send to ${emailed === 1 ? "1 guest" : `${emailed} guests`}`}
              </span>
            </Button>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={sending}>
              Cancel
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface GuestMessagesProps {
  eventId: string;
  eventTitle: string;
  /** The name messages come from, for the email's preview. */
  hostName?: string | null;
  /** How many guests with an email each audience reaches now. */
  counts: Record<MessageAudience, number>;
  /** How many guests each audience holds, email or not. */
  totals?: Record<MessageAudience, number>;
  /** How many guests in each audience have an address Regibee stopped emailing. */
  stopped?: Record<MessageAudience, number>;
  /** What was emailed to guests after the invitation, newest first. */
  messages: EventMessage[];
  /** Whether the day-before reminder is on. */
  remindDayBefore: boolean;
  /** Where Edit goes, to turn the reminder on or off. */
  editHref: string;
  /** The event's guest tags, to send to the guests with one (src/lib/guest-tags.ts). */
  tags?: GuestTag[];
  /** For each tag's id, how many guests with an email each audience reaches among those with the tag. */
  tagCounts?: Record<string, Record<MessageAudience, number>>;
  sendAction?: SendAction;
  editAction?: EditAction;
  deleteAction?: DeleteAction;
  /** The support page: what went out shows, and the Change link works, but nothing can be sent, edited or deleted. */
  readOnly?: boolean;
}

/**
 * Telling guests things after the invitation: "Message guests", and a
 * list of what went out, including the automatic emails about a new date, time
 * or place and the day-before reminder. Messages and changes also show on the
 * invitation, so a message can go out with nobody to email. The host can edit
 * or delete the ones on the invitation. The emails stay as they were sent.
 */
export function GuestMessages({
  eventId,
  eventTitle,
  hostName,
  counts,
  totals,
  stopped,
  messages,
  remindDayBefore,
  editHref,
  tags = [],
  tagCounts = {},
  sendAction = sendEventMessage,
  editAction = editEventUpdate,
  deleteAction = deleteEventUpdate,
  readOnly = false,
}: GuestMessagesProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  // The update being edited or deleted, kept while its dialog closes.
  const [editing, setEditing] = useState<EventMessage | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editSubject, setEditSubject] = useState("");
  const [editBody, setEditBody] = useState("");
  const [deleting, setDeleting] = useState<EventMessage | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [working, setWorking] = useState(false);
  const [changeError, setChangeError] = useState("");

  const startEdit = (message: EventMessage) => {
    setEditing(message);
    setEditSubject(message.subject);
    setEditBody(message.body ?? "");
    setChangeError("");
    setEditOpen(true);
  };

  const saveEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    setWorking(true);
    setChangeError("");
    const result = await editAction(
      eventId,
      editing.id,
      editing.kind === "message" ? { subject: editSubject, body: editBody } : { body: editBody },
    );
    setWorking(false);
    if (result.error) {
      setChangeError(result.error);
      return;
    }
    toast.success("Update saved");
    setEditOpen(false);
    router.refresh();
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setWorking(true);
    setChangeError("");
    const result = await deleteAction(eventId, deleting.id);
    setWorking(false);
    if (result.error) {
      setChangeError(result.error);
      return;
    }
    toast.success("Update deleted");
    setDeleteOpen(false);
    router.refresh();
  };

  return (
    <Card className="py-0">
      <CardContent className="flex flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-primary">
            <Mail aria-hidden="true" className="size-4.5 text-brand-tertiary" />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <p className="font-medium text-primary">Messages to guests</p>
            <p className="text-sm text-tertiary">
              {remindDayBefore
                ? "Everyone going gets a reminder the day before. "
                : "The day-before reminder is off. "}
              <a href={editHref} className="font-medium text-brand-tertiary hover:underline">
                Change
              </a>
            </p>
          </div>
        </div>
        <ReadOnly on={readOnly} className="flex flex-col">
          <Button variant="outline" onClick={() => setOpen(true)}>
            <span className="inline-flex items-center gap-1.5">
              <Send className="size-4" />
              Message guests
            </span>
          </Button>
        </ReadOnly>
        {messages.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-secondary pt-3">
            <p className="text-sm font-medium text-secondary">Sent</p>
            <ul className="flex flex-col gap-2">
              {messages.map((message) => (
                <li key={message.id} className="rounded-lg bg-secondary p-3">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium break-words text-primary">{message.subject}</p>
                      <p className="mt-0.5 text-sm text-tertiary">
                        {KIND_LABELS[message.kind]} · {formatSent(message.created_at)} ·{" "}
                        {message.tag_name ? `${message.tag_name} · ` : ""}
                        {sentTo(message)}
                      </p>
                    </div>
                    {showsOnInvitation(message) && (
                      <ReadOnly on={readOnly} className="contents">
                      <RowActionsMenu
                        label={`More actions for "${message.subject}"`}
                        className="-mt-1 -mr-1 max-sm:size-11"
                        actions={[
                          { id: "edit", label: "Edit", icon: Pencil },
                          { id: "delete", label: "Delete", icon: Trash2, destructive: true },
                        ]}
                        onAction={(id) => {
                          if (id === "edit") {
                            startEdit(message);
                          } else {
                            setDeleting(message);
                            setChangeError("");
                            setDeleteOpen(true);
                          }
                        }}
                      />
                      </ReadOnly>
                    )}
                  </div>
                  {message.body?.trim() && (
                    <p className="mt-2 line-clamp-4 text-sm whitespace-pre-line text-secondary">{message.body}</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>

      <MessageGuestsDialog
        open={open}
        onOpenChange={setOpen}
        eventId={eventId}
        eventTitle={eventTitle}
        hostName={hostName}
        counts={counts}
        totals={totals}
        stopped={stopped}
        tags={tags}
        tagCounts={tagCounts}
        sendAction={sendAction}
      />

      <Dialog open={editOpen} onOpenChange={(next) => !working && setEditOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit update</DialogTitle>
            <DialogDescription>
              {editing && editing.recipients > 0
                ? "This changes the invitation. The email guests got stays the same."
                : "This changes the invitation."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveEdit} className="flex flex-col gap-4">
            {editing?.kind === "message" && (
              <Input
                label="Subject"
                value={editSubject}
                onChange={setEditSubject}
                maxLength={MAX_MESSAGE_SUBJECT_LENGTH}
                isRequired
              />
            )}
            <TextArea
              label={editing?.kind === "message" ? "Message" : "What changed"}
              value={editBody}
              onChange={setEditBody}
              rows={editing?.kind === "message" ? 5 : 3}
              maxLength={MAX_MESSAGE_BODY_LENGTH}
              isRequired
            />
            {changeError && (
              <p role="alert" className="text-sm text-error-primary">
                {changeError}
              </p>
            )}
            <div className="flex gap-2">
              <Button type="submit" disabled={working}>
                <span className="inline-flex items-center gap-1.5">
                  {working && <Loader2 className="size-4 animate-spin" />}
                  {working ? "Saving…" : "Save"}
                </span>
              </Button>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)} disabled={working}>
                Cancel
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this update?"
        description={
          deleting && deleting.recipients > 0
            ? "It comes off the invitation. Guests keep the email they got."
            : "It comes off the invitation."
        }
        phrase={null}
        confirmLabel="Delete update"
        working={working}
        error={changeError || undefined}
        onConfirm={confirmDelete}
      />
    </Card>
  );
}
