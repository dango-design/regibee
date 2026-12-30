// An email that went to guests, ready for SentEmailDialog, with who got it. The
// Messages tab shows it for everyone it reached, and a guest's details for
// that guest alone, greeting them. The dialog opens the copy Regibee kept
// (openSaved). What's drawn here, from the event as it is now, is for an email
// with no copy, and for one that hasn't gone yet.

import { dayBeforePreview } from "@/components/day-before-dialog";
import { dayBeforeReply } from "@/lib/message-timeline";
import { formatSendTime } from "@/components/event-send-composer";
import type { SavedEmail, SentEmail } from "@/components/sent-email-dialog";
import { plainEventLinks, type PlainEventLinks } from "@/lib/plain-event-links";
import { eventInvitationHtml, guestMessageHtml } from "@/lib/email-templates";
import {
  defaultSendSubject,
  guestsInGroup,
  replyNames,
  sendFromName,
  sendKindLabel,
  type EventEmailDetails,
  type EventSendSummary,
} from "@/lib/event-sends";
import {
  MESSAGE_AUDIENCES,
  isMessageAudience,
  updateReach,
  updateReachText,
  type EventMessage,
} from "@/lib/event-updates";
import { googleCalendarUrl, type EventGuest } from "@/lib/events";
import type { SendSetup } from "@/lib/events-page-types";
import { hadAnswered, readerOf } from "@/lib/guest-sent-emails";
import type { GuestTag } from "@/lib/guest-tags";
import { sendToLabel } from "@/lib/message-timeline";
import { namesOf, recipientsLine, sendRecipients } from "@/lib/recipients";

/** What drawing an event's emails again takes. */
export interface SentEmailContext {
  event: { slug: string; title: string; day_before_note?: string | null } & Parameters<typeof googleCalendarUrl>[0];
  guests: EventGuest[];
  /** What the composer needs. The demo has none, so its sends can't be drawn. */
  setup?: SendSetup;
  details?: EventEmailDetails;
  /** The viewer's name for the event's emails, for one whose sender isn't known. */
  hostName: string;
  tags: GuestTag[];
  signedUp: ReadonlySet<string>;
  /** The event's plain link shows no updates: it asks people to join, or hides its address. */
  guestsOnly: boolean;
  /** Opens the copy Regibee kept of an email that went. The demo and stories have none. */
  openSaved?: OpenSavedEmail;
}

/** openSentEmail in src/lib/actions/event-sends.ts, for one event. */
export type OpenSavedEmail = (which: {
  sendId?: string;
  messageId?: string;
  guestId?: string | null;
}) => Promise<{ error: null; email: SavedEmail | null } | { error: string }>;

// "Automatic update" is the line Regibee writes when the date, time or place
// changes, so it isn't taken for a message the host wrote.
export const MESSAGE_LABELS: Record<EventMessage["kind"], string> = {
  message: "Message",
  change: "Automatic update",
  reminder: "Day-before reminder",
};

export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** "Everyone going", or "Family, everyone going" for a message to a tag. */
function messageAudience(message: EventMessage): string | null {
  const label = isMessageAudience(message.audience) ? MESSAGE_AUDIENCES[message.audience].label : null;
  if (!message.tag_name) return label;
  return label ? `${message.tag_name}, ${label.toLowerCase()}` : message.tag_name;
}

/** Who a message that isn't a send went to, as its row says it. */
export function messageTo(message: EventMessage, guests: readonly EventGuest[]): string {
  if (message.audience === "guest" && message.guest_name) return message.guest_name;
  if (message.recipients === 0 && message.kind !== "reminder") return "nobody by email";
  const names = namesOf([...guests], message.guest_ids ?? []);
  if (names.length > 0) return recipientsLine(names, message.recipients);
  // From before names were kept: the group, and how many.
  return [messageAudience(message), recipientsLine([], message.recipients)].filter(Boolean).join(" · ");
}

function messageNotes(message: EventMessage, { guests, guestsOnly }: SentEmailContext): string[] {
  const reach = updateReach(message, guests, { guestsOnly });
  return [
    reach ? `${updateReachText(reach)}.` : "",
    message.edited_at && message.recipients > 0
      ? `Edited on the invitation ${formatDay(message.edited_at)}. The email guests got has the earlier words.`
      : "",
  ].filter(Boolean);
}

/** Null for the calendar when the event has no date. */
export type DrawnLinks = PlainEventLinks & { calendarUrl: string | null };

/** Where a drawn email's links go. The demo's and stories' events have no real page, so theirs go nowhere. */
export function linksFor({ event, openSaved }: Pick<SentEmailContext, "event" | "openSaved">): DrawnLinks | null {
  if (!openSaved) return null;
  const links = plainEventLinks(event.slug, window.location.origin);
  return { ...links, calendarUrl: googleCalendarUrl(event, links.rsvpUrl) };
}

/** A composer email, greeting one guest. Without `links`, its links go nowhere. `beforeRsvp` draws it as a guest who hasn't replied gets it, who may not see the full address. */
export function sendHtml(
  from: SendSetup,
  send: Pick<EventSendSummary, "kind" | "content">,
  greeting: string,
  beforeRsvp: boolean,
  links: DrawnLinks | null = null,
): string {
  return eventInvitationHtml({
    guestName: "Guest",
    hostName: from.hostName,
    event: (beforeRsvp && from.detailsBeforeRsvp) || from.details,
    rsvpUrl: links?.rsvpUrl ?? "#",
    giftsUrl: links?.giftsUrl(from.gifts, send.content.giftsVia) ?? "#",
    send: {
      kind: send.kind,
      content: send.content,
      greeting,
      designUrl: from.designUrl,
      gifts: from.gifts,
      colors: from.colors,
      // "Null" is whoever sent it, whom the line names as the host.
      replyNames: replyNames(send.content, "", from.replyHosts ?? []),
    },
  });
}

