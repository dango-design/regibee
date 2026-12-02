// Emails a host sends guests after the invitation (#100): a message the host
// writes, the automatic email when the date, time or place changes, and the
// reminder the day before. Each is logged on event_messages. A host can edit
// or delete the ones the invitation shows (removed_at). The senders are
// in src/lib/email.ts, the actions in src/lib/actions/event-messages.ts and
// updateEvent, and the daily job in src/lib/event-reminders-server.ts.
//
// This file has no imports, so the browser, the server and tests can all use it.

export type MessageAudience = "going" | "going_maybe" | "not_declined";

export const MESSAGE_AUDIENCES: Record<MessageAudience, { label: string; statuses: string[] }> = {
  going: { label: "Everyone going", statuses: ["yes"] },
  going_maybe: { label: "Going and maybe", statuses: ["yes", "maybe"] },
  not_declined: { label: "Everyone who hasn't said no", statuses: ["yes", "maybe", "pending", "waitlist"] },
};

export function isMessageAudience(value: unknown): value is MessageAudience {
  return typeof value === "string" && value in MESSAGE_AUDIENCES;
}

export const MAX_MESSAGE_SUBJECT_LENGTH = 150;
export const MAX_MESSAGE_BODY_LENGTH = 5000;
/** Most messages a host can write to one event's guests in a day. */
export const MAX_MESSAGES_PER_DAY = 5;

export interface EventMessage {
  id: string;
  event_id: string;
  sent_by: string | null;
  kind: "message" | "change" | "reminder";
  audience: MessageAudience;
  subject: string;
  body: string | null;
  recipients: number;
  /**
   * The guest tag the message went to (src/lib/guest-tags.ts), as it was
   * named then, or null for a message to everyone in the audience. Only the
   * host's page reads it.
   */
  tag_name?: string | null;
  created_at: string;
}

/**
 * A message or a change as the invitation shows it, for anyone with the event
 * link (#129). Guests the host texted the link to, and guests whose email
 * bounced, see it there. Day-before reminders stay off the invitation.
 */
export type InvitationUpdate = Pick<EventMessage, "id" | "subject" | "body" | "created_at"> & {
  kind: "message" | "change";
};

/**
 * Whether the invitation shows this: a message, or a change with its line. A
 * change's body is the line the invitation shows, and changes logged before
 * #129 have none. A message to a guest tag is left out: anyone with the link
 * sees the invitation, and the message was meant for that tag. A host can
 * edit or delete only these.
 */
export function showsOnInvitation(message: Pick<EventMessage, "kind" | "body"> & { tag_name?: string | null }): boolean {
  return (
    (message.kind === "message" || message.kind === "change") && Boolean(message.body?.trim()) && !message.tag_name
  );
}

/** The messages and changes the invitation shows, newest first as given. */
export function invitationUpdates(
  messages: (Pick<EventMessage, "id" | "kind" | "subject" | "body" | "created_at"> & { tag_name?: string | null })[],
): InvitationUpdate[] {
  return messages.filter(showsOnInvitation).map((m) => ({
    id: m.id,
    kind: m.kind as InvitationUpdate["kind"],
    subject: m.subject,
    body: m.body,
    created_at: m.created_at,
  }));
}

/**
 * The updates a guest sees on their own link. A line about a new date, time
 * or place from before the guest had the invitation is left out: they only
 * ever saw the new details, so it isn't news to them. The host's own messages
 * all stay, since "Parking is behind the building" still helps a late guest.
 *
 * A guest has had the invitation since it was sent to them or they answered
 * it, whichever came first, or else since they were put on the list (the host
 * may have handed them the link then). With no guest, on the plain event
 * link, every update shows.
 */
export function updatesForGuest<U extends Pick<InvitationUpdate, "kind" | "created_at">>(
  updates: U[],
  guest: { invited_at: string | null; responded_at: string | null; created_at: string } | null,
): U[] {
  if (!guest) return updates;
  const known = [guest.invited_at, guest.responded_at].filter((t): t is string => Boolean(t)).map((t) => Date.parse(t));
  const since = known.length > 0 ? Math.min(...known) : Date.parse(guest.created_at);
  if (Number.isNaN(since)) return updates;
  return updates.filter((u) => u.kind !== "change" || Date.parse(u.created_at) >= since);
}

/**
 * A host's edit to an update, trimmed and cut to length, or the error to
 * show. A message keeps a subject and a body. A change is one line, so only
 * its body changes.
 */
export function cleanUpdateEdit(
  kind: "message" | "change",
  input: { subject?: string; body: string },
): { error: null; fields: { subject?: string; body: string } } | { error: string } {
  const body = (input.body ?? "").trim().slice(0, MAX_MESSAGE_BODY_LENGTH);
  if (kind === "change") {
    return body ? { error: null, fields: { body } } : { error: "Write what changed." };
  }
  const subject = (input.subject ?? "").trim().slice(0, MAX_MESSAGE_SUBJECT_LENGTH);
  if (!subject) return { error: "Add a subject." };
  if (!body) return { error: "Write your message." };
  return { error: null, fields: { subject, body } };
}

/**
 * Whether anyone might have the invitation already: a guest who said yes or
 * maybe, one who was emailed it, or one with no email address, whom the host
 * can only have sent the link. A new date, time or place is posted on the
 * invitation then, even when nobody gets an email about it.
 */
export function someoneHasInvitation<T extends { email: string | null; rsvp_status: string; invited_at: string | null }>(
  guests: T[],
): boolean {
  return guests.some(
    (g) =>
      g.rsvp_status === "yes" ||
      g.rsvp_status === "maybe" ||
      g.rsvp_status === "waitlist" ||
      (g.rsvp_status === "pending" && (Boolean(g.invited_at) || !g.email)),
  );
}

