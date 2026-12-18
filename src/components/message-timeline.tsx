"use client";

// The Messages tab: every email to guests on one timeline, from the
// invitation to the event (src/lib/message-timeline.ts). What went out is
// above "Today". Below it are drafts, scheduled emails, the reminders Regibee
// sends by itself, and suggestions. "New message" asks what it's for, then
// opens the composer with the guests already chosen.
//
// Every email is a card that opens it, and pointing at one shows who it went
// to (RecipientsHover). A sent or scheduled email opens to show it, with who
// got it. A reminder Regibee sends by itself opens in its editor. A message the
// host sent also shows on the invitation, and its "…" menu edits or deletes
// it there. The demo has no composer, so it passes `onWrite` instead of
// `setup`.

import { useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  BellOff,
  CalendarClock,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleDashed,
  ClipboardList,
  FilePen,
  Loader2,
  Mail,
  MessageSquare,
  Pencil,
  Plus,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Dropdown } from "@/components/base/dropdown/dropdown";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { DayBeforeDialog, dayBeforePreview } from "@/components/day-before-dialog";
import { EventSendComposer, formatSendTime, type ComposerStart, type SendActions } from "@/components/event-send-composer";
import { RecipientsHover, type RecipientsPreview } from "@/components/recipients-hover";
import { RowActionsMenu, type RowAction } from "@/components/row-actions-menu";
import { SentEmailDialog, type SentEmail } from "@/components/sent-email-dialog";
import { answerFrom } from "@/lib/action-answer";
import { canAddGuests, canChangeGuest, canEditEvent, canManageGuests, type EventHostRole } from "@/lib/event-host-roles";
import { canEmail } from "@/lib/guest-emails";
import { eventInvitationHtml, guestMessageHtml } from "@/lib/email-templates";
import {
  defaultGroup,
  defaultSendSubject,
  greetingName,
  guestsInGroup,
  mayWriteSend,
  newMessageContent,
  openSendContent,
  replyNames,
  sendAudience,
  sendFromName,
  sendKindLabel,
  sendPurposes,
  signupNudge,
  usualReminder,
  type EventEmailDetails,
  type EventSendSummary,
  type SendPurpose,
} from "@/lib/event-sends";
import {
  MAX_MESSAGE_BODY_LENGTH,
  MAX_MESSAGE_SUBJECT_LENGTH,
  MESSAGE_AUDIENCES,
  dayBeforeSubject,
  deleteUpdateText,
  editUpdateText,
  isMessageAudience,
  reachesNobody,
  remindableGuests,
  rsvpReminderDays,
  updateNoun,
  updateReach,
  updateReachText,
  type EventMessage,
} from "@/lib/event-updates";
import { formatShortEventDate, type EventGuest } from "@/lib/events";
import type { SendSetup } from "@/lib/events-page-types";
import type { GuestTag } from "@/lib/guest-tags";
import {
  automaticGuests,
  automaticWords,
  invitationSending,
  invitedLine,
  messageTimeline,
  sendTitle,
  sendToLabel,
  skippedIds,
  suggestionWords,
  type AutomaticId,
  type InvitationsItem,
  type Suggestion,
  type TimelineEvent,
  type TimelineItem,
} from "@/lib/message-timeline";
import { namesOf, recipientsLine, sendOutcome, sendRecipients } from "@/lib/recipients";
import { deleteEventUpdate, editEventUpdate } from "@/lib/actions/event-messages";
import {
  cancelEventSend,
  deleteSendDraft,
  dismissSuggestion,
  saveDayBeforeReminder,
  saveReplyReminder,
} from "@/lib/actions/event-sends";
import { cx } from "@/lib/utils/cx";

type ActionResult = { error: string | null };

export interface TimelineActions {
  cancel: (eventId: string, sendId: string) => Promise<ActionResult>;
  deleteDraft: (eventId: string, sendId: string) => Promise<ActionResult>;
  editUpdate: (eventId: string, messageId: string, input: { subject?: string; body: string }) => Promise<ActionResult>;
  deleteUpdate: (eventId: string, messageId: string) => Promise<ActionResult>;
  dismiss: (eventId: string, suggestion: Suggestion, dismissed?: boolean) => Promise<ActionResult>;
  replyReminder: (eventId: string, input: { on: boolean }) => Promise<ActionResult>;
  dayBefore: (eventId: string, input: { on?: boolean; note?: string; skip?: string[] }) => Promise<ActionResult>;
}

const DEFAULT_ACTIONS: TimelineActions = {
  cancel: cancelEventSend,
  deleteDraft: deleteSendDraft,
  editUpdate: editEventUpdate,
  deleteUpdate: deleteEventUpdate,
  dismiss: dismissSuggestion,
  replyReminder: saveReplyReminder,
  dayBefore: saveDayBeforeReminder,
};

export type TimelinePageEvent = TimelineEvent & {
  title: string;
  rsvp_reminder_content?: unknown;
  day_before_note?: string | null;
};

/** More sent rows than this fold, so what's next is still in view. */
const FOLD_FROM = 9;
const KEEP_SHOWN = 6;

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

// "Automatic update" is the line Regibee writes when the date, time or place
// changes, so it isn't taken for a message the host wrote.
const MESSAGE_LABELS: Record<EventMessage["kind"], string> = {
  message: "Message",
  change: "Automatic update",
  reminder: "Day-before reminder",
};

/** Who a message that isn't a send went to, as its row says it. */
function messageTo(message: EventMessage, guests: readonly EventGuest[]): string {
  if (message.audience === "guest" && message.guest_name) return message.guest_name;
  if (message.recipients === 0 && message.kind !== "reminder") return "nobody by email";
  const names = namesOf([...guests], message.guest_ids ?? []);
  if (names.length > 0) return recipientsLine(names, message.recipients);
  // From before names were kept: the group, and how many.
  return [messageAudience(message), recipientsLine([], message.recipients)].filter(Boolean).join(" · ");
}