/**
 * A send, sent or waiting. With `only`, just that guest's copy. Null when
 * there's nothing to draw it from.
 */
export function emailFromSend(
  context: SentEmailContext,
  send: EventSendSummary,
  message: EventMessage | null = null,
  only: EventGuest | null = null,
): SentEmail | null {
  const { event, guests, setup, details, tags, signedUp } = context;
  if (!setup) return null;
  // In the name of the host who sent it, not whoever is looking.
  const sender = send.senderName ?? ((send.automatic && setup.automaticHostName) || setup.hostName);
  const group = send.to && send.status !== "sent" ? guestsInGroup(send.to, guests, signedUp) : null;
  const everyone = group
    ? group.map((g) => ({ id: g.id, name: g.name, result: null, bad: false }))
    : sendRecipients(send, guests);
  const recipients = only ? everyone.filter((r) => r.id === only.id) : everyone;
  const reached = everyone.filter((r) => r.result !== "Skipped").length;
  // Each guest's email has their own name. For everyone's, this shows the first one's who got it.
  const firstId = recipients.find((r) => r.result !== "Skipped")?.id;
  const shown = only ?? guests.find((g) => g.id === firstId);
  const reader = shown && readerOf(shown, guests, send.status === "sent" ? Object.keys(send.results ?? {}) : send.guestIds);
  const sentAt = send.status === "sent" ? (send.sentAt ?? send.createdAt) : null;
  const beforeRsvp = !reader || !hadAnswered(reader.to, { kind: send.kind, sentAt });
  const gone = !only && send.status === "sent" && everyone.length > 0 ? send.sentCount - reached : 0;
  return {
    subject: send.content.subject || defaultSendSubject(send.kind, details?.title ?? event.title),
    kind: sendKindLabel(send.kind),
    from: `${sendFromName(send.content, sender)} via Regibee`,
    when:
      send.status === "scheduled" && send.sendAt
        ? `Goes ${formatSendTime(send.sendAt)}`
        : send.status === "sending"
          ? "Sending…"
          : `${send.automatic ? "Sent by Regibee" : "Sent"} ${formatSendTime(send.sentAt ?? send.createdAt)}`,
    recipients,
    recipientsNote: only
      ? null
      : send.to
        ? sendToLabel(send.to, tags.find((t) => t.id === send.to?.tagId)?.name ?? null)
        : recipients.length === 0
          ? recipientsLine([], send.sentCount)
          : null,
    notes: [
      group ? "Anyone who joins or leaves this group before then is counted too." : "",
      gone > 0 ? (gone === 1 ? "1 more isn't on the guest list anymore." : `${gone} more aren't on the guest list anymore.`) : "",
      ...(message ? messageNotes(message, context) : []),
      (!only && send.error) || "",
    ].filter(Boolean),
    html: sendHtml({ ...setup, hostName: sender }, send, reader?.greeting ?? "Alex", beforeRsvp, linksFor(context)),
    ...(send.status === "sent" &&
      context.openSaved && { openSaved: () => context.openSaved!({ sendId: send.id, guestId: shown?.id ?? null }) }),
  };
}

/** A change notice, a day-before reminder, or a message that isn't a send. With `only`, just that guest's copy. */
export function emailFromMessage(context: SentEmailContext, message: EventMessage, only: EventGuest | null = null): SentEmail {
  const { event, guests, setup, details } = context;
  // Regibee's own go in the owner's name. The rest go in the name of the host who sent them.
  const hostName = message.sender_name ?? ((!message.sent_by && setup?.automaticHostName) || context.hostName);
  const ids = message.guest_ids ?? (message.guest_id ? [message.guest_id] : []);
  const recipients = (only ? [only] : guests.filter((g) => ids.includes(g.id))).map((g) => ({ id: g.id, name: g.name }));
  const audience = messageAudience(message);
  const guestName = only?.name ?? "Guest";
  return {
    subject: message.subject,
    kind: MESSAGE_LABELS[message.kind],
    from: `${hostName} via Regibee`,
    when: `Sent ${formatDay(message.created_at)}`,
    recipients,
    recipientsNote: only
      ? null
      : recipients.length === 0
        ? capital(messageTo(message, guests))
        : audience && `${audience} · ${recipientsLine([], message.recipients)}`,
    notes: [
      ...messageNotes(message, context),
      ...(message.kind === "change"
        ? ["Regibee wrote this when the details changed. Only guests who replied before the change see it on their invitation."]
        : []),
    ],
    html:
      message.kind === "message"
        ? guestMessageHtml({ guestName, hostName, eventTitle: event.title, body: message.body ?? "", rsvpUrl: linksFor(context)?.rsvpUrl ?? "#" })
        : message.kind === "reminder" && details
          ? dayBeforePreview({ links: linksFor(context), details, setup, hostName, note: event.day_before_note, reply: only && ["yes", "maybe"].includes(only.rsvp_status) ? dayBeforeReply(only.id, [only]) : undefined })
          : null,
    body: message.body,
    ...(message.recipients > 0 &&
      context.openSaved && {
        openSaved: () => context.openSaved!({ messageId: message.id, guestId: only?.id ?? recipients[0]?.id ?? null }),
      }),
  };
}
