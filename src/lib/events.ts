// Events: the types, labels and date helpers that the event pages, forms and
// emails share. Nothing here talks to the database, so it's safe in the
// browser. The tables are in supabase/migrations/015_events.sql and the server
// actions are in src/lib/actions/events.ts.

import { themeForTint, type OccasionTheme } from "./occasion-theme";
import { OCCASIONS, OCCASION_IDS, occasionFor, type OccasionId } from "./occasions";
import type { QuestionPreset, RsvpAnswers, RsvpQuestion } from "./rsvp-questions";
import type { GuestFollow } from "./guest-follow-rules";
import type { GuestHistoryEntry } from "./guest-history";
import type { GuestGift } from "./guest-gifts";
import type { AddressAudience } from "./exchange-addresses";
import type { GuestMessage } from "./guest-messages";
import type { RsvpChange } from "./rsvp-changes";

/** Every event type: the occasions in src/lib/occasions.ts, in order. */
export const EVENT_TYPES = OCCASION_IDS;

export type EventType = OccasionId;

/**
 * A guest's answer. "waitlist" is a yes that didn't fit under the event's
 * limit (src/lib/event-rsvp-rules.ts): the guest waits for a spot.
 * "requested" is someone who asked to join from the plain link, and
 * "declined" is a request a host said no to. Neither is a guest yet
 * (isRequest in src/lib/event-rsvp-rules.ts).
 */
export type RsvpStatus = "pending" | "yes" | "no" | "maybe" | "waitlist" | "requested" | "declined";

