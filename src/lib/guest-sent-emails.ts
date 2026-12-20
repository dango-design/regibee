// The emails one guest got, for their timeline in the host's guest details:
// invitations, reminders and messages from the composer (event_sends), and
// change notices, day-before reminders and older messages (event_messages).
// Each one opens the email. Only hosts see it.
//
// Only relative imports of shared files, so the phone app can share it.

import { greetingName, type EventSendSummary } from "./event-sends.ts";
import type { EventMessage } from "./event-updates.ts";
import { canEmail } from "./guest-emails.ts";
import { familySendCell, type SendResult, type TableGuest } from "./guest-table.ts";
import { familyOf, reachGreeting, type HouseholdRow } from "./households.ts";

export interface GuestEmail {
  /** Where it's kept, and so how to open it. */
  type: "send" | "message";
  id: string;
  /** "Invitation sent", or "Message sent: Parking". */
  label: string;
  at: string;
  /** How it went, or null when that isn't recorded: change notices and older messages. */
  result: SendResult | null;
  /** A reminder, which has its own picture on the timeline. */
  reminder: boolean;
}

const SEND_LABELS = {
  invitation: "Invitation sent",
  save_the_date: "Save the date sent",
  reminder: "Reminder sent",
} as const;

const messageLabel = (subject: string) => (subject.trim() ? `Message sent: ${subject.trim()}` : "Message sent");

/**
 * Whether a guest had answered when an email went, or has now, for one that
 * hasn't gone (`sentAt` null). The host can keep the full address from guests
 * until they do, so showing a sent email again must go by the answer they had
 * then, not the one they have now. `responded_at` is the latest answer: for a
 * guest who changed theirs since, the first one isn't known, so this says no
 * and the address stays out. A reminder only goes to guests who haven't answered.
 */
export function hadAnswered(
  guest: { rsvp_status: string; responded_at?: string | null },
  send: { kind: EventSendSummary["kind"]; sentAt: string | null },
): boolean {
  if (guest.rsvp_status === "pending" || send.kind === "reminder") return false;
  if (!send.sentAt) return true;
  return Boolean(guest.responded_at) && Date.parse(guest.responded_at as string) < Date.parse(send.sentAt);
}

/** A guest as working out whose email reached them needs. */
type Reader = HouseholdRow & { name: string; email: string | null; email_hidden?: boolean; unnamed?: boolean | null; is_kid?: boolean | null };

/**
 * Whose address a send's email to `guest` went to, and how it greets them.
 * Someone with no address of their own, like a child, got it through a family
 * member, whose email names both (reachFamilies in src/lib/households.ts).
 * The reply that decides the address in it is that family member's.
 * `guestIds` is who the send is recorded as reaching, or who it's for before
 * it goes. A family member the host didn't pick isn't in it, though the email
 * went to them.
 */
export function readerOf<G extends Reader>(
  guest: G,
  everyone: readonly G[],
  guestIds: readonly string[],
): { to: G; greeting: string } {
  const inSend = (g: G) => g.id === guest.id || guestIds.includes(g.id);
  const family = familyOf(guest, everyone);
  const emailed = family.filter((g) => canEmail(g));
  const to = canEmail(guest) ? guest : (emailed.find(inSend) ?? emailed[0] ?? guest);
  const covers = [to, ...family.filter((g) => g.id !== to.id && !canEmail(g) && inSend(g))];
  const greeting = greetingName(
    reachGreeting({ to, covers }),
    covers.map((g) => ({ name: g.name, kid: g.is_kid === true })),
  );
  return { to, greeting };
}

/**
 * The emails that reached a guest, oldest first. Someone with no address of
 * their own, like a child, counts the ones sent through their family.
 */
export function emailsToGuest<G extends TableGuest>(
  guest: G,
  everyone: readonly G[],
  sends: readonly EventSendSummary[],
  messages: readonly EventMessage[],
): GuestEmail[] {
  const ids = new Set(sends.map((send) => send.id));
  const sent = sends.flatMap((send): GuestEmail[] => {
    if (send.status !== "sent") return [];
    const { cell } = familySendCell(send, guest, everyone);
    if (!cell || cell === "skipped" || cell === "scheduled") return [];
    const label = send.kind === "message" ? messageLabel(send.content.subject) : SEND_LABELS[send.kind];
    return [{ type: "send", id: send.id, label, at: send.sentAt ?? send.createdAt, result: cell, reminder: send.kind === "reminder" }];
  });
  const others = messages.flatMap((message): GuestEmail[] => {
    // One that came from a send is there already.
    if (message.send_id && ids.has(message.send_id)) return [];
    if (message.recipients === 0) return [];
    if (message.guest_id !== guest.id && !message.guest_ids?.includes(guest.id)) return [];
    const label =
      message.kind === "reminder" ? "Day-before reminder sent" : message.kind === "change" ? "New details sent" : messageLabel(message.subject);
    return [{ type: "message", id: message.id, label, at: message.created_at, result: null, reminder: message.kind === "reminder" }];
  });
  return [...sent, ...others].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
