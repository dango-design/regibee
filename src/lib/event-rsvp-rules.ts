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
// It imports only another shared file, so the phone app can share it
// (@shared/event-rsvp-rules) and its tests run on plain Node.

import { cityAndState } from "./address-parts.ts";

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
 * A family's people waiting get in together (src/lib/households.ts), so a
 * family too big for the spots left is skipped, and a smaller one after it
 * can still get in. With no limit, everyone waiting gets in.
 */
export function waitlistToAdmit<G extends CountedGuest & { responded_at: string | null; household_id?: string | null }>(
  capacity: number | null | undefined,
  guests: G[],
): G[] {
  const waiting = guests
    .filter((g) => g.rsvp_status === "waitlist")
    .sort((a, b) => (a.responded_at ?? "").localeCompare(b.responded_at ?? ""));
  if (!capacity) return waiting;
  let left = spotsLeft(capacity, guests) ?? 0;
  const admitted: G[] = [];
  const families = new Map<string, G[]>();
  for (const guest of waiting) {
    const key = guest.household_id ?? guest.id;
    families.set(key, [...(families.get(key) ?? []), guest]);
  }
  for (const family of families.values()) {
    const size = family.reduce((sum, g) => sum + Math.max(g.party_size, 1), 0);
    if (size <= left) {
      admitted.push(...family);
      left -= size;
    }
  }
  return admitted;
}

/**
 * What each person's answer saves as when one RSVP answers for a family
 * (src/lib/family-rsvp.ts). The family's "yes" answers fit together or wait
 * together, so a family isn't split at the door. People already going keep
 * their spots either way; only the new ones wait. `others` is everyone on the
 * event outside this family.
 */