export interface EventDetails {
  id: string;
  owner_id: string;
  slug: string;
  event_type: EventType;
  title: string;
  /** The "Hosted by" line as text, made from hosts_shown on each save (src/lib/shown-hosts.ts). */
  hosted_by: string | null;
  /**
   * Who the "Hosted by" line names, in order (src/lib/shown-hosts.ts). Null
   * for an event from before the list. It holds account ids, so it never
   * goes to guests. Missing from older servers.
   */
  hosts_shown?: unknown;
  /**
   * The name a host's emails to guests come from, before "via Regibee". Null
   * works it out from the "Hosted by" line (emailName in
   * src/lib/shown-hosts.ts). Missing from older servers.
   */
  email_name?: string | null;
  /**
   * The guest list's order, as the hosts dragged it (src/lib/guest-order.ts).
   * Guest ids, so it never goes to guests. Null until a host moves someone,
   * and missing from older servers.
   */
  guest_order?: string[] | null;
  /** YYYY-MM-DD */
  event_date: string | null;
  /** HH:MM or HH:MM:SS, in the event's time zone. */
  start_time: string | null;
  end_time: string | null;
  /** An IANA time zone, like America/Los_Angeles. */
  time_zone: string | null;
  location_name: string | null;
  location_address: string | null;
  /**
   * Google's id for the place, when the host picked it from Google's
   * suggestions (src/lib/place-search.ts). Maps links use it to open that
   * exact place. Null once the host types the place or address by hand.
   */
  location_place_id?: string | null;
  message: string | null;
  image_url: string | null;
  /** YYYY-MM-DD */
  rsvp_by: string | null;
  max_party_size: number;
  open_rsvp: boolean;
  /**
   * With open_rsvp on, someone who RSVPs from the plain link asks to join,
   * and a host approves them (joinMode in src/lib/event-rsvp-rules.ts).
   */
  ask_to_join?: boolean;
  /**
   * The address, map place and link for joining online show only to people
   * who are in (withPrivateDetailsFor in src/lib/event-rsvp-rules.ts).
   */
  hide_address?: boolean;
  /**
   * With hide_address on, invited guests see them only once they've answered
   * (addressViewers in src/lib/event-rsvp-rules.ts).
   */
  address_after_rsvp?: boolean;
  email_host_on_rsvp: boolean;
  /**
   * Keep emailing guest addresses that bounced. Off: Regibee stops after
   * two bounces in a row (src/lib/email-bounces.ts).
   */
  retry_bounced_emails?: boolean;
  /** Shown with the gifts: "No gifts, please", "A book instead of a card". */
  gift_note: string | null;
  /** The RSVP asks how many of the party are kids. */
  ask_kids: boolean;
  /** The event this was copied from with "Plan it again". */
  repeated_from: string | null;
  /** The group its guests came from (src/lib/groups.ts), or null. */
  group_id?: string | null;
  /**
   * What the RSVP asks besides how many are coming (src/lib/rsvp-questions.ts).
   * Read it with storedQuestions, since it comes straight from the database.
   */
  rsvp_questions?: RsvpQuestion[];
  /** Email everyone going a reminder the day before. */
  remind_day_before?: boolean;
  /** What the day-before reminder says from the host, such as where to park. */
  day_before_note?: string | null;
  /** Remind guests who haven't replied, before rsvp_by (src/lib/event-reminders-server.ts). */
  auto_rsvp_reminder?: boolean;
  /** How many days before. Read it with rsvpReminderDays (src/lib/event-updates.ts). */
  rsvp_reminder_days?: number | null;
  /** The host's own words for that reminder (SendContent), or null for the latest invitation's look. */
  rsvp_reminder_content?: unknown;
  /** Ids of the guests the host left out of that reminder, and of the day-before one (automaticGuests in src/lib/message-timeline.ts). */
  rsvp_reminder_skip?: string[] | null;
  day_before_skip?: string[] | null;
  /** The timeline's suggestions the host turned down (src/lib/message-timeline.ts). */
  dismissed_suggestions?: string[] | null;
  /** The reply-by date that reminder last went out for. */
  rsvp_reminded_for?: string | null;
  /**
   * The invitation's color, like "#f9b8b9", or null for the occasion's
   * colors. Turn it into colors with themeColors (src/lib/event-colors.ts).
   */
  theme_color?: string | null;
  /** The event date the last day-before reminder went out for. */
  reminded_for?: string | null;
  /** Most people who can say yes, counting each party. Null for no limit (src/lib/event-rsvp-rules.ts). */
  capacity?: number | null;
  /** RSVPs close after rsvp_by. */
  close_at_rsvp_by?: boolean;
  /** When a host cancelled the event, which keeps its page up saying so. */
  cancelled_at?: string | null;
  /** What the host said when they cancelled. */
  cancel_note?: string | null;
  /** A link for joining online, such as a video call. */
  video_url?: string | null;
  /** Guests on their own link see who's coming (src/lib/event-guest-list.ts). */
  show_guest_list?: boolean;
  /**
   * The single choice the guest list showed before guest_list_groups: "going",
   * "going_maybe" or "all". Kept in step for older app builds (src/lib/event-guest-list.ts).
   */
  guest_list_shows?: string | null;
  /** The groups "Who's coming" lists (src/lib/event-guest-list.ts). Null before they existed. */
  guest_list_groups?: string[] | null;
  /** Guests see the names only once they've answered. */
  guest_list_after_rsvp?: boolean;
  /** Guests on their own link can post comments on the invitation. */
  allow_comments?: boolean;
  /** The comments show a line when guests answer. */
  feed_rsvps?: boolean;
  /** The comments show when each one was posted. */
  feed_times?: boolean;
  /**
   * Hide gifts from the people they're for: their wishlists on the event
   * hide what's been reserved from them until the day after
   * (src/lib/event-holds-server.ts). On by default. Missing before its migration.
   */
  hide_gifts?: boolean;
  /** The pattern on the invitation's band, or null for dots (src/lib/event-design.ts). */
  header_pattern?: string | null;
  /** The font of the invitation's name, or null for the site's own. */
  title_font?: string | null;
  /**
   * The rest of the invitation's design, as saved: only what differs from the
   * defaults. Read it with eventDesign (src/lib/event-design.ts).
   */
  design?: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface EventGuest {
  id: string;
  event_id: string;
  name: string;
  email: string | null;
  /** For texting the guest their link from the host's phone (src/lib/text-invites.ts). Only hosts see it. */
  phone?: string | null;
  token: string;
  rsvp_status: RsvpStatus;
  /** On a request: the answer it asked with, "yes" or "maybe". Approving saves it. */
  requested_status?: "yes" | "maybe" | null;
  /** 1 while the guest is coming or hasn't answered, 0 after a no. Every person is their own guest. */
  party_size: number;
  /**
   * How many people the guest's family can grow to on the RSVP form: a limit
   * the host gave it, or the event's, saved by an RSVP that added someone
   * (submitRsvp). The same on every person in a family. Null
   * uses the family's size, or the event's max_party_size for a guest on
   * their own. Read with familyLimit (src/lib/households.ts).
   */
  max_party_size?: number | null;
  /** 1 for a kid who's coming, else 0. Follows is_kid. */
  kids_count: number;
  /**
   * The guest's family: guests who share it can answer for each other
   * (src/lib/households.ts). Null for a guest on their own.
   */
  household_id?: string | null;
  /** The family's name, when the host gave it one. The same on everyone in it. */
  household_name?: string | null;
  /** The guest's place in their family, from 0. Null goes after the rest. */
  household_position?: number | null;
  /** The guest is a child. */
  is_kid?: boolean;
  /** Someone a guest added without a name: their name is "Maria's guest" until someone gives one. */
  unnamed?: boolean;
  rsvp_note: string | null;
  /**
   * Set by the host's page loader: the message the guest left with their
   * RSVP, or else their newest comment (src/lib/guest-messages.ts).
   */
  message?: GuestMessage | null;
  responded_at: string | null;
  /**
   * On the host's page only: each time a host set this guest's RSVP, oldest
   * first (src/lib/rsvp-changes.ts). Missing from older servers.
   */
  rsvp_changes?: RsvpChange[];
  invited_at: string | null;
  reminded_at: string | null;
  /** When the guest was last sent a save the date (src/lib/event-sends.ts). Missing from older servers. */
  save_the_date_at?: string | null;
  /** 'in_person' or 'mail': the host invites them that way, so sends skip them (src/lib/event-sends.ts). */
  invite_method?: string | null;
  /**
   * The first and the latest time the guest opened their own invitation link
   * (src/lib/guest-opens.ts). Only hosts see them.
   */
  first_opened_at?: string | null;
  last_opened_at?: string | null;
  /**
   * How the latest invitation or reminder email went, from Resend's webhook,
   * and the first time the guest's email app opened one (src/lib/email-tracking.ts).
   * Only hosts see them.
   */
  email_delivered_at?: string | null;
  email_bounced_at?: string | null;
  email_opened_at?: string | null;
  /** Emails to the guest's address that bounced in a row (src/lib/email-bounces.ts). */
  email_bounces?: number;
  /** Set by the host's page loader: Regibee has stopped emailing this guest's address. */
  email_stopped?: boolean;
  added_by_guest: boolean;
  /**
   * The host who added the guest, or whoever added the guest who brought them
   * (src/lib/event-host-roles.ts). An account id, so it never leaves the
   * server: pages get `can_change`.
   */
  invited_by?: string | null;
  /** Set by the host's page loader: the viewer can change this guest. Missing from older servers. */
  can_change?: boolean;
  /** Joined the gift exchange. */
  in_exchange: boolean;
  wishlist_url: string | null;
  /** The Regibee list behind wishlist_url, when it is one. */
  wishlist_registry_id?: string | null;
  gift_ideas: string | null;
  shipping_address: string | null;
  /** The guest this one drew in the gift exchange. Only they see it. */
  giftee_id: string | null;
  /** Answers to the event's RSVP questions, by question id. Read with storedAnswers. */
  answers?: RsvpAnswers;
  /**
   * The guest's account, when the host invited someone they follow. The email
   * came from that account. Only the server sees it (src/lib/guest-emails.ts).
   */
  profile_id?: string | null;
  /** On the host's page: the guest has an email from their account that this host isn't shown. */
  email_hidden?: boolean;
  /** On the host's page: the email came from the guest's account, so the host can't change it. */
  from_account?: boolean;
  /**
   * A new email the guest asked for on their own link, and when, waiting for
   * a host to approve or decline it (src/lib/guest-email-change.ts).
   */
  requested_email?: string | null;
  email_requested_at?: string | null;
  /**
   * On the host's page: the guest has a Regibee account this host may follow,
   * and how they follow it now (src/lib/guest-follow-rules.ts).
   */
  follow?: GuestFollow | null;
  /**
   * On the host's page only: the ids of the guest's tags (src/lib/guest-tags.ts).
   * Guests never see their tags, so nothing else sets this.
   */
  tag_ids?: string[];
  /**
   * On the host's page only: the viewer's other events this person was invited
   * to, and what they answered (src/lib/guest-history.ts). Missing from older
   * servers.
   */
  other_events?: GuestHistoryEntry[];
  /**
   * On the host's page only: what the guest gave through the invitation that
   * this host may see (src/lib/guest-gifts.ts). Missing from older servers.
   */
  gifts?: GuestGift[];
  created_at: string;
}

/** A registry an event links to, as its page shows it. */
export interface LinkedRegistry {
  title: string;
  slug: string;
}

/** Most guests one event can have. Keeps one event from sending thousands of emails. */
export const MAX_GUESTS_PER_EVENT = 300;

// How many people one RSVP counts, and the choices a host picks from. In
// their own file so their tests run on plain Node.
export {
  guestPartyLimitNote,
  guestPartyLimitOptions,
  hostRsvpChoices,
  MAX_PARTY_CHOICE,
  MAX_PARTY_SIZE_LIMIT,
  partyLimitChoices,
  partyLimitText,
  peopleCount,
} from "./party-limits";

export interface EventTypeOption {
  value: EventType;
  label: string;
  titlePlaceholder: string;
  /** What a new event of this type starts with. The host can change all of it. */
  defaults?: {
    giftNote?: string;
    askKids?: boolean;
    /** Guests give each other gifts, this way (src/lib/occasions.ts, startingExchange). */
    exchange?: ExchangeKind;
    /** A new event starts with this sign-up sheet (src/lib/signups.ts). */
    signup?: "potluck" | "meal_train";
    /** A new event's RSVP asks these (src/lib/rsvp-questions.ts). */
    questions?: QuestionPreset[];
  };
}

// The buttons on the event form, in the order of src/lib/occasions.ts.
export const EVENT_TYPE_OPTIONS: EventTypeOption[] = OCCASIONS.map((occasion) => ({
  value: occasion.id,
  label: occasion.label,
  titlePlaceholder: occasion.titlePlaceholder,
  ...("defaults" in occasion ? { defaults: occasion.defaults } : {}),
}));

export { GIFT_NOTE_PRESETS, giftNoteAfterPreset, giftNotePresetChosen } from "./gift-note-presets";

/** Longest gift note. Matches the check on events.gift_note. */
export const MAX_GIFT_NOTE_LENGTH = 500;

// ── Gift exchanges ───────────────────────────────────────────

/**
 * How an event's gift exchange works.
 * - draw: names are drawn, and each person gives one gift to the person they
 *   drew (a Secret Santa).
 * - everyone: everyone gives everyone, like a family Christmas. Each guest
 *   links a wishlist, the event page shows everyone's lists to the guests,
 *   and guests see what the others reserved so nobody doubles up.
 */
export type ExchangeKind = "draw" | "everyone";

export const EXCHANGE_KINDS: { value: ExchangeKind; label: string; hint: string }[] = [
  {
    value: "everyone",
    label: "Everyone gives everyone",
    hint: "Guests see each other's wishlists and what's been reserved.",
  },
  {
    value: "draw",
    label: "Draw names (Secret Santa)",
    hint: "Nobody knows who drew them.",
  },
];

export function isExchangeKind(value: unknown): value is ExchangeKind {
  return value === "draw" || value === "everyone";
}

export interface GiftExchange {
  event_id: string;
  /** Missing on rows read before the kind existed, which are draws. */
  kind?: ExchangeKind;
  /** As the host wrote it: "$25", "$20 to $30". */
  budget: string | null;
  /** YYYY-MM-DD: the day the host plans to draw names. */
  draw_by: string | null;
  /** No get-together: gifts are mailed, so everyone gives a shipping address. */
  mailed: boolean;
  /**
   * In a name draw, whether people in one family (src/lib/households.ts) can
   * draw each other. Off by default. Missing on servers before 2026-12-08.
   */
  family_can_draw?: boolean;
  /**
   * Everyone gives everyone, with mailed gifts: who sees each guest's
   * address (src/lib/exchange-addresses.ts). Missing on rows read before it
   * existed, which show addresses to every guest.
   */
  address_audience?: AddressAudience;
  drawn_at: string | null;
  created_at: string;
  updated_at: string;
}

/** What a guest sees about the person they drew. */
export interface ExchangeGiftee {
  name: string;
  wishlistUrl: string | null;
  /** When the wishlist is a Regibee registry, its title. */
  wishlistTitle: string | null;
  giftIdeas: string | null;
  shippingAddress: string | null;
}

export const MIN_EXCHANGE_PARTICIPANTS = 3;

/** An exchange's kind, for rows from before kinds existed. */
export function exchangeKind(exchange: Pick<GiftExchange, "kind"> | null | undefined): ExchangeKind {
  return exchange?.kind === "everyone" ? "everyone" : "draw";
}

/** How many more lists a guest can add to an event, besides their wishlist. */
export const MAX_MORE_LISTS = 5;

/**
 * Another of a guest's own Regibee lists on an everyone-gives-everyone
 * event, besides their wishlist: a list they keep for their child, say.
 */
export interface GuestMoreList {
  title: string;
  slug: string;
  /** Whose list it is, as its owner wrote it: "Mia". Null when the list doesn't say. */
  honoree: string | null;
  /**
   * On the viewer's own entry, when their account owns the list: its id, so
   * the row opens their own page for it. Missing on everyone else's.
   */
  ownListId?: string | null;
  /** On the viewer's own entry: the list's id, so they can take it off. */
  id?: string;
}

/** A guest's wishlist, as the other guests of an everyone-gives-everyone event see it. */
export interface GuestWishList {
  guestId: string;
  name: string;
  /** The viewer's own entry. */
  isYou: boolean;
  /** The link: a Regibee list on this site, or any store's list. Null when they haven't added one. */
  url: string | null;
  /** When it's a Regibee list: its title and slug. */
  registry: { title: string; slug: string } | null;
  giftIdeas: string | null;
  /**
   * Gifts are mailed: their shipping address, only when the viewer may see it
   * (seesGuestAddress in src/lib/exchange-addresses.ts). Missing otherwise.
   */
  shippingAddress?: string | null;
  /** More of the guest's own lists, in the order they added them. */
  more?: GuestMoreList[];
  /**
   * On the viewer's own entry, when their account owns its Regibee list: the
   * list's id. Their row opens their own page for the list, which hides what
   * the list hides from its owner. Missing on everyone else's.
   */
  ownListId?: string | null;
  /**
   * The guest has a Regibee account the viewer may follow, and how they
   * follow it now (src/lib/guest-follow-rules.ts). Never on the viewer's own
   * entry, or for someone who isn't signed in.
   */
  follow?: GuestFollow | null;
}

/** "store.com" from a wishlist's link, for a list that isn't on Regibee. */
export function storeName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "another store";
  }
}

