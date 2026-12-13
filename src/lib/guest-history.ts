// What a host sees in a guest's details about their OTHER events: which ones
// the same person was invited to, and what they answered ("Thanksgiving,
// Nov 2025 · Went"). The phone app shares this file, so it imports only other
// shared files. The reads are in src/lib/guest-history-server.ts.
//
// Two rules keep it private:
// - It covers only events the viewer hosts or co-hosts now. The caller passes
//   those events, and a guest row from any other event is dropped.
// - Two guest rows are the same person when they're linked to the same
//   account, or have the same email address and the viewer sees that address
//   on both. A guest invited from a follow can have an email the host isn't
//   shown (src/lib/guest-emails.ts). Matching it to a guest the host typed in
//   would tell the host whose address it is. A name is never enough.

import { isInvitedGuest } from "./event-guest-list.ts";
import { isRequest } from "./event-rsvp-rules.ts";
import { showEmailTo, type PersonWithEmail } from "./guest-emails.ts";
import { sortSharedEvents } from "./shared-events.ts";

/** One of the host's other events the guest was invited to. */
export interface GuestHistoryEntry {
  eventId: string;
  title: string;
  /** YYYY-MM-DD, or null when the event has no date. */
  eventDate: string | null;
  /** What they answered, in words: "Went", "Can't go". */
  answer: string;
}

/** An event the viewer hosts or co-hosts. */
export interface HistoryEvent {
  id: string;
  title: string;
  event_date: string | null;
  cancelled_at?: string | null;
}

/** A guest on one of those events, as the database keeps it. Server only. */
export interface HistoryGuestRow extends PersonWithEmail {
  event_id: string;
  rsvp_status: string;
  invited_at: string | null;
  first_opened_at?: string | null;
}

/** How many events show before "Show all". */
export const HISTORY_SHOWN = 3;

const UPCOMING_ANSWERS: Record<string, string> = {
  yes: "Going",
  maybe: "Maybe",
  no: "Can't go",
  waitlist: "Waitlist",
};
const PAST_ANSWERS: Record<string, string> = {
  yes: "Went",
  maybe: "Said maybe",
  no: "Couldn't go",
  waitlist: "Waitlist",
};

/** The answer in words. `today` is YYYY-MM-DD. */
export function historyAnswer(status: string, event: Omit<HistoryEvent, "id" | "title">, today: string): string {
  if (event.cancelled_at) return "Cancelled";
  const past = event.event_date !== null && event.event_date < today;
  return (past ? PAST_ANSWERS : UPCOMING_ANSWERS)[status] ?? "No reply";
}

const emailKey = (email: string | null) => email?.trim().toLowerCase() || null;

/**
 * The accounts behind `rows` that share an email address with one of
 * `guests`. Before they can match, the caller finds out which of them follow
 * the viewer both ways, and so show the viewer that address.
 */
export function accountsToCheck(guests: PersonWithEmail[], rows: PersonWithEmail[]): string[] {
  const emails = new Set(guests.map((g) => emailKey(g.email)).filter(Boolean));
  return [...new Set(rows.flatMap((r) => (r.profile_id && emails.has(emailKey(r.email)) ? [r.profile_id] : [])))];
}

/**
 * Each guest's history, by guest id. Guests with none are left out.
 *
 * `events` are the events the viewer hosts or co-hosts, without the one on
 * the page, and `rows` are those events' guests. `mutualIds` are the accounts
 * that follow the viewer both ways (mutualFollowIds in src/lib/follows.ts).
 * Someone the host added but never invited has no history there, and neither
 * does a request to join.
 */
export function guestHistories(
  guests: (PersonWithEmail & { id: string })[],
  events: HistoryEvent[],
  rows: HistoryGuestRow[],
  viewer: { id: string; mutualIds: ReadonlySet<string>; today: string },
): Map<string, GuestHistoryEntry[]> {
  const eventsById = new Map(events.map((event) => [event.id, event]));
  // The address only where the viewer sees it.
  const shownEmail = (person: PersonWithEmail) =>
    emailKey(showEmailTo({ email: person.email, profile_id: person.profile_id }, viewer.id, viewer.mutualIds).email);

  const byAccount = new Map<string, HistoryGuestRow[]>();
  const byEmail = new Map<string, HistoryGuestRow[]>();
  const add = (map: Map<string, HistoryGuestRow[]>, key: string | null | undefined, row: HistoryGuestRow) => {
    if (key) map.set(key, [...(map.get(key) ?? []), row]);
  };
  for (const row of rows) {
    if (!eventsById.has(row.event_id) || isRequest(row.rsvp_status)) continue;
    if (row.rsvp_status === "pending" && !isInvitedGuest(row)) continue;
    add(byAccount, row.profile_id, row);
    add(byEmail, shownEmail(row), row);
  }

  const histories = new Map<string, GuestHistoryEntry[]>();
  for (const guest of guests) {
    const email = shownEmail(guest);
    // One row per event. A row linked to the same account wins over one with the same email.
    const found = new Map<string, HistoryGuestRow>();
    for (const row of [
      ...((guest.profile_id && byAccount.get(guest.profile_id)) || []),
      ...((email && byEmail.get(email)) || []),
    ]) {
      if (!found.has(row.event_id)) found.set(row.event_id, row);
    }
    if (found.size === 0) continue;
    const entries = [...found.values()].map((row): GuestHistoryEntry => {
      const event = eventsById.get(row.event_id)!;
      return {
        eventId: event.id,
        title: event.title,
        eventDate: event.event_date,
        answer: historyAnswer(row.rsvp_status, event, viewer.today),
      };
    });
    histories.set(guest.id, sortSharedEvents(entries, viewer.today));
  }
  return histories;
}

/** "Nov 2025 · Went", or only the answer for an event with no date. */
export function historyDetail(entry: Pick<GuestHistoryEntry, "eventDate" | "answer">): string {
  if (!entry.eventDate) return entry.answer;
  const month = new Date(`${entry.eventDate}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return `${month} · ${entry.answer}`;
}
