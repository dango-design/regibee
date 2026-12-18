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
import { EventTabLink } from "@/components/event-tabs";
import { ReadOnly } from "@/components/read-only";
import { WithEmailPreview } from "@/components/email-pane";
import { AutomaticEmailRow, EmailRow, SentEmailDialog, type SentEmail } from "@/components/sent-email-dialog";
import { SITE_UPDATED_COPY, answerFrom } from "@/lib/action-answer";
import { dayBeforeReminderHtml, guestMessageHtml } from "@/lib/email-templates";
import type { EventEmailDetails } from "@/lib/event-sends";
import { SETTINGS_PART } from "@/lib/event-tabs";
import type { EventGuest } from "@/lib/events";
import { namesOf, recipientsLine } from "@/lib/recipients";
import { deleteEventUpdate, editEventUpdate } from "@/lib/actions/event-messages";
import { CONFIRM_CLOSE_MS, SendConfirmDialog } from "@/components/send-confirm-dialog";
import { MESSAGE_ACTIONS, startHeldSend, type HeldSendActions, type MessageInput } from "@/components/held-send";
import { messageConfirm, type SendConfirm } from "@/lib/send-confirm";
import {
  MAX_MESSAGE_BODY_LENGTH,
  MAX_MESSAGE_SUBJECT_LENGTH,
  MESSAGE_AUDIENCES,
  dayBeforeSubject,
  deleteUpdateText,
  editUpdateText,
  isMessageAudience,
  noEmailNotice,
  postsForEveryone,
  reachesNobody,
  updateNoun,
  updateReach,
  updateReachText,
  type EventMessage,
  type MessageAudience,
} from "@/lib/event-updates";
import { sortTags, type GuestTag } from "@/lib/guest-tags";
import { stoppedNotice } from "@/lib/email-bounces";

/** Checking, holding, sending and undoing a message (src/components/held-send.ts). */
export type MessageActions = HeldSendActions<MessageInput>;

type EditAction = (
  eventId: string,
  messageId: string,
  input: { subject?: string; body: string },
) => Promise<{ error: string | null }>;

type DeleteAction = (eventId: string, messageId: string) => Promise<{ error: string | null }>;

// "Automatic update" is the line Regibee writes when the date, time or place
// changes, so it isn't taken for a message the host wrote.
const KIND_LABELS: Record<EventMessage["kind"], string> = {
  message: "Message",
  change: "Automatic update",
  reminder: "Day-before reminder",
};