export function isEventType(value: unknown): value is EventType {
  return typeof value === "string" && (EVENT_TYPES as readonly string[]).includes(value);
}

export function eventTypeLabel(type: EventType): string {
  if (type === "other") return "Event";
  return EVENT_TYPE_OPTIONS.find((o) => o.value === type)?.label ?? "Event";
}

/** An event's colors, from its occasion (src/lib/occasions.ts). */
export function eventTheme(type: EventType): OccasionTheme {
  return themeForTint(occasionFor(type).tint);
}

// ── Guests ───────────────────────────────────────────────────

export const RSVP_LABELS: Record<RsvpStatus, string> = {
  yes: "Going",
  maybe: "Maybe",
  no: "Can't go",
  pending: "No reply",
  waitlist: "Waitlist",
  requested: "Asked to join",
  declined: "Declined",
};

/** A guest's own reply, as their Events tab shows it on an event they're invited to. */
export const MY_RSVP_LABELS: Record<RsvpStatus, string> = {
  yes: "You're going",
  maybe: "You said maybe",
  no: "You can't go",
  pending: "You haven't replied",
  waitlist: "You're on the waitlist",
  requested: "You asked to join",
  declined: "The host declined",
};

export interface RsvpSummary {
  /** Guests on the list. */
  guests: number;
  /** People coming: the party sizes of every "yes" added up. */
  attending: number;
  yes: number;
  maybe: number;
  /** People who said maybe, added up the same way. */
  maybeHeadcount: number;
  no: number;
  pending: number;
  /** Guests waiting for a spot, when the event has a limit. */
  waitlist: number;
  /** Guests who have been emailed an invitation. */
  invited: number;
  /** Requests waiting for a host. Requests count toward nothing else. */
  requested: number;
}