/** "Everyone going", or "Family, everyone going" for a message to a tag. */
function messageAudience(message: EventMessage): string | null {
  const label = isMessageAudience(message.audience) ? MESSAGE_AUDIENCES[message.audience].label : null;
  if (!message.tag_name) return label;
  return label ? `${message.tag_name}, ${label.toLowerCase()}` : message.tag_name;
}

const PURPOSE_ICONS = {
  invitation: Mail,
  reminder: Bell,
  signup: ClipboardList,
  message: MessageSquare,
  save_the_date: CalendarDays,
} satisfies Record<SendPurpose, unknown>;

export function MessageTimeline({
  eventId,
  event,
  guests,
  sends,
  messages,
  setup,
  details = setup?.details,
  hostName: givenName,
  tags = [],
  signup = null,
  signupsByGuest = {},
  mailedExchange = false,
  guestsOnly = false,
  replyToEmail = null,
  readOnly = false,
  role = "owner",
  actions: overrides,
  sendActions,
  onWrite,
  now,
}: {
  eventId: string;
  event: TimelinePageEvent;
  guests: EventGuest[];
  /** Every send, messages included. */
  sends: EventSendSummary[];
  messages: EventMessage[];
  /** What the composer needs. The demo has none, and passes `onWrite`. */
  setup?: SendSetup;
  details?: EventEmailDetails;
  hostName?: string | null;
  tags?: GuestTag[];
  /** The sign-up sheet, when the event has one that isn't a meal train's. */
  signup?: { signedUp: string[]; open: boolean } | null;
  /** What each guest signed up for, by their id. The day-before reminder lists it. */
  signupsByGuest?: Record<string, string[]>;
  mailedExchange?: boolean;
  /** The event's plain link shows no updates: it asks people to join, or hides its address. */
  guestsOnly?: boolean;
  replyToEmail?: string | null;
  /** For a co-host who can only view, and the support page: everything shows, and nothing changes. */
  readOnly?: boolean;
  /**
   * The viewer's role (src/lib/event-host-roles.ts). One who can only add
   * guests emails the guests they added and changes only their own drafts and
   * scheduled emails. Messages take a host who manages every guest, and the
   * reminders Regibee sends by itself one who can edit the event.
   */
  role?: EventHostRole;
  actions?: Partial<TimelineActions>;
  sendActions?: Partial<SendActions>;
  /** Writes a message without the composer. */
  onWrite?: () => void;
  /** Stories pass a fixed time. */
  now?: Date;
}) {
  const router = useRouter();
  const actions = { ...DEFAULT_ACTIONS, ...overrides };
  const hostName = setup?.hostName ?? (givenName?.trim() || "Your host");
  // Regibee's own reminders go out in the event's or the owner's name, not the viewer's.
  const automaticHostName = setup?.automaticHostName ?? hostName;
  const automaticSetup = setup && { ...setup, hostName: automaticHostName };
  const [composing, setComposing] = useState<ComposerStart | null>(null);
  const [viewing, setViewing] = useState<SentEmail | null>(null);
  // The day-before reminder, with the day it goes.
  const [editingDayBefore, setEditingDayBefore] = useState<string | null>(null);
  const [deletingDraft, setDeletingDraft] = useState<EventSendSummary | null>(null);
  const [working, setWorking] = useState(false);
  const [allShown, setAllShown] = useState(false);
  // The message on the invitation being edited or deleted, kept while its dialog closes.
  const [editing, setEditing] = useState<EventMessage | null>(null);
  const [deleting, setDeleting] = useState<EventMessage | null>(null);

  const managesAll = !readOnly && canManageGuests(role);
  // The guests the viewer can email.
  const yours = useMemo(() => guests.filter((g) => canChangeGuest(role, g)), [guests, role]);
  const signedUp = useMemo(() => new Set(signup?.signedUp ?? []), [signup]);
  const timeline = useMemo(
    () =>
      messageTimeline({
        event,
        guests,
        sends,
        messages,
        signup: signup && { signedUp, open: signup.open },
        mailedExchange,
        // They count the whole guest list.
        noSuggestions: !setup || !managesAll,
        now,
      }),
    [event, guests, sends, messages, signup, signedUp, mailedExchange, setup, managesAll, now],
  );
  const cancelled = Boolean(event.cancelled_at);
  const canWrite = !readOnly && canAddGuests(role) && !cancelled;
  const canEdit = canWrite && canEditEvent(role);
  const canChange = (send: EventSendSummary) => !readOnly && canAddGuests(role) && send.can_change !== false;

  const run = async (action: () => Promise<ActionResult>, done: string, undo?: () => void) => {
    setWorking(true);
    const result = await answerFrom(action());
    setWorking(false);
    if (result.error) toast.error(result.error);
    else if (undo) toast(done, { action: { label: "Undo", onClick: undo } });
    else toast.success(done);
    router.refresh();
    return !result.error;
  };

  // ── Opening the composer ───────────────────────────────────

  /** Guests an invitation can email who haven't had one, sent or scheduled. */
  const scheduled = new Set(
    sends.filter((s) => s.kind === "invitation" && (s.status === "scheduled" || s.status === "sending")).flatMap((s) => s.guestIds),
  );
  const invitable = sendAudience(
    "invitation",
    guests.filter((g) => g.rsvp_status === "pending" && !g.invited_at && !scheduled.has(g.id)),
    undefined,
    guests,
  ).send;
  const toInvite = invitable.filter((g) => canChangeGuest(role, g));

  const write = (purpose: SendPurpose, sendOn: string | null = null) => {
    if (!setup) return;
    if (purpose === "signup") {
      const content = signupNudge(newMessageContent(sends, setup.context), event.title);
      setComposing({ kind: "message", guestIds: [], to: { group: "no_signup", tagId: null }, content, sendOn });
      return;
    }
    setComposing({
      kind: purpose,
      guestIds:
        purpose === "invitation"
          ? toInvite.map((g) => g.id)
          : purpose === "save_the_date"
            ? toInvite.filter((g) => !g.save_the_date_at).map((g) => g.id)
            : // A group holds every host's guests, so someone who can't email them all gets their own by name.
              purpose === "reminder" && !managesAll
              ? remindableGuests(yours, undefined, canEmail).map((g) => g.id)
              : [],
      to: managesAll ? defaultGroup(purpose, guests) : null,
      sendOn,
    });
  };

  const openDraft = (send: EventSendSummary) =>
    setComposing({
      kind: send.kind,
      guestIds: send.guestIds,
      to: send.to ?? null,
      content: send.content,
      draftId: send.id,
      ...(send.status === "scheduled" && { sendAt: send.sendAt }),
    });

  const editReplyReminder = () => {
    if (!event.rsvp_by) return;
    setComposing({
      kind: "reminder",
      guestIds: [],
      to: { group: "pending", tagId: null },
      automatic: {
        rsvpBy: event.rsvp_by,
        today: timeline.today,
        days: rsvpReminderDays(event),
        content: event.rsvp_reminder_content ?? null,
        on: event.auto_rsvp_reminder !== false,
        skip: skippedIds("reply_reminder", event),
      },
    });
  };

  // ── Showing an email ───────────────────────────────────────

  const subjectOf = (send: EventSendSummary) => send.content.subject || defaultSendSubject(send.kind, details?.title ?? event.title);
  const tagName = (id: string | null) => tags.find((t) => t.id === id)?.name ?? null;
  const reachOf = (message: EventMessage) => updateReach(message, guests, { guestsOnly });

  const messageNotes = (message: EventMessage): string[] => {
    const reach = reachOf(message);
    return [
      reach ? `${updateReachText(reach)}.` : "",
      message.edited_at && message.recipients > 0
        ? `Edited on the invitation ${formatDay(message.edited_at)}. The email guests got has the earlier words.`
        : "",
    ].filter(Boolean);
  };

  /** A composer email as a guest by this name gets it. */
  const sendHtml = (from: SendSetup, send: Pick<EventSendSummary, "kind" | "content">, guest: string | undefined, beforeRsvp = false) =>
    eventInvitationHtml({
      guestName: "Guest",
      hostName: from.hostName,
      event: (beforeRsvp && from.detailsBeforeRsvp) || from.details,
      rsvpUrl: "#",
      giftsUrl: "#",
      send: {
        kind: send.kind,
        content: send.content,
        // Each guest's email has their own name. This shows the first one's.
        greeting: greetingName(guest ?? "Alex"),
        designUrl: from.designUrl,
        gifts: from.gifts,
        colors: from.colors,
        // "Null" is whoever sent it, whom the line names as the host.
        replyNames: replyNames(send.content, "", from.replyHosts ?? []),
      },
    });

  const showSend = (send: EventSendSummary, message: EventMessage | null = null) => {
    if (!setup) return;
    // In the name of the host who sent it, not whoever is looking.
    const from = { ...setup, hostName: send.senderName ?? (send.automatic ? automaticHostName : hostName) };
    const group = send.to && send.status !== "sent" ? guestsInGroup(send.to, guests, signedUp) : null;
    const recipients = group
      ? group.map((g) => ({ id: g.id, name: g.name, result: null, bad: false }))
      : sendRecipients(send, guests);
    const reached = recipients.filter((r) => r.result !== "Skipped").length;
    const gone = send.status === "sent" && recipients.length > 0 ? send.sentCount - reached : 0;
    setViewing({
      subject: subjectOf(send),
      kind: sendKindLabel(send.kind),
      from: `${sendFromName(send.content, from.hostName)} via Regibee`,
      when:
        send.status === "scheduled" && send.sendAt
          ? `Goes ${formatSendTime(send.sendAt)}`
          : send.status === "sending"
            ? "Sending…"
            : `${send.automatic ? "Sent by Regibee" : "Sent"} ${formatSendTime(send.sentAt ?? send.createdAt)}`,
      recipients,
      recipientsNote: send.to
        ? sendToLabel(send.to, tagName(send.to.tagId))
        : recipients.length === 0
          ? recipientsLine([], send.sentCount)
          : null,
      notes: [
        group ? "Anyone who joins or leaves this group before then is counted too." : "",
        gone > 0 ? (gone === 1 ? "1 more isn't on the guest list anymore." : `${gone} more aren't on the guest list anymore.`) : "",
        ...(message ? messageNotes(message) : []),
        send.error ?? "",
      ].filter(Boolean),
      html: sendHtml(from, send, recipients[0]?.name),
    });
  };

  /** A reminder Regibee will send, for a host who can't change it. */
  const showAutomatic = (id: AutomaticId, date: string, on: boolean) => {
    if (!details) return;
    const getting = automaticGuests(id, guests, skippedIds(id, event), date).emailed.filter((g) => !g.off);
    const about = {
      kind: "Automatic",
      when: on ? `Goes ${formatShortEventDate(date)}` : "Turned off",
      recipients: getting.map((g) => ({ id: g.id, name: g.name })),
      notes: ["Regibee checks the list again on the day."],
    };
    if (id === "day_before") {
      setViewing({
        ...about,
        subject: dayBeforeSubject(event.title),
        from: `${automaticHostName} via Regibee`,
        recipientsNote: "Everyone going, as of now",
        html: dayBeforePreview({
          details,
          detailsAfterSignup: setup?.detailsAfterSignup,
          hostName: automaticHostName,
          note: event.day_before_note,
          signups: getting[0]?.covers.flatMap((guest) => signupsByGuest[guest] ?? []),
        }),
      });
    } else if (automaticSetup) {
      const content = event.rsvp_reminder_content
        ? openSendContent(event.rsvp_reminder_content, "reminder", automaticSetup.context)
        : usualReminder(sends, automaticSetup.context);
      setViewing({
        ...about,
        subject: content.subject || defaultSendSubject("reminder", automaticSetup.details.title),
        from: `${sendFromName(content, automaticSetup.hostName)} via Regibee`,
        recipientsNote: "Guests who haven't replied, as of now",
        html: sendHtml(automaticSetup, { kind: "reminder", content }, getting[0]?.name, true),
      });
    }
  };

  const showMessage = (message: EventMessage) => {
    const ids = message.guest_ids ?? (message.guest_id ? [message.guest_id] : []);
    const recipients = guests.filter((g) => ids.includes(g.id)).map((g) => ({ id: g.id, name: g.name }));
    const audience = messageAudience(message);
    const sender = message.sender_name ?? (message.sent_by ? hostName : automaticHostName);
    setViewing({
      subject: message.subject,
      kind: MESSAGE_LABELS[message.kind],
      from: `${sender} via Regibee`,
      when: `Sent ${formatDay(message.created_at)}`,
      recipients,
      recipientsNote:
        recipients.length === 0
          ? capital(messageTo(message, guests))
          : audience && `${audience} · ${recipientsLine([], message.recipients)}`,
      notes: [
        ...messageNotes(message),
        ...(message.kind === "change"
          ? ["Regibee wrote this when the details changed. Only guests who replied before the change see it on their invitation."]
          : []),
      ],
      html:
        message.kind === "message"
          ? guestMessageHtml({ guestName: "Guest", hostName: sender, eventTitle: event.title, body: message.body ?? "", rsvpUrl: "#" })
          : message.kind === "reminder" && details
            ? dayBeforePreview({ details, hostName: sender, note: event.day_before_note })
            : null,
      body: message.body,
    });
  };

  // ── Who it went to, on hover ───────────────────────────────

  const sendPreview = (send: EventSendSummary, note: string | null = null): RecipientsPreview => {
    const sent = send.status === "sent";
    const people =
      send.to && !sent
        ? guestsInGroup(send.to, guests, signedUp).map((g) => ({ id: g.id, name: g.name }))
        : sendRecipients(send, guests)
            .filter((r) => r.result !== "Skipped")
            .map((r) => ({ id: r.id, name: r.name, problem: r.bad ? "Bounced" : null }));
    const total = sent ? Math.max(send.sentCount, people.length) : people.length;
    return {
      title: `${sent ? "Sent to" : "For"} ${plural(total, "guest", "guests")}`,
      line: subjectOf(send),
      people,
      more: total - people.length,
      note,
    };
  };

  const messagePreview = (message: EventMessage): RecipientsPreview => {
    const ids = new Set(message.guest_ids ?? (message.guest_id ? [message.guest_id] : []));
    const people = guests.filter((g) => ids.has(g.id)).map((g) => ({ id: g.id, name: g.name }));
    return { title: `Sent to ${plural(people.length, "guest", "guests")}`, line: message.subject, people };
  };

  const automaticPreview = (id: AutomaticId, date: string, on: boolean): RecipientsPreview => {
    const { emailed } = automaticGuests(id, guests, skippedIds(id, event), date);
    const people = emailed.filter((g) => !g.off);
    return {
      title: `${on ? "Would go to" : "It would go to"} ${plural(people.length, "person", "people")} now`,
      line: on ? null : "It's off, so nobody gets it.",
      people,
      note: people.length < emailed.length ? `You left out ${emailed.length - people.length}.` : null,
    };
  };

  // ── Rows ───────────────────────────────────────────────────

  const updateMenu = (message: EventMessage | null, title: string, fromSend: boolean) => {
    const reach = message && reachOf(message);
    if (!message || !reach || !managesAll) return null;
    const gone = reachesNobody(reach);
    const menu: RowAction[] = [
      // New words for an automatic update nobody sees would change nothing.
      ...(message.kind === "change" && gone ? [] : [{ id: "edit", label: "Edit", icon: Pencil }]),
      // A send keeps its row, so deleting a message nobody sees would do nothing.
      ...(fromSend && gone ? [] : [{ id: "delete", label: "Delete", icon: Trash2, destructive: true }]),
    ];
    return (
      <RowActionsMenu
        label={`More actions for "${title}"`}
        className="max-sm:size-11"
        disabled={working}
        actions={menu}
        onAction={(id) => (id === "edit" ? setEditing(message) : setDeleting(message))}
      />
    );
  };

  const sendRow = (send: EventSendSummary, message: EventMessage | null) => {
    const subject = subjectOf(send);
    const title = sendTitle(send, subject);
    const draft = send.status === "draft";
    const sent = send.status === "sent";
    const waiting = !draft && !sent;
    const names = sendRecipients(send, guests)
      .filter((r) => r.result !== "Skipped")
      .map((r) => r.name);
    const label = send.to && sendToLabel(send.to, tagName(send.to.tagId));
    const who = sent
      ? send.sentCount === 0
        ? "Nobody by email"
        : recipientsLine(names, send.sentCount)
      : send.to
        ? `${label}, ${guestsInGroup(send.to, guests, signedUp).length} now`
        : send.guestIds.length === 0
          ? "No guests yet"
          : recipientsLine(names, send.guestIds.length);
    const reach = message && reachOf(message);
    const menu: RowAction[] = draft
      ? [{ id: "delete", label: "Delete draft", icon: Trash2, destructive: true }]
      : send.status === "scheduled"
        ? [
            ...(setup ? [{ id: "edit", label: "Edit", icon: Pencil }] : []),
            { id: "unschedule", label: "Don't send, keep as a draft", icon: Undo2 },
          ]
        : [];
    return (
      <Row
        key={send.id}
        date={draft ? "Draft" : sent ? formatDay(send.sentAt ?? send.createdAt) : send.sendAt ? formatShortDay(send.sendAt) : "Now"}
        icon={draft ? FilePen : waiting ? CalendarClock : CircleCheck}
        tone={sent ? "done" : waiting ? "on" : "quiet"}
        title={title}
        badge={draft ? { label: "Draft" } : waiting ? { label: send.status === "sending" ? "Sending…" : "Scheduled", on: true } : undefined}
        lines={[
          // The host's own subject tells two reminders apart. A message's is its title.
          send.kind !== "message" && send.content.subject ? subject : null,
          sent && label ? `${label}: ${who}` : who,
          waiting && send.sendAt ? `Goes ${formatSendTime(send.sendAt)}` : null,
          send.automatic ? "Sent by Regibee before the RSVP deadline" : null,
          [sent && send.sentCount > 0 ? sendOutcome(send) : "", reach ? updateReachText(reach) : ""].filter(Boolean).join(" · "),
        ]}
        error={sent ? send.error : null}
        preview={sendPreview(send, sent && send.sentCount > 0 ? sendOutcome(send) : null)}
        onOpen={draft ? (canWrite && canChange(send) && setup ? () => openDraft(send) : undefined) : setup ? () => showSend(send, message) : undefined}
        action={
          sent
            ? updateMenu(message, title, true)
            : canChange(send) && (
                <RowActionsMenu
                  label={`More actions for "${title}"`}
                  className="max-sm:size-11"
                  disabled={working}
                  actions={menu}
                  onAction={(id) => {
                    if (id === "delete") setDeletingDraft(send);
                    else if (id === "edit") openDraft(send);
                    else void run(() => actions.cancel(eventId, send.id), "It won't go. It's a draft now.");
                  }}
                />
              )
        }
      />
    );
  };

  const row = (item: TimelineItem): ReactNode => {
    switch (item.type) {
      case "invitations":
        return (
          <InvitationsRow
            key={item.id}
            item={item}
            guests={guests}
            subjectOf={subjectOf}
            previewOf={sendPreview}
            onOpen={setup ? (send) => showSend(send) : undefined}
            onInvite={canWrite && setup && toInvite.length > 0 ? () => write("invitation") : undefined}
            inviting={toInvite.length}
            emailable={invitable.length}
          />
        );
      case "send":
        return sendRow(item.send, item.message);
      case "message": {
        const { message } = item;
        const reach = reachOf(message);
        return (
          <Row
            key={item.id}
            date={formatDay(message.created_at)}
            icon={CircleCheck}
            tone="done"
            title={message.kind === "reminder" ? MESSAGE_LABELS.reminder : message.subject}
            lines={[
              message.kind === "change" ? "Sent by Regibee when the details changed" : null,
              capital(messageTo(message, guests)),
              reach && updateReachText(reach),
            ]}
            preview={messagePreview(message)}
            onOpen={() => showMessage(message)}
            action={updateMenu(message, message.subject, false)}
          />
        );
      }
      case "automatic": {
        const words = automaticWords(item, event);
        const reply = item.id === "reply_reminder";
        // The reminder to reply is drawn from what the composer needs, which the demo has none of.
        const open = !(reply ? setup : details)
          ? undefined
          : !canEdit
            ? () => showAutomatic(item.id, item.date, item.on)
            : reply
              ? editReplyReminder
              : () => setEditingDayBefore(item.date);
        const set = (on: boolean) =>
          run(
            () => (reply ? actions.replyReminder(eventId, { on }) : actions.dayBefore(eventId, { on })),
            on ? "Reminder turned on" : "Reminder turned off",
          );
        return (
          <Row
            key={item.id}
            date={formatShortEventDate(item.date)}
            icon={item.on ? Bell : BellOff}
            tone={item.on ? "on" : "quiet"}
            title={words.title}
            badge={item.on ? { label: "Automatic", on: true } : { label: "Off" }}
            lines={[
              words.who,
              words.why,
              !reply && event.day_before_note ? `Your note: ${event.day_before_note}` : null,
            ]}
            preview={automaticPreview(item.id, item.date, item.on)}
            onOpen={open}
            button={
              canEdit &&
              (item.on ? (
                open && (
                  <Button variant="outline" size="sm" aria-label={`Edit ${words.title.toLowerCase()}`} onClick={open}>
                    Edit
                  </Button>
                )
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Turn on ${words.title.toLowerCase()}`}
                  disabled={working}
                  onClick={() => void set(true)}
                >
                  Turn on
                </Button>
              ))
            }
            action={
              canEdit &&
              item.on && (
                <RowActionsMenu
                  label={`More actions for "${words.title}"`}
                  className="max-sm:size-11"
                  disabled={working}
                  actions={[{ id: "off", label: "Turn off", icon: BellOff }]}
                  onAction={() => void set(false)}
                />
              )
            }
          />
        );
      }
      case "suggestion": {
        const words = suggestionWords(item);
        const purpose: SendPurpose = item.id === "reply_reminder" ? "reminder" : item.id;
        return (
          <Row
            key={`suggestion-${item.id}`}
            date={item.date ? `Around ${formatShortEventDate(item.date).replace(/^\w+, /, "")}` : "Now"}
            icon={CircleDashed}
            tone="quiet"
            title={words.title}
            badge={{ label: "Suggested" }}
            lines={[words.who, words.why]}
            button={
              <Button
                variant="outline"
                size="sm"
                aria-label={`Write ${words.title.toLowerCase()}`}
                onClick={() => write(purpose, item.date)}
              >
                Write
              </Button>
            }
            action={
              item.id !== "invitation" &&
              canEdit && (
                <RowActionsMenu
                  label={`More actions for "${words.title}"`}
                  className="max-sm:size-11"
                  disabled={working}
                  actions={[{ id: "dismiss", label: "Remove suggestion", icon: X }]}
                  onAction={() =>
                    void run(
                      () => actions.dismiss(eventId, item.id),
                      "Suggestion removed",
                      () => void run(() => actions.dismiss(eventId, item.id, false), "Suggestion back"),
                    )
                  }
                />
              )
            }
          />
        );
      }
      case "event":
        return <Row key={item.id} date={formatShortEventDate(item.date)} icon={CalendarDays} tone="on" title={event.title} last />;
    }
  };

  const folded = !allShown && timeline.past.length >= FOLD_FROM ? timeline.past.length - KEEP_SHOWN : 0;

  return (
    <Card className="py-0">
      <CardContent className="p-5 sm:p-6">
        <div className="mb-6 flex items-center justify-between gap-3">
          <h2 className="text-xl font-semibold text-primary">Messages</h2>
          {canWrite &&
            (setup ? (
              <Dropdown.Root>
                <Button disabled={working}>
                  <span className="inline-flex items-center gap-1.5">
                    <Plus aria-hidden="true" className="size-4" />
                    New message
                  </span>
                </Button>
                <Dropdown.Popover placement="bottom end" className="w-auto min-w-72 max-w-80">
                  <Dropdown.Menu aria-label="New message" selectionMode="none" onAction={(key) => write(key as SendPurpose)}>
                    {sendPurposes(setup.details, role).map((purpose) => (
                      <Dropdown.Item
                        key={purpose.id}
                        id={purpose.id}
                        icon={PURPOSE_ICONS[purpose.id]}
                        label={purpose.label}
                        description={purpose.hint}
                      />
                    ))}
                  </Dropdown.Menu>
                </Dropdown.Popover>
              </Dropdown.Root>
            ) : (
              onWrite &&
              mayWriteSend(role, { kind: "message" }) && (
                <Button onClick={onWrite}>
                  <span className="inline-flex items-center gap-1.5">
                    <Plus aria-hidden="true" className="size-4" />
                    New message
                  </span>
                </Button>
              )
            ))}
        </div>

        {folded > 0 && (
          <Button variant="ghost" size="sm" className="mb-4 -ml-2" onClick={() => setAllShown(true)}>
            {`Show ${plural(folded, "earlier message", "earlier messages")}`}
          </Button>
        )}
        <ol aria-label="Sent" className="flex flex-col">
          {timeline.past.slice(folded).map(row)}
        </ol>
        <p className="mt-5 mb-5 flex items-center gap-3 text-sm font-semibold text-brand-secondary">
          {`Today, ${formatShortEventDate(timeline.today).replace(/^\w+, /, "")}`}
          <span aria-hidden="true" className="h-px flex-1 bg-brand-solid/30" />
        </p>
        {timeline.upcoming.length > 0 ? (
          <ol aria-label="Coming up" className="flex flex-col">
            {timeline.upcoming.map(row)}
          </ol>
        ) : (
          <p className="text-sm text-tertiary">Nothing is scheduled.</p>
        )}
      </CardContent>

      {composing && setup && (
        <EventSendComposer
          open
          onOpenChange={(open) => !open && setComposing(null)}
          eventId={eventId}
          guests={yours}
          role={role}
          setup={composing.automatic && automaticSetup ? automaticSetup : setup}
          start={composing}
          sends={sends}
          messages={messages}
          tags={tags}
          signedUp={signup?.signedUp}
          replyToEmail={replyToEmail}
          actions={sendActions}
        />
      )}

      {editingDayBefore && details && (
        <DayBeforeDialog
          open
          onOpenChange={(open) => !open && setEditingDayBefore(null)}
          eventId={eventId}
          event={event}
          date={editingDayBefore}
          guests={guests}
          signupsByGuest={signupsByGuest}
          hostName={automaticHostName}
          details={details}
          detailsAfterSignup={setup?.detailsAfterSignup}
          save={actions.dayBefore}
        />
      )}

      <SentEmailDialog email={viewing} onClose={() => setViewing(null)} />

      <ConfirmDeleteDialog
        open={deletingDraft !== null}
        onOpenChange={(open) => !open && setDeletingDraft(null)}
        title="Delete this draft?"
        description="It won't be sent."
        phrase={null}
        confirmLabel="Delete draft"
        working={working}
        onConfirm={async () => {
          if (!deletingDraft) return;
          await run(() => actions.deleteDraft(eventId, deletingDraft.id), "Draft deleted");
          setDeletingDraft(null);
        }}
      />

      <UpdateDialogs
        eventId={eventId}
        editing={editing}
        deleting={deleting}
        onClose={() => {
          setEditing(null);
          setDeleting(null);
        }}
        reachOf={reachOf}
        edit={actions.editUpdate}
        remove={actions.deleteUpdate}
      />
    </Card>
  );
}

function formatShortDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

/**
 * One row: its day on the left, a line joining it to the next, and what it is.
 * One that opens something is a card, with an arrow. A click anywhere on it
 * opens it, and pointing at it shows who it's for (`preview`). Its own buttons
 * need `card-action` to stay on top of that. On a phone the day sits above the
 * title.
 */
function Row({
  date,
  icon: Icon,
  tone,
  title,
  badge,
  lines = [],
  error,
  preview = null,
  onOpen,
  button,
  action,
  children,
  last = false,
}: {
  date: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" }>;
  /** "done" went out, "on" will go by itself, "quiet" won't go until the host does something. */
  tone: "done" | "on" | "quiet";
  title: string;
  badge?: { label: string; on?: boolean };
  lines?: (string | null | false | undefined)[];
  error?: string | null;
  preview?: RecipientsPreview | null;
  onOpen?: () => void;
  /** Its main button, such as Edit. On a phone it goes under the words, which have no room beside it. */
  button?: ReactNode;
  /** The "…" menu. */
  action?: ReactNode;
  /** Rows inside the card, such as each sending of the invitations. */
  children?: ReactNode;
  last?: boolean;
}) {
  const card = useRef<HTMLDivElement>(null);
  return (
    <li className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[6.5rem_1.25rem_minmax(0,1fr)]">
      {/* The server can be in another time zone than the host. */}
      <span suppressHydrationWarning className="pt-3.5 text-right text-sm text-tertiary max-sm:hidden">
        {date}
      </span>
      <span className="flex flex-col items-center">
        <Icon
          aria-hidden="true"
          className={cx(
            "mt-3.5 size-5 shrink-0",
            tone === "done" ? "text-success-primary" : tone === "on" ? "text-brand-tertiary" : "text-quaternary",
          )}
        />
        {!last && <span aria-hidden="true" className="-mb-2.5 mt-1 w-px flex-1 bg-border-secondary" />}
      </span>
      <div
        ref={card}
        className={cx(
          "mb-3 min-w-0 rounded-xl border",
          onOpen || children ? "border-secondary shadow-xs" : "border-transparent",
          onOpen && OPENS,
        )}
      >
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-1 gap-y-2 px-4 py-3 sm:flex sm:gap-1">
          <div className="min-w-0 flex-1 text-sm text-tertiary sm:mr-2">
            <p suppressHydrationWarning className="sm:hidden">
              {date}
            </p>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-md font-medium text-primary">
              {onOpen ? (
                <RecipientsHover preview={preview} anchor={card}>
                  <button type="button" onClick={onOpen} className="card-link min-w-0 cursor-pointer text-left break-words">
                    {title}
                  </button>
                </RecipientsHover>
              ) : (
                <span className="min-w-0 break-words">{title}</span>
              )}
              {badge && (
                <span
                  className={cx(
                    "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium",
                    badge.on ? "bg-brand-primary text-brand-secondary" : "bg-secondary text-secondary",
                  )}
                >
                  {badge.label}
                </span>
              )}
            </p>
            {lines.filter(Boolean).map((line) => (
              <p key={line as string} suppressHydrationWarning className="mt-0.5 break-words">
                {line}
              </p>
            ))}
            {error && <p className="mt-0.5 text-error-primary">{error}</p>}
          </div>
          {button && <div className="card-action shrink-0 max-sm:col-span-2 max-sm:row-start-2">{button}</div>}
          {action && <div className="card-action -mr-2 shrink-0 max-sm:-mt-2 sm:mr-0">{action}</div>}
          {onOpen && <ChevronRight aria-hidden="true" className="mt-1.5 ml-2 size-4 shrink-0 text-quaternary max-sm:hidden" />}
        </div>
        {children}
      </div>
    </li>
  );
}

/** A card, or a row in one, that opens something. The focus ring is on all of it. */
const OPENS =
  "relative cursor-pointer transition duration-150 hover:border-primary hover:bg-primary_hover has-[.card-link:focus-visible]:outline-2 has-[.card-link:focus-visible]:outline-focus-ring";

/**
 * Every invitation in one card, since a host often sends them a few at a time.
 * Each sending is a row of its own, with who got it, that opens its email.
 * Guests invited another way are the last row, which lists them. With one
 * sending and nobody else, the whole card opens it.
 */
function InvitationsRow({
  item,
  guests,
  subjectOf,
  previewOf,
  onOpen,
  onInvite,
  inviting,
  emailable,
}: {
  item: InvitationsItem;
  guests: EventGuest[];
  subjectOf: (send: EventSendSummary) => string;
  previewOf: (send: EventSendSummary, note?: string | null) => RecipientsPreview;
  onOpen?: (send: EventSendSummary) => void;
  /** Writes to the guests not invited yet. Missing when nobody is left or the viewer can't. */
  onInvite?: () => void;
  inviting: number;
  /** Guests not invited yet an email can reach, whoever added them. */
  emailable: number;
}) {
  const { sends } = item;
  const only = sends.length === 1 && item.otherWays === 0 ? sends[0] : null;
  const onlySent = only && invitationSending(only, guests);
  const unreachable = Math.max(item.notInvited.length - emailable, 0);
  const errors = [...new Set(sends.map((s) => s.error).filter(Boolean))].join(" ");
  const others = new Set(item.otherGuests);
  const left = item.notInvited.length > 0 && (
    <p className="border-t border-secondary px-4 py-3 text-sm font-medium text-warning-primary">
      {item.notInvited.length === 1 ? "1 guest isn't invited yet" : `${item.notInvited.length} guests aren't invited yet`}
      {/* The button only counts guests an email can reach, and that the viewer can invite. */}
      {unreachable > 0 && <span className="font-normal text-tertiary">{` · ${unreachable} can't be emailed`}</span>}
    </p>
  );
  return (
    <Row
      date={formatDay(item.at)}
      icon={CircleCheck}
      tone="done"
      title="Invitation"
      lines={
        only && onlySent
          ? [only.content.subject ? subjectOf(only) : null, recipientsLine(onlySent.names, only.sentCount, NAMES_SHOWN), onlySent.outcome]
          : [invitedLine(item)]
      }
      error={errors || null}
      preview={only && previewOf(only, onlySent?.outcome)}
      onOpen={only && onOpen ? () => onOpen(only) : undefined}
      button={
        onInvite && (
          <Button variant="outline" size="sm" aria-label={`Invite ${plural(inviting, "guest", "guests")}`} onClick={onInvite}>
            {`Invite ${inviting}`}
          </Button>
        )
      }
    >
      {only ? (
        left || undefined
      ) : (
        <>
          <ul aria-label="Invitations">
            {sends.map((send) => (
              <Sending key={send.id} send={send} guests={guests} previewOf={previewOf} onOpen={onOpen && (() => onOpen(send))} />
            ))}
            {item.otherWays > 0 && (
              <OtherWays count={item.otherWays} alone={sends.length === 0} people={guests.filter((g) => others.has(g.id))} />
            )}
          </ul>
          {left}
        </>
      )}
    </Row>
  );
}

/** Names on a row before "and 12 others". */
const NAMES_SHOWN = 5;

/** One sending of invitations: when, how many, who, and how it went. */
function Sending({
  send,
  guests,
  previewOf,
  onOpen,
}: {
  send: EventSendSummary;
  guests: EventGuest[];
  previewOf: (send: EventSendSummary, note?: string | null) => RecipientsPreview;
  onOpen?: () => void;
}) {
  const row = useRef<HTMLLIElement>(null);
  const { names, outcome } = invitationSending(send, guests);
  const title = `Emailed ${plural(send.sentCount, "guest", "guests")} on ${formatDay(send.sentAt ?? send.createdAt)}`;
  return (
    <li ref={row} className={cx("flex items-center gap-3 border-t border-secondary px-4 py-3 text-sm text-tertiary", onOpen && OPENS)}>
      <div className="min-w-0 flex-1">
        {onOpen ? (
          <RecipientsHover preview={previewOf(send, outcome)} anchor={row}>
            <button type="button" suppressHydrationWarning onClick={onOpen} className="card-link cursor-pointer text-left font-medium text-primary">
              {title}
            </button>
          </RecipientsHover>
        ) : (
          <p suppressHydrationWarning className="font-medium text-primary">
            {title}
          </p>
        )}
        {send.content.subject && <p className="mt-0.5 break-words">{send.content.subject}</p>}
        {names.length > 0 && <p className="mt-0.5 break-words">{recipientsLine(names, send.sentCount, NAMES_SHOWN)}</p>}
        {outcome && <p className="mt-0.5">{outcome}</p>}
      </div>
      {onOpen && <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-quaternary max-sm:hidden" />}
    </li>
  );
}

/** Guests invited with no email from Messages. There's no email to open, so it opens the list of their names. */
function OtherWays({ count, alone, people }: { count: number; alone: boolean; people: EventGuest[] }) {
  const row = useRef<HTMLLIElement>(null);
  const [open, setOpen] = useState(false);
  const title = `${plural(count, "guest", "guests")} invited ${alone ? "" : "another way"}`.trim();
  const names = people.map((g) => g.name);
  return (
    <li ref={row} className={cx("flex items-center gap-3 border-t border-secondary px-4 py-3 text-sm text-tertiary", OPENS)}>
      <div className="min-w-0 flex-1">
        <RecipientsHover
          preview={open ? null : { title, people: people.map((g) => ({ id: g.id, name: g.name })) }}
          anchor={row}
        >
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="card-link cursor-pointer text-left font-medium text-primary"
          >
            {title}
          </button>
        </RecipientsHover>
        <p className="mt-0.5">By text, in person or by mail, or by an older email</p>
        <p className="mt-0.5 break-words">{open ? names.join(", ") : recipientsLine(names, count, NAMES_SHOWN)}</p>
      </div>
      <ChevronDown aria-hidden="true" className={cx("size-4 shrink-0 text-quaternary transition", open && "rotate-180")} />
    </li>
  );
}

/** Editing or deleting a message on the invitation. The emails stay as they were sent. */
function UpdateDialogs({
  eventId,
  editing: nextEditing,
  deleting: nextDeleting,
  onClose,
  reachOf,
  edit,
  remove,
}: {
  eventId: string;
  editing: EventMessage | null;
  deleting: EventMessage | null;
  onClose: () => void;
  reachOf: (message: EventMessage) => ReturnType<typeof updateReach>;
  edit: TimelineActions["editUpdate"];
  remove: TimelineActions["deleteUpdate"];
}) {
  const router = useRouter();
  // Kept while a dialog closes, so its words don't vanish first.
  const [editing, setEditing] = useState<EventMessage | null>(null);
  const [deleting, setDeleting] = useState<EventMessage | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  if (nextEditing && nextEditing !== editing) {
    setEditing(nextEditing);
    setSubject(nextEditing.subject);
    setBody(nextEditing.body ?? "");
    setError("");
  }
  if (nextDeleting && nextDeleting !== deleting) {
    setDeleting(nextDeleting);
    setError("");
  }
  const close = () => {
    onClose();
    setEditing(null);
  };

  const finish = async (action: Promise<ActionResult>, message: EventMessage, done: string) => {
    setWorking(true);
    setError("");
    const result = await answerFrom(action);
    setWorking(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    toast.success(`${updateNoun(message.kind) === "message" ? "Message" : "Update"} ${done}`);
    onClose();
    router.refresh();
  };

  const editingReach = editing && reachOf(editing);
  const deletingReach = deleting && reachOf(deleting);
  return (
    <>
      <Dialog open={nextEditing !== null} onOpenChange={(open) => !open && !working && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit {editing ? updateNoun(editing.kind) : "message"}</DialogTitle>
            <DialogDescription>{editing && editingReach && editUpdateText(editing, editingReach)}</DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!editing) return;
              void finish(edit(eventId, editing.id, editing.kind === "message" ? { subject, body } : { body }), editing, "saved");
            }}
          >
            {editing?.kind === "message" && (
              <Input label="Subject" value={subject} onChange={setSubject} maxLength={MAX_MESSAGE_SUBJECT_LENGTH} isRequired />
            )}
            <TextArea
              label={editing?.kind === "message" ? "Message" : "What changed"}
              value={body}
              onChange={setBody}
              rows={editing?.kind === "message" ? 5 : 3}
              maxLength={MAX_MESSAGE_BODY_LENGTH}
              isRequired
            />
            {error && (
              <p role="alert" className="text-sm text-error-primary">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <Button type="submit" disabled={working}>
                <span className="inline-flex items-center gap-1.5">
                  {working && <Loader2 className="size-4 animate-spin" />}
                  {working ? "Saving…" : "Save"}
                </span>
              </Button>
              <Button type="button" variant="outline" onClick={close} disabled={working}>
                Cancel
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={nextDeleting !== null}
        onOpenChange={(open) => !open && !working && onClose()}
        title={`Delete this ${deleting ? updateNoun(deleting.kind) : "message"}?`}
        description={deleting && deletingReach ? deleteUpdateText(deleting, deletingReach) : ""}
        phrase={null}
        confirmLabel={`Delete ${deleting ? updateNoun(deleting.kind) : "message"}`}
        working={working}
        error={error || undefined}
        onConfirm={async () => {
          if (deleting) await finish(remove(eventId, deleting.id), deleting, "deleted");
        }}
      />
    </>
  );
}
