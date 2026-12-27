// "Coming up" on the My registries tab: the next few events, with how many
// days are left until each. The Events tab lists them all, but it's easy to
// miss, so the first tab shows what's soonest.
//
// Only type imports of shareable files, so the phone app can use it too.

import type { DashboardEvent, DashboardRsvpRequest } from "./dashboard-page-types";

/** How many events "Coming up" shows. One row of cards on a wide screen. */
export const UPCOMING_EVENTS_LIMIT = 3;

/** An event before it's picked: it may have no date, or be over. */
export type UpcomingEventCandidate = Omit<DashboardEvent, "eventDate"> & {
  eventDate: string | null;
  /** It has ended (eventProgress in src/lib/event-times.ts). Without this, it's over once its day is before today. */
  over?: boolean;
};

function isOver(event: { eventDate: string | null; over?: boolean }, today: string): boolean {
  return event.over ?? (event.eventDate !== null && event.eventDate < today);
}

/**
 * The soonest events that aren't over, at most `limit`. Events with no date
 * are left out, since there's nothing to count down to; the Events tab still
 * lists them. An event that shows up twice keeps its first entry, so pass the
 * ones the user hosts first.
 */
export function pickUpcomingEvents(
  events: UpcomingEventCandidate[],
  today: string,
  limit = UPCOMING_EVENTS_LIMIT,
): DashboardEvent[] {
  const seen = new Set<string>();
  const upcoming: DashboardEvent[] = [];
  for (const { over, ...event } of events) {
    if (!event.eventDate || isOver({ ...event, over }, today) || seen.has(event.id)) continue;
    seen.add(event.id);
    upcoming.push({ ...event, eventDate: event.eventDate });
  }
  return upcoming
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate) || a.title.localeCompare(b.title))
    .slice(0, limit);
}

/** An invitation someone else sent the user, with what decides whether it waits for a reply. */
export type InvitationCandidate = DashboardRsvpRequest & {
  rsvp: DashboardEvent["rsvp"];
  /** RSVPs are closed: the event is cancelled, or its reply-by date has passed and the host closes them then. */
  closed: boolean;
  /** As on UpcomingEventCandidate. */
  over?: boolean;
};

/**
 * The invitations waiting for the user's reply, for "Needs you" on Home:
 * events that aren't over, or have no date yet, and still take RSVPs.
 * Soonest first, with no-date events last, as on the Events tab.
 */
export function waitingForReply(invitations: InvitationCandidate[], today: string): DashboardRsvpRequest[] {
  return invitations
    .filter((event) => event.rsvp === "pending" && !event.closed && !isOver(event, today))
    .sort((a, b) => (a.eventDate ?? "9999").localeCompare(b.eventDate ?? "9999") || a.title.localeCompare(b.title))
    .map(({ rsvp: _rsvp, closed: _closed, over: _over, replyBy, ...event }) => ({
      ...event,
      replyBy: replyBy && replyBy >= today ? replyBy : null,
    }));
}