export function summarizeRsvps(
  guests: Pick<EventGuest, "rsvp_status" | "party_size" | "invited_at">[],
): RsvpSummary {
  const summary: RsvpSummary = {
    guests: guests.length,
    attending: 0,
    yes: 0,
    maybe: 0,
    maybeHeadcount: 0,
    no: 0,
    pending: 0,
    waitlist: 0,
    invited: 0,
    requested: 0,
  };
  for (const guest of guests) {
    if (guest.rsvp_status === "requested") summary.requested += 1;
    if (guest.rsvp_status === "requested" || guest.rsvp_status === "declined") {
      summary.guests -= 1;
      continue;
    }
    summary[guest.rsvp_status] += 1;
    if (guest.rsvp_status === "yes") summary.attending += guest.party_size;
    if (guest.rsvp_status === "maybe") summary.maybeHeadcount += guest.party_size;
    if (guest.invited_at) summary.invited += 1;
  }
  return summary;
}

/** "4 going · 1 maybe · 2 waiting · 3 no reply · 1 asking to join", or "No guests yet". Event cards show it. */
export function rsvpStatsText(
  summary: Pick<RsvpSummary, "guests" | "attending" | "maybe" | "pending"> & Partial<Pick<RsvpSummary, "waitlist" | "requested">>,
): string {
  const asking = summary.requested ? `${summary.requested} asking to join` : null;
  if (summary.guests === 0) return asking ?? "No guests yet";
  return [
    `${summary.attending} going`,
    summary.maybe > 0 ? `${summary.maybe} maybe` : null,
    summary.waitlist ? `${summary.waitlist} waiting` : null,
    `${summary.pending} no reply`,
    asking,
  ]
    .filter(Boolean)
    .join(" · ");
}