export function admitFamily(opts: {
  capacity: number | null | undefined;
  others: CountedGuest[];
  people: { status: "yes" | "no" | "maybe"; current: string | null }[];
}): ("yes" | "no" | "maybe" | "waitlist")[] {
  const left = spotsLeft(opts.capacity, opts.others);
  const yeses = opts.people.filter((p) => p.status === "yes").length;
  if (left === null || yeses <= left) return opts.people.map((p) => p.status);
  return opts.people.map((p) => (p.status === "yes" && p.current !== "yes" ? "waitlist" : p.status));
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

// ── Who can RSVP from the plain link ─────────────────────────
//
// The host picks one of three:
// - "open": anyone with the event link joins by RSVPing.
// - "ask": anyone with the link can ask to join. Their RSVP is saved as a
//   request (rsvp_status 'requested'), and a host approves or declines it.
// - "invited": only guests with their own link can RSVP.
//
// The database keeps this as open_rsvp and ask_to_join, because older phone
// app builds send open_rsvp alone as a boolean. ask_to_join only counts while
// open_rsvp is on.

export type JoinMode = "open" | "ask" | "invited";

export const JOIN_MODES: { value: JoinMode; label: string }[] = [
  { value: "open", label: "Anyone with the link" },
  { value: "ask", label: "Ask to join" },
  { value: "invited", label: "Invited guests only" },
];

export function isJoinMode(value: unknown): value is JoinMode {
  return value === "open" || value === "ask" || value === "invited";
}

export function joinMode(event: { open_rsvp: boolean; ask_to_join?: boolean | null }): JoinMode {
  if (!event.open_rsvp) return "invited";
  return event.ask_to_join ? "ask" : "open";
}

/** The columns that save a choice. "invited" keeps ask_to_join off. */
export function joinModeColumns(mode: JoinMode): { open_rsvp: boolean; ask_to_join: boolean } {
  return { open_rsvp: mode !== "invited", ask_to_join: mode === "ask" };
}

/** What a choice means, under it on the host's settings. */
export function joinModeHint(mode: JoinMode): string {
  if (mode === "open") return "Share the link with anyone. Guests can also share the link.";
  if (mode === "ask") return "You approve each person. Guests you invite with their own link don't ask.";
  return "Each guest replies from their own invitation.";
}

/** One line for the host's event page. */
export function joinModeText(mode: JoinMode): string {
  if (mode === "open") return "Anyone with the link can RSVP.";
  if (mode === "ask") return "People with the link ask to join, and a host approves them.";
  return "Only invited guests can RSVP.";
}

// ── The other RSVP settings' hints ───────────────────────────
//
// The event form and the Settings tab show these, on the website and in the app.

export const MAX_PEOPLE_HINT = "Including the guest. You can change this max limit for each guest.";
export const GUEST_LIMIT_HINT = "Once full, people can join a waitlist.";
export const RSVP_DEADLINE_HINT = "The invitation says “Please reply by” this date. This optionally shows up in emails.";

// ── Requests ─────────────────────────────────────────────────

/**
 * A guest row that is a request, not a guest: waiting for a host
 * ('requested'), or turned down ('declined'). Requests aren't on the guest
 * list, count toward nothing, and get none of the emails guests get.
 */
export function isRequest(status: string): boolean {
  return status === "requested" || status === "declined";
}

/**
 * Whether someone sees what only people who are in see: hosts, and guests on
 * their own link who aren't a request.
 */
export function isIn(viewer: { isHost: boolean; guestStatus: string | null }): boolean {
  if (viewer.isHost) return true;
  return viewer.guestStatus !== null && !isRequest(viewer.guestStatus);
}

/** The answer a request asked with: "yes" or "maybe". Anything else is read as "yes". */
export function requestedAnswer(value: unknown): "yes" | "maybe" {
  return value === "maybe" ? "maybe" : "yes";
}

/**
 * What approving a request saves: its answer, through the same limit as an
 * RSVP. A "yes" that doesn't fit goes on the waitlist.
 */
export function approvedStatus(opts: {
  capacity: number | null | undefined;
  guests: CountedGuest[];
  request: CountedGuest & { requested_status?: string | null };
}): "yes" | "maybe" | "waitlist" {
  const answer = requestedAnswer(opts.request.requested_status);
  if (answer === "maybe") return "maybe";
  const left = spotsLeft(opts.capacity, opts.guests, opts.request.id);
  return left === null || Math.max(opts.request.party_size, 1) <= left ? "yes" : "waitlist";
}

// ── Hiding the address ───────────────────────────────────────
//
// The host picks who sees the full address and the link for joining online:
// - "anyone": anyone with the event link.
// - "guests": people who are in (isIn). A guest with their own invitation is
//   in before they answer.
// - "replied": the same people, once they've answered.
//
// Everyone else sees the place's name, and the city and state when the
// address has them. The database keeps the choice as hide_address and
// address_after_rsvp, because older phone app builds send hide_address alone.
// address_after_rsvp only counts while hide_address is on.

export type AddressViewers = "anyone" | "guests" | "replied";

export function isAddressViewers(value: unknown): value is AddressViewers {
  return value === "anyone" || value === "guests" || value === "replied";
}

interface AddressChoice {
  hide_address?: boolean | null;
  address_after_rsvp?: boolean | null;
}

export function addressViewers(event: AddressChoice): AddressViewers {
  if (!event.hide_address) return "anyone";
  return event.address_after_rsvp ? "replied" : "guests";
}

/** The columns that save a choice. */
export function addressViewersColumns(viewers: AddressViewers): { hide_address: boolean; address_after_rsvp: boolean } {
  return { hide_address: viewers !== "anyone", address_after_rsvp: viewers === "replied" };
}

/**
 * Whether someone sees the full address and the link for joining online.
 * `guestStatus` is the RSVP of the guest whose link or email it is, or null
 * without one.
 */
export function seesFullAddress(event: AddressChoice, viewer: { isHost: boolean; guestStatus: string | null }): boolean {
  const viewers = addressViewers(event);
  if (viewers === "anyone" || viewer.isHost) return true;
  return isIn(viewer) && (viewers === "guests" || viewer.guestStatus !== "pending");
}

/**
 * The event as someone sees it who may or may not see the full address
 * (seesFullAddress). Without it, the address is only its city and state, and
 * the map place and the link for joining online are blank. The place's name
 * stays.
 */
export function withPrivateDetailsFor<
  T extends AddressChoice & { location_address: string | null; video_url?: string | null },
>(event: T, seesAll: boolean): T {
  if (!event.hide_address || seesAll) return event;
  return {
    ...event,
    location_address: cityAndState(event.location_address),
    ...("location_place_id" in event && { location_place_id: null }),
    ...("video_url" in event && { video_url: null }),
  };
}

/** Whether withPrivateDetailsFor took something away. */
export function privateDetailsHidden(
  event: AddressChoice & { location_address: string | null; video_url?: string | null },
  seesAll: boolean,
): boolean {
  if (!event.hide_address || seesAll) return false;
  const address = event.location_address?.trim();
  return Boolean(event.video_url) || Boolean(address && cityAndState(address) !== address);
}

/** In place of what's hidden, on the invitation. `afterRsvp` when answering is all it takes to see it. */
export function addressWaitText(afterRsvp: boolean): string {
  return afterRsvp
    ? "The full address shows here once you RSVP."
    : "The full address shows here once you're on the guest list.";
}

/**
 * The host's choices for who sees the full address. A guest with their own
 * invitation can see it before they answer, so the words say "invited", not
 * only "guests".
 */
export function addressViewerChoices(mode: JoinMode): { value: AddressViewers; label: string }[] {
  const labels: Record<JoinMode, { guests: string; replied: string }> = {
    open: {
      guests: "Invited guests before they RSVP, and others after",
      replied: "Anyone with the link, only after they RSVP",
    },
    ask: {
      guests: "Invited guests before they RSVP, and others once you approve them",
      replied: "Invited guests after they RSVP, and others once you approve them",
    },
    // Nobody else can RSVP.
    invited: {
      guests: "Invited guests, before they RSVP",
      replied: "Invited guests, only after they RSVP",
    },
  };
  return [
    { value: "anyone", label: "Anyone with the link, before they RSVP" },
    { value: "guests", label: labels[mode].guests },
    { value: "replied", label: labels[mode].replied },
  ];
}

/** Under that choice. */
export const ADDRESS_VIEWERS_HINT = "City and state are always shown. This also applies to a video chat link.";

/** Under the address field: who sees it. */
export function addressFieldHint(viewers: AddressViewers): string {
  if (viewers === "replied") return "Only people who RSVP see all of it.";
  if (viewers === "guests") return "Only invited guests, and people who RSVP, see all of it.";
  return "Only people with the event link see it.";
}

/** One line for the host's event page, or null when anyone with the link sees it. */
export function addressViewersText(viewers: AddressViewers): string | null {
  if (viewers === "replied") return "Only people who RSVP see the full address and video link.";
  if (viewers === "guests") return "Only invited guests, and people who RSVP, see the full address and video link.";
  return null;
}