function formatSent(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** "Everyone going", or "Family, everyone going" for a message to a tag. */
function audienceLabel(message: EventMessage): string | null {
  const label = isMessageAudience(message.audience) ? MESSAGE_AUDIENCES[message.audience].label : null;
  if (!message.tag_name) return label;
  return label ? `${message.tag_name}, ${label.toLowerCase()}` : message.tag_name;
}

/** Who a sent message went to, as its row says it. */
function sentTo(message: EventMessage, guests: { id: string; name: string }[]): string {
  if (message.audience === "guest" && message.guest_name) return message.guest_name;
  if (message.recipients === 0 && message.kind !== "reminder") return "nobody by email";
  const names = namesOf(guests, message.guest_ids ?? []);
  if (names.length > 0) return recipientsLine(names, message.recipients);
  // From before names were kept: the group, and how many.
  return [audienceLabel(message), recipientsLine([], message.recipients)].filter(Boolean).join(" · ");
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
  actions?: MessageActions;
  /** It was confirmed and is waiting to go. */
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
  actions = MESSAGE_ACTIONS,
  onSent,
}: MessageGuestsDialogProps) {
  const router = useRouter();
  const [audience, setAudience] = useState<MessageAudience>(initialAudience);
  const [subject, setSubject] = useState(`About ${eventTitle}`.slice(0, MAX_MESSAGE_SUBJECT_LENGTH));
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  // The last look before it goes, and the message it's for.
  const [confirm, setConfirm] = useState<SendConfirm | "loading" | null>(null);
  const [confirmError, setConfirmError] = useState("");
  const [held, setHeld] = useState<MessageInput | null>(null);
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

  // Send asks first: who gets it and what it's called (checkEventMessage).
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
    const input: MessageInput = { audience, subject, body, ...(guest ? { guestId: guest.id } : tag ? { tagId: tag.id } : {}) };
    setError("");
    setConfirmError("");
    setHeld(input);
    setConfirm("loading");
    const result = await answerFrom(actions.check(eventId, input), undefined, SITE_UPDATED_COPY);
    if (result.error !== null) {
      setConfirm(null);
      setError(result.error);
      return;
    }
    setConfirm(messageConfirm({ names: result.names, emails: result.emails, subject: input.subject, guest: guest?.name, everyone }));
  };

  // Confirmed: it waits for Undo, then goes (startHeldSend).
  const confirmSend = async () => {
    if (!held) return;
    setSending(true);
    setConfirmError("");
    const result = await answerFrom(
      actions.hold(eventId, held),
      "Your message may have been saved. Copy it, reload the page and look in Messages before you send it again.",
      SITE_UPDATED_COPY,
    );
    if (result.error !== null) {
      setSending(false);
      setConfirmError(result.error);
      return;
    }
    // The question closes first, so focus goes back to the button that
    // opened this dialog when it closes too (CONFIRM_CLOSE_MS). Its buttons
    // stay off until then.
    setConfirm(null);
    setTimeout(() => {
      setSending(false);
      onOpenChange(false);
      setBody("");
      onSent?.();
    }, CONFIRM_CLOSE_MS);
    const toOne = Boolean(guest);
    const toEveryone = everyone;
    startHeldSend({
      eventId,
      heldId: result.heldId,
      emails: result.emails,
      guest: guest?.name,
      actions,
      sentLine: (sent) => sentToast(sent.sent, toOne, toEveryone, sent.posted),
      onDone: () => router.refresh(),
    });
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
    <>
      <Dialog open={open} onOpenChange={(next) => !sending && confirm === null && onOpenChange(next)}>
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
              <Button type="submit" disabled={sending || confirm !== null || nobody}>
                <span className="inline-flex items-center gap-1.5">
                  {confirm === "loading" ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                  {guest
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
  /** The day that reminder goes, as "Sat, Mar 13", while it's still to come. */
  reminderOn?: string | null;
  /** Links to Settings, to turn the reminder on or off. */
  canChangeReminder: boolean;
  /** Everyone on the guest list, to name who got each message and who still sees it. */
  guests?: EventGuest[];
  /** The event's plain link shows no updates: it asks people to join, or hides its address. */
  guestsOnly?: boolean;
  /** What the day-before reminder says about the event, to show it. */
  details?: EventEmailDetails;
  /** The event's guest tags, to send to the guests with one (src/lib/guest-tags.ts). */
  tags?: GuestTag[];
  /** For each tag's id, how many guests with an email each audience reaches among those with the tag. */
  tagCounts?: Record<string, Record<MessageAudience, number>>;
  messageActions?: MessageActions;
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
  reminderOn = null,
  canChangeReminder,
  guests = [],
  guestsOnly = false,
  details,
  tags = [],
  tagCounts = {},
  messageActions = MESSAGE_ACTIONS,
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
  const [viewing, setViewing] = useState<EventMessage | null>(null);

  const reachOf = (message: EventMessage) => updateReach(message, guests, { guestsOnly });
  // Kept while a dialog closes.
  const editingReach = editing && reachOf(editing);
  const deletingReach = deleting && reachOf(deleting);

  const emailOf = (message: EventMessage): SentEmail => {
    const from = hostName?.trim() || "Your host";
    const reach = reachOf(message);
    const ids = message.guest_ids ?? (message.guest_id ? [message.guest_id] : []);
    const recipients = guests.filter((g) => ids.includes(g.id)).map((g) => ({ id: g.id, name: g.name }));
    const audience = audienceLabel(message);
    return {
      subject: message.subject,
      kind: KIND_LABELS[message.kind],
      from: `${from} via Regibee`,
      when: `Sent ${formatSent(message.created_at)}`,
      recipients,
      recipientsNote:
        recipients.length === 0
          ? sentTo(message, guests).replace(/^nobody/, "Nobody")
          : audience && `${audience} · ${recipientsLine([], message.recipients)}`,
      notes: [
        reach ? `${updateReachText(reach)}.` : "",
        message.kind === "change"
          ? "Regibee wrote this when the details changed. Only guests who replied before the change see it on their invitation."
          : "",
        message.edited_at && message.recipients > 0
          ? `Edited ${formatSent(message.edited_at)}. The email guests got has the earlier words.`
          : "",
      ].filter(Boolean),
      html:
        message.kind === "message"
          ? guestMessageHtml({ guestName: "Guest", hostName: from, eventTitle, body: message.body ?? "", rsvpUrl: "#" })
          : message.kind === "reminder" && details
            ? dayBeforeReminderHtml({ guestName: "Guest", hostName: from, event: details, rsvpUrl: "#" })
            : null,
      body: message.body,
    };
  };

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
    const result = await answerFrom(editAction(
      eventId,
      editing.id,
      editing.kind === "message" ? { subject: editSubject, body: editBody } : { body: editBody },
    ));
    setWorking(false);
    if (result.error) {
      setChangeError(result.error);
      return;
    }
    toast.success(`${updateNoun(editing.kind) === "message" ? "Message" : "Update"} saved`);
    setEditOpen(false);
    router.refresh();
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setWorking(true);
    setChangeError("");
    const result = await answerFrom(deleteAction(eventId, deleting.id));
    setWorking(false);
    if (result.error) {
      setChangeError(result.error);
      return;
    }
    toast.success(`${updateNoun(deleting.kind) === "message" ? "Message" : "Update"} deleted`);
    setDeleteOpen(false);
    router.refresh();
  };

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <CardContent className="flex flex-col gap-3 p-5">
        <div className="flex items-start gap-3 max-sm:flex-wrap">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-primary">
            <Mail aria-hidden="true" className="size-4.5 text-brand-tertiary" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1 max-sm:basis-[calc(100%-3rem)]">
            <p className="font-medium text-primary">Messages to guests</p>
            <p className="text-sm text-tertiary">
              {/* A reminder with a day to go shows as a row below instead. */}
              {!remindDayBefore
                ? "The day-before reminder is off. "
                : reminderOn
                  ? "Email everyone, or only some of them."
                  : "Everyone going gets a reminder the day before. "}
              {canChangeReminder && !reminderOn && (
                <EventTabLink
                  tab="settings"
                  part={SETTINGS_PART.emails}
                  className="font-medium text-brand-tertiary hover:underline"
                >
                  Change
                </EventTabLink>
              )}
            </p>
          </div>
          <ReadOnly on={readOnly} className="shrink-0 max-sm:ml-12">
            <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
              <span className="inline-flex items-center gap-1.5">
                <Send className="size-4" />
                Message guests
              </span>
            </Button>
          </ReadOnly>
        </div>
      </CardContent>
      {(reminderOn || messages.length > 0) && (
        <ul className="divide-y divide-secondary border-t border-secondary">
          {reminderOn && (
            <AutomaticEmailRow
              title={dayBeforeSubject(eventTitle)}
              to="everyone going"
              what="Reminder the day before"
              on={reminderOn}
              part={canChangeReminder ? SETTINGS_PART.emails : null}
            />
          )}
          {messages.map((message) => {
            const reach = reachOf(message);
            return (
              <EmailRow
                key={message.id}
                title={message.subject}
                to={sentTo(message, guests)}
                detail={`${KIND_LABELS[message.kind]} · ${formatSent(message.created_at)}`}
                outcome={reach && updateReachText(reach)}
                onOpen={() => setViewing(message)}
                menu={
                  reach && (
                    <ReadOnly on={readOnly} className="contents">
                      <RowActionsMenu
                        label={`More actions for "${message.subject}"`}
                        className="max-sm:size-11"
                        actions={[
                          // New words for an automatic update nobody sees would change nothing.
                          ...(message.kind === "change" && reachesNobody(reach)
                            ? []
                            : [{ id: "edit", label: "Edit", icon: Pencil }]),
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
                  )
                }
              />
            );
          })}
        </ul>
      )}

      <SentEmailDialog email={viewing && emailOf(viewing)} onClose={() => setViewing(null)} />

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
        actions={messageActions}
      />

      <Dialog open={editOpen} onOpenChange={(next) => !working && setEditOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit {editing ? updateNoun(editing.kind) : "message"}</DialogTitle>
            <DialogDescription>
              {editing && editingReach && editUpdateText(editing, editingReach)}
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
        title={`Delete this ${deleting ? updateNoun(deleting.kind) : "message"}?`}
        description={deleting && deletingReach ? deleteUpdateText(deleting, deletingReach) : ""}
        phrase={null}
        confirmLabel={`Delete ${deleting ? updateNoun(deleting.kind) : "message"}`}
        working={working}
        error={changeError || undefined}
        onConfirm={confirmDelete}
      />
    </Card>
  );
}