// Checking typed and pasted guests lives in its own file, so its tests can run
// without the rest of this one. Everything that used it from here still can.
export { isEmail, parseGuestList, type ParsedGuest } from "./guest-input";

// ── Dates and times ──────────────────────────────────────────

/** "Saturday, March 14, 2026" */
export function formatEventDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "Sat, Mar 14" */
export function formatShortEventDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** "DEC", "7" and "Sat" for a YYYY-MM-DD date, the same calendar day everywhere. */
export function eventDateParts(date: string): { month: string; day: string; weekday: string } {
  const value = new Date(`${date}T00:00:00Z`);
  const part = (options: Intl.DateTimeFormatOptions) => value.toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
  return { month: part({ month: "short" }).toUpperCase(), day: part({ day: "numeric" }), weekday: part({ weekday: "short" }) };
}

// ── "Coming up" on the home screen ───────────────────────────
// The website's Home and the phone app's both list the next few events, and
// both word each row with these.

/** A row's short status: how many are coming to the user's own event, or the user's reply. */
export function comingUpStatus(event: {
  role: "host" | "guest" | "celebrating";
  summary: Pick<RsvpSummary, "guests" | "attending"> | null;
  rsvp?: RsvpStatus;
}): string {
  if (event.summary) return event.summary.guests === 0 ? "No guests yet" : `${event.summary.attending} going`;
  if (event.role === "guest" && event.rsvp) return MY_RSVP_LABELS[event.rsvp];
  return "Celebrating you";
}

