// When an event takes RSVPs, and how many people can say yes.
//
// - A host can set a limit on how many people come (events.capacity). A
//   "yes" that doesn't fit goes on the waitlist (rsvp_status 'waitlist').
//   When a spot opens, the server moves waitlisted guests to "yes", first
//   come first served, skipping a party too big for the spots left.
// - A host can close RSVPs on the reply-by date (events.close_at_rsvp_by).
// - A cancelled event (events.cancelled_at) takes no RSVPs.
// - Each RSVP counts up to the event's max_party_size people, unless the host
//   gave that guest a limit of their own (event_guests.max_party_size).
//
// The website, the server actions and the phone app all use these rules.
// No imports, so the phone app can share it (@shared/event-rsvp-rules) and
// its tests run on plain Node.

/**
 * How many people a guest can RSVP for: the limit the host gave that guest,
 * or the event's limit when they gave none.
 */
export function partyLimitFor(eventLimit: number, guestLimit: number | null | undefined): number {
  return guestLimit ?? eventLimit;
}

/** The most people a host can set as an event's limit. Matches the check on events.capacity. */
export const MAX_CAPACITY = 2000;

interface CountedGuest {
  id: string;
  rsvp_status: string;
  party_size: number;
}

/** People who said yes, counting each party, leaving out one guest when given. */
export function goingCount(guests: CountedGuest[], exceptGuestId: string | null = null): number {
  return guests.reduce(
    (sum, g) => (g.rsvp_status === "yes" && g.id !== exceptGuestId ? sum + Math.max(g.party_size, 1) : sum),
    0,
  );
}

/** Spots left under the limit, or null when the event has none. Never below 0. */
export function spotsLeft(
  capacity: number | null | undefined,
  guests: CountedGuest[],
  exceptGuestId: string | null = null,
): number | null {
  if (!capacity) return null;
  return Math.max(capacity - goingCount(guests, exceptGuestId), 0);
}

export type AdmitResult =
  | { status: "yes" | "no" | "maybe" | "waitlist" }
  | { error: string };

/**
 * What a guest's answer saves as. A "yes" that fits stays "yes". One that
 * doesn't goes on the waitlist, unless the guest already holds spots: a guest
 * who is going and asks for more people than are left is asked to change the
 * number instead, so they don't lose the spots they have.
 */
export function admitRsvp(opts: {
  capacity: number | null | undefined;
  guests: CountedGuest[];
  /** The guest answering, or null for someone new. */
  guestId: string | null;
  status: "yes" | "no" | "maybe";
  partySize: number;
}): AdmitResult {
  if (opts.status !== "yes") return { status: opts.status };
  const left = spotsLeft(opts.capacity, opts.guests, opts.guestId);
  if (left === null || opts.partySize <= left) return { status: "yes" };
  const current = opts.guestId ? opts.guests.find((g) => g.id === opts.guestId) : undefined;
  if (current?.rsvp_status === "yes") {
    return {
      error:
        left === 0
          ? "The event is full, so your party can't get bigger. Keep the number you had."
          : `Only ${left} more ${left === 1 ? "spot is" : "spots are"} left. Change the number of people.`,
    };
  }
  return { status: "waitlist" };
}

/**
 * The waitlisted guests who now fit, in the order they asked: earliest first.
 * A party too big for the spots left is skipped, and a smaller one after it
 * can still get in. With no limit, everyone waiting gets in.
 */
export function waitlistToAdmit<G extends CountedGuest & { responded_at: string | null }>(
  capacity: number | null | undefined,
  guests: G[],
): G[] {
  const waiting = guests
    .filter((g) => g.rsvp_status === "waitlist")
    .sort((a, b) => (a.responded_at ?? "").localeCompare(b.responded_at ?? ""));
  if (!capacity) return waiting;
  let left = spotsLeft(capacity, guests) ?? 0;
  const admitted: G[] = [];
  for (const guest of waiting) {
    const size = Math.max(guest.party_size, 1);
    if (size <= left) {
      admitted.push(guest);
      left -= size;
    }
  }
  return admitted;
}

/** The capacity a form sent: a whole number from 1 to MAX_CAPACITY, or null for no limit. */
export function readCapacity(value: unknown): number | null | "invalid" {
  const text = typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";
  if (!text) return null;
  const number = Number(text);
  if (!Number.isInteger(number) || number < 1 || number > MAX_CAPACITY) return "invalid";
  return number;
}

// ── When RSVPs close ─────────────────────────────────────────

export type RsvpClosedReason = "cancelled" | "passed" | "deadline";

/**
 * Why the event takes no more RSVPs, or null when it does. `today` is the
 * date (YYYY-MM-DD) where the event is. `passed` is the caller's own check
 * that the event's day is over, which allows a day for time zones.
 */
export function rsvpClosedReason(
  event: { cancelled_at?: string | null; close_at_rsvp_by?: boolean | null; rsvp_by: string | null },
  today: string,
  passed: boolean,
): RsvpClosedReason | null {
  if (event.cancelled_at) return "cancelled";
  if (passed) return "passed";
  if (event.close_at_rsvp_by && event.rsvp_by && event.rsvp_by < today) return "deadline";
  return null;
}

// ── Joining online ───────────────────────────────────────────

/**
 * A link for joining online, cleaned up: "zoom.us/j/123" becomes
 * "https://zoom.us/j/123". Null for an empty field, "invalid" for anything
 * that isn't a web address.
 */
export function cleanVideoUrl(value: unknown): string | null | "invalid" {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return null;
  if (text.length > 500) return "invalid";
  const withScheme = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "invalid";
    if (!url.hostname.includes(".")) return "invalid";
    return url.toString();
  } catch {
    return "invalid";
  }
}

/** "zoom.us" from a link, for the invitation's line about joining online. */
export function videoHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Join online";
  }
}