/** The guests a message goes to: those with an email whose answer fits the audience. */
export function messageRecipients<T extends { email: string | null; rsvp_status: string }>(
  guests: T[],
  audience: MessageAudience,
): (T & { email: string })[] {
  const statuses = MESSAGE_AUDIENCES[audience].statuses;
  return guests.filter((g): g is T & { email: string } => Boolean(g.email) && statuses.includes(g.rsvp_status));
}

/**
 * Who hears that the date, time or place changed: everyone who said yes or
 * maybe or is on the waitlist, and everyone invited who hasn't answered yet.
 * Not people who said no, and not people who were never sent the invitation.
 */
export function changeRecipients<T extends { email: string | null; rsvp_status: string; invited_at: string | null }>(
  guests: T[],
): (T & { email: string })[] {
  return guests.filter(
    (g): g is T & { email: string } =>
      Boolean(g.email) &&
      (g.rsvp_status === "yes" ||
        g.rsvp_status === "maybe" ||
        g.rsvp_status === "waitlist" ||
        (g.rsvp_status === "pending" && Boolean(g.invited_at))),
  );
}

export type ChangedPart = "date" | "time" | "place";

interface WhenAndWhere {
  event_date: string | null;
  start_time: string | null;
  end_time: string | null;
  time_zone: string | null;
  location_name: string | null;
  location_address: string | null;
}

function sameTime(a: string | null, b: string | null): boolean {
  return (a?.slice(0, 5) ?? null) === (b?.slice(0, 5) ?? null);
}

function sameText(a: string | null, b: string | null): boolean {
  return (a?.trim() || null) === (b?.trim() || null);
}

/** Which of the date, time and place differ between two versions of an event. */
export function changedParts(before: WhenAndWhere, after: WhenAndWhere): ChangedPart[] {
  const parts: ChangedPart[] = [];
  if (before.event_date !== after.event_date) parts.push("date");
  if (
    !sameTime(before.start_time, after.start_time) ||
    !sameTime(before.end_time, after.end_time) ||
    ((before.start_time || after.start_time) && !sameText(before.time_zone, after.time_zone))
  ) {
    parts.push("time");
  }
  if (!sameText(before.location_name, after.location_name) || !sameText(before.location_address, after.location_address)) {
    parts.push("place");
  }
  return parts;
}

/** "New date", "New time and place", "New date, time and place". */
export function changeSummary(parts: ChangedPart[]): string {
  if (parts.length === 0) return "";
  const words = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return `New ${words}`;
}

/**
 * The line the invitation shows for a change: "New time. It's now Sunday,
 * March 14, 2027, 3:30 PM PDT." `when` is the new date and time as the
 * invitation writes them. A new place is never spelled out, since a meal
 * train hides its address until a guest signs up. The details above it show
 * the place to whoever may see it.
 */
export function changeNotice(parts: ChangedPart[], when: string | null): string {
  const summary = changeSummary(parts);
  if (!summary) return "";
  const timing = parts.includes("date") || parts.includes("time");
  return timing && when ? `${summary}. It's now ${when}.` : `${summary}.`;
}

// ── Dates in the event's own time zone ───────────────────────

/** Today's date (YYYY-MM-DD) in a time zone, or in UTC when it has none. */
export function dateIn(timeZone: string | null, now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/** The day after a YYYY-MM-DD date. */
export function nextDate(date: string): string {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

/** Whether the event is tomorrow, in its own time zone. */
export function isTomorrowFor(event: { event_date: string | null; time_zone: string | null }, now: Date = new Date()): boolean {
  return Boolean(event.event_date) && event.event_date === nextDate(dateIn(event.time_zone, now));
}

/** A YYYY-MM-DD date moved by `days`, which can be negative. */
export function addDays(date: string, days: number): string {
  const moved = new Date(`${date}T00:00:00Z`);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}

/** Whether today, in the event's time zone, is `days` before `date`. */
export function isDaysBefore(
  date: string | null,
  days: number,
  timeZone: string | null,
  now: Date = new Date(),
): boolean {
  return Boolean(date) && addDays(date!, -days) === dateIn(timeZone, now);
}

// ── Cancelling an event ─────────────────────────────────────

/**
 * Who gets the "cancelled" email when the owner cancels or deletes an event:
 * guests with an email address who haven't said no, and who were sent the
 * invitation or answered it (someone who RSVPed from the event link was
 * never sent it). Requests to join are left out. Nobody, for an event whose
 * day has passed.
 */
export function cancellationRecipients<
  G extends { email: string | null; invited_at: string | null; rsvp_status: string; responded_at?: string | null },
>(event: { event_date: string | null; time_zone: string | null }, guests: G[], now: Date = new Date()): G[] {
  if (event.event_date && event.event_date < dateIn(event.time_zone, now)) return [];
  // A request to join isn't a guest, even one waiting for a host.
  return guests.filter(
    (g) =>
      g.email &&
      (g.invited_at || g.responded_at) &&
      g.rsvp_status !== "no" &&
      g.rsvp_status !== "requested" &&
      g.rsvp_status !== "declined",
  );
}

/** The line the delete dialog adds when guests will be emailed, or "". */
export function cancellationNotice(count: number): string {
  if (count === 0) return "";
  return count === 1
    ? "The guest you invited gets an email saying it's cancelled."
    : `The ${count} guests you invited get an email saying it's cancelled.`;
}