/** "Today", "Tomorrow" or "12 days". */
export function daysLeftText(days: number): string {
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `${days} days`;
}

function parseTime(time: string): { hours: number; minutes: number } | null {
  const match = time.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return { hours: Number(match[1]), minutes: Number(match[2]) };
}

/** "2:00 PM", or "2 PM" on the hour. */
function formatClock(time: string): string {
  const parsed = parseTime(time);
  if (!parsed) return time;
  const suffix = parsed.hours >= 12 ? "PM" : "AM";
  const hours = parsed.hours % 12 || 12;
  return parsed.minutes === 0
    ? `${hours} ${suffix}`
    : `${hours}:${String(parsed.minutes).padStart(2, "0")} ${suffix}`;
}

export function isTimeZone(value: string): boolean {
  if (!value || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** The zone's short name on that day, like "PDT", or null if Intl has none. */
function zoneAbbreviation(date: string, time: string, timeZone: string): string | null {
  try {
    const instant = zonedTimeToUtc(date, time, timeZone);
    const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" })
      .formatToParts(instant)
      .find((p) => p.type === "timeZoneName");
    return part?.value ?? null;
  } catch {
    return null;
  }
}

/**
 * "2 – 5 PM PDT", "2:30 PM – 12 AM PST", "2 PM" or null when the event has no
 * start time. Times are shown in the event's own zone, as the host typed them.
 */
export function formatEventTime(
  event: Pick<EventDetails, "event_date" | "start_time" | "end_time" | "time_zone">,
): string | null {
  if (!event.start_time) return null;
  const start = formatClock(event.start_time);
  let text = start;
  if (event.end_time) {
    const end = formatClock(event.end_time);
    const startSuffix = start.slice(-2);
    // "2 – 5 PM" instead of "2 PM – 5 PM" when both are in the afternoon.
    text = end.endsWith(startSuffix)
      ? `${start.slice(0, -3)} – ${end}`
      : `${start} – ${end}`;
  }
  if (event.time_zone && event.event_date) {
    const zone = zoneAbbreviation(event.event_date, event.start_time, event.time_zone);
    if (zone) text = `${text} ${zone}`;
  }
  return text;
}

// The offset of a time zone from UTC at one instant, in milliseconds.
function zoneOffsetMs(instantMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instantMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - instantMs;
}

/** The instant a wall-clock date and time happen in a time zone. */
export function zonedTimeToUtc(date: string, time: string, timeZone: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  const parsed = parseTime(time) ?? { hours: 0, minutes: 0 };
  const guess = Date.UTC(year, month - 1, day, parsed.hours, parsed.minutes);
  const offset = zoneOffsetMs(guess, timeZone);
  let result = guess - offset;
  // Near a daylight saving change the offset at the answer can differ from
  // the offset at the guess. Correct once with the answer's own offset.
  const check = zoneOffsetMs(result, timeZone);
  if (check !== offset) result = guess - check;
  return new Date(result);
}

const DEFAULT_LENGTH_MS = 2 * 60 * 60 * 1000;

export type CalendarTimes =
  | { allDay: true; start: string; end: string }
  | { allDay: false; start: Date; end: Date };

/**
 * When the event starts and ends, for calendar apps. Null when it has no
 * date. With no start time it's an all-day event. With no end time, it
 * lasts two hours. With no time zone, UTC.
 */
export function calendarTimes(
  event: Pick<EventDetails, "event_date" | "start_time" | "end_time" | "time_zone">,
): CalendarTimes | null {
  if (!event.event_date) return null;
  if (!event.start_time) {
    const next = new Date(`${event.event_date}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    return {
      allDay: true,
      start: event.event_date.replaceAll("-", ""),
      end: next.toISOString().slice(0, 10).replaceAll("-", ""),
    };
  }
  const zone = event.time_zone && isTimeZone(event.time_zone) ? event.time_zone : "UTC";
  const start = zonedTimeToUtc(event.event_date, event.start_time, zone);
  let end = event.end_time
    ? zonedTimeToUtc(event.event_date, event.end_time, zone)
    : new Date(start.getTime() + DEFAULT_LENGTH_MS);
  // An end time earlier than the start runs past midnight.
  if (end <= start) end = new Date(end.getTime() + 24 * 60 * 60 * 1000);
  return { allDay: false, start, end };
}

/** 20260314T210000Z */
export function calendarStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function eventLocationText(event: Pick<EventDetails, "location_name" | "location_address">): string {
  return [event.location_name, event.location_address?.replace(/\s*\n\s*/g, ", ")]
    .filter(Boolean)
    .join(", ");
}

/** A Google Calendar link that adds the event, or null when it has no date. */
export function googleCalendarUrl(
  event: Pick<
    EventDetails,
    "title" | "event_date" | "start_time" | "end_time" | "time_zone" | "location_name" | "location_address"
  > &
    Partial<Pick<EventDetails, "video_url">>,
  eventUrl: string,
): string | null {
  const times = calendarTimes(event);
  if (!times) return null;
  const dates = times.allDay
    ? `${times.start}/${times.end}`
    : `${calendarStamp(times.start)}/${calendarStamp(times.end)}`;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates,
    details: event.video_url ? `RSVP and details: ${eventUrl}\nJoin online: ${event.video_url}` : `RSVP and details: ${eventUrl}`,
  });
  // With no place, the link to join online is where it happens.
  const location = eventLocationText(event) || event.video_url || "";
  if (location) params.set("location", location);
  return `https://calendar.google.com/calendar/render?${params}`;
}

// The map links live in place-search.ts, with the rest of the place rules.
export { appleMapsUrl, mapSearchText, mapsUrl } from "./place-search";

/** Whether the event's day is before `today` (both YYYY-MM-DD). */
export function eventHasPassed(event: Pick<EventDetails, "event_date">, today: string): boolean {
  return Boolean(event.event_date && event.event_date < today);
}

/**
 * The words on the invitation's button that jumps to the RSVP form, or null
 * when there's nothing to answer: the event has passed, the guest has
 * replied, or only invited guests can reply and this visitor isn't one.
 */
export function invitationReplyCta(rsvp: {
  guest: { status: RsvpStatus } | null;
  openRsvp: boolean;
  passed: boolean;
  mealTrain: boolean;
  /** RSVPs are closed for another reason: the reply-by date or a cancellation. */
  closed?: string | null;
  /** Someone on the plain link asks to join instead of RSVPing. */
  askToJoin?: boolean;
  /** The guest only has a save the date so far (src/lib/event-sends.ts). */
  waitingForInvitation?: boolean;
}): string | null {
  if (rsvp.passed || rsvp.closed || rsvp.waitingForInvitation) return null;
  if (rsvp.guest ? rsvp.guest.status !== "pending" : !rsvp.openRsvp) return null;
  if (!rsvp.guest && rsvp.askToJoin) return "Ask to join";
  return rsvp.mealTrain ? "Sign up to help" : "RSVP";
}

export { COMMON_TIME_ZONES, timeZoneLabel, timeZoneOptions } from "./time-zones";

// ── What hosts see ───────────────────────────────────────────

/**
 * A guest as the host's pages get them. The host never learns who drew
 * whom, and guests are told only their Secret Santa sees their wishlist,
 * ideas and address. So those are blanked before the page gets the guest.
 * The wishlist and ideas become "added" when the guest gave them, so the
 * host can see who still needs to. Who added the guest is an account id, so
 * it stays on the server.
 */
export function guestForHost(guest: EventGuest): EventGuest {
  const { invited_by: _invitedBy, ...shown } = guest;
  return {
    ...shown,
    giftee_id: null,
    shipping_address: guest.shipping_address ? "added" : null,
    wishlist_url: guest.wishlist_url ? "added" : null,
    wishlist_registry_id: null,
    gift_ideas: guest.gift_ideas ? "added" : null,
  };
}

/** How a gift exchange stands, for the host, without saying who drew whom. */
export interface ExchangeStatus {
  participants: number;
  /** Participants who added a wishlist or gift ideas. */
  withWishlist: number;
  /** Participants with no email, who need their link texted to them. */
  withoutEmail: number;
  /** For a mailed exchange: participants with no shipping address. */
  withoutAddress: number;
  /**
   * After a draw, someone joined or left, so not everyone gives and receives
   * exactly once. The host should draw again.
   */
  stale: boolean;
}

export function exchangeStatus(guests: EventGuest[], exchange: Pick<GiftExchange, "drawn_at" | "mailed">): ExchangeStatus {
  const participants = guests.filter((g) => g.in_exchange);
  const ids = new Set(participants.map((g) => g.id));
  const receivers = new Set(participants.map((g) => g.giftee_id).filter((id): id is string => Boolean(id)));
  const stale =
    Boolean(exchange.drawn_at) &&
    (participants.some((g) => !g.giftee_id || !ids.has(g.giftee_id)) ||
      participants.some((g) => !receivers.has(g.id)) ||
      guests.some((g) => !g.in_exchange && g.giftee_id));
  return {
    participants: participants.length,
    withWishlist: participants.filter((g) => g.wishlist_url || g.gift_ideas).length,
    withoutEmail: participants.filter((g) => !g.email).length,
    withoutAddress: exchange.mailed ? participants.filter((g) => !g.shipping_address).length : 0,
    stale,
  };
}
