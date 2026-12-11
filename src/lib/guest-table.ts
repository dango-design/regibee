// The host's guest list as a table (src/components/guest-table.tsx): what its
// columns say, how they sort, the to-dos above it (GuestTodos), and the Emails
// view, which has one column per email the host sent.
//
// Only relative imports of files with no imports of their own, so the phone
// app shares it (mobile/src/components/event/guests-panel.tsx).

import { canEmail } from "./guest-emails.ts";
import { remindableGuests } from "./event-updates.ts";
import { seenState, type SeenState } from "./guest-opens.ts";
import { messageOf, type GuestMessage } from "./guest-messages.ts";
import { answerLines, storedAnswers, type RsvpQuestion } from "./rsvp-questions.ts";
import { byHousehold, familiesTogether, familyOf, householdName } from "./households.ts";

/** The fields of a guest the table reads. EventGuest has them all. */
export interface TableGuest {
  id: string;
  /** Their family (src/lib/households.ts): a guest with no address is reached through it. */
  household_id?: string | null;
  /** The family's name, when the host gave it one. */
  household_name?: string | null;
  /** The person's place in their family, from 0. */
  household_position?: number | null;
  /** Someone a guest added without a name ("Maria's guest"). */
  unnamed?: boolean | null;
  name: string;
  email: string | null;
  email_hidden?: boolean;
  phone?: string | null;
  rsvp_status: string;
  party_size: number;
  kids_count: number;
  invited_at: string | null;
  reminded_at: string | null;
  save_the_date_at?: string | null;
  invite_method?: string | null;
  added_by_guest?: boolean;
  responded_at?: string | null;
  first_opened_at?: string | null;
  email_delivered_at?: string | null;
  email_bounced_at?: string | null;
  email_opened_at?: string | null;
  email_stopped?: boolean;
  created_at?: string;
}

function method(guest: TableGuest): "mail" | "in_person" | null {
  return guest.invite_method === "mail" || guest.invite_method === "in_person" ? guest.invite_method : null;
}

function time(at: string | null | undefined): number {
  const t = at ? Date.parse(at) : NaN;
  return Number.isFinite(t) ? t : 0;
}

// ── Last sent ────────────────────────────────────────────────

/** What the guest got last, for the "Last sent" column. */
export interface LastSent {
  label: string;
  at: string | null;
  /** Nothing has gone to them yet. */
  none: boolean;
}

/**
 * "Reminder", "Invitation", "Save the date", "Text", "By mail", "In person",
 * "From the event link" or "Not sent", with its date when there is one.
 */
export function lastSent(guest: TableGuest): LastSent {
  const how = method(guest);
  if (how) return { label: how === "mail" ? "By mail" : "In person", at: null, none: false };
  if (guest.invited_at && guest.reminded_at && time(guest.reminded_at) > time(guest.invited_at)) {
    return { label: "Reminder", at: guest.reminded_at, none: false };
  }
  if (guest.invited_at) {
    // markTextInvited sets invited_at with no email, so a guest with only a phone was texted.
    const texted = !canEmail(guest) && Boolean(guest.phone);
    return { label: texted ? "Text" : "Invitation", at: guest.invited_at, none: false };
  }
  if (guest.added_by_guest) return { label: "From the event link", at: null, none: false };
  if (guest.save_the_date_at) return { label: "Save the date", at: guest.save_the_date_at, none: false };
  return { label: "Not sent", at: null, none: true };
}

// ── How the email went ───────────────────────────────────────

export type ProgressTone = "strong" | "medium" | "light" | "outline" | "error";

export interface Progress {
  state: SeenState;
  label: string;
  tone: ProgressTone;
}

const TONES: Record<SeenState, ProgressTone> = {
  opened: "strong",
  email_opened: "medium",
  delivered: "light",
  not_opened: "outline",
  bounced: "error",
};

/**
 * The "Email" column. For a guest who hasn't replied, how far they got
 * (seenState). For one who has, only how their email went: delivered,
 * opened or bounced. Their answer is in the RSVP column, and Regibee can't
 * tell whether anyone wrote back to an email. Null when there's nothing to
 * say.
 */
export function guestProgress(guest: TableGuest, labels: Record<SeenState, string>, stoppedLabel: string): Progress | null {
  const state = progressState(guest);
  if (!state) return null;
  return { state, label: state === "bounced" && guest.email_stopped ? stoppedLabel : labels[state], tone: TONES[state] };
}

function progressState(guest: TableGuest): SeenState | null {
  if (guest.rsvp_status === "pending") return seenState(guest);
  // Answered: only how the email went, or null with no email sent or nothing heard back.
  if (!guest.invited_at || guest.added_by_guest) return null;
  if (guest.email_bounced_at) return "bounced";
  if (guest.email_opened_at) return "email_opened";
  if (guest.email_delivered_at) return "delivered";
  return null;
}

// ── Sorting ──────────────────────────────────────────────────

export type SortKey = "name" | "rsvp" | "people" | "sent" | "email";
export interface Sort {
  key: SortKey;
  dir: "asc" | "desc";
}

/** Going first, then maybe, waiting, no reply and can't go. */
const RSVP_ORDER: Record<string, number> = { yes: 0, maybe: 1, waitlist: 2, pending: 3, no: 4 };
/** Furthest first: viewed, opened, delivered, not opened, bounced, then nothing sent. */
const PROGRESS_ORDER: Record<string, number> = { opened: 0, email_opened: 1, delivered: 2, not_opened: 3, bounced: 4 };

/** How many people a guest's row counts: those coming, or none. */
export function peopleComing(guest: TableGuest): number {
  return guest.rsvp_status === "yes" || guest.rsvp_status === "maybe" || guest.rsvp_status === "waitlist" ? guest.party_size : 0;
}

export interface SortGuestsOptions<G extends TableGuest = TableGuest> {
  /** Keep families together and sort each family as one unit. */
  groupFamilies?: boolean;
  /** Every guest on the event, for naming each family when a filter hides some members. */
  everyone?: readonly G[];
  /**
   * The guests come in an order the host set by hand. With no sort and
   * families not grouped, the list keeps that order instead of pulling each
   * family's people together.
   */
  manualOrder?: boolean;
}

function sortValue(guest: TableGuest, key: SortKey): number | string {
  switch (key) {
    case "name":
      return guest.name.trim().toLocaleLowerCase();
    case "rsvp":
      return RSVP_ORDER[guest.rsvp_status] ?? 9;
    case "people":
      return peopleComing(guest);
    case "sent":
      return time(lastSent(guest).at);
    case "email": {
      const state = progressState(guest);
      return state ? PROGRESS_ORDER[state] : 9;
    }
  }
}

/** Leading "The " doesn't count when sorting family names ("The Garcias" sorts under G). */
function familyNameSortKey(name: string): string {
  return name.trim().replace(/^the\s+(?=\S)/i, "").toLocaleLowerCase();
}

function familySortValue<G extends TableGuest>(members: readonly G[], key: SortKey, all: readonly G[]): number | string {
  const first = members[0];
  const fullFamily = first.household_id ? familyOf(first, all) : [first];
  const isFamily = fullFamily.length >= 2;
  if (!isFamily && members.length === 1) return sortValue(first, key);

  switch (key) {
    case "name":
      return isFamily ? familyNameSortKey(householdName(fullFamily)) : first.name.trim().toLocaleLowerCase();
    case "rsvp":
      // Best/highest-priority status among visible members (e.g. Going before Maybe/No reply).
      return Math.min(...members.map((m) => RSVP_ORDER[m.rsvp_status] ?? 9));
    case "people":
      return members.reduce((sum, m) => sum + peopleComing(m), 0);
    case "sent":
      // Most recent send timestamp so a member with no timestamp (e.g. a child) doesn't drag the family down.
      return Math.max(...members.map((m) => time(lastSent(m).at)));
    case "email": {
      // Ignore members without an email/progress state; keep any bounce visible rather than hiding it behind an open.
      const states = members.map(progressState).filter((s): s is SeenState => s !== null);
      if (states.length === 0) return 9;
      if (states.includes("bounced")) return PROGRESS_ORDER.bounced;
      return Math.min(...states.map((s) => PROGRESS_ORDER[s]));
    }
  }
}

/**
 * The guests in the order a column asks for. Ties keep the order they came
 * in. With `groupFamilies`, families stay together in their own member order
 * and sort as one unit. Without a sort, a family's people sit next to each
 * other whether or not families are grouped: turning grouping off only drops
 * the family header. Once the host has dragged guests into an order of their
 * own (`manualOrder`), the flat list keeps that order as it came.
 */
export function sortGuests<G extends TableGuest>(
  guests: readonly G[],
  sort: Sort | null,
  options?: SortGuestsOptions<G>,
): G[] {
  const groupFamilies = options?.groupFamilies ?? false;
  if (!sort) return groupFamilies || !options?.manualOrder ? familiesTogether(guests) : [...guests];
  const sign = sort.dir === "asc" ? 1 : -1;
  if (groupFamilies) {
    const all = options?.everyone ?? guests;
    return byHousehold(guests)
      .map((members, index) => ({ members, index, value: familySortValue(members, sort.key, all) }))
      .sort((a, b) => {
        if (a.value < b.value) return -sign;
        if (a.value > b.value) return sign;
        return a.index - b.index;
      })
      .flatMap((unit) => unit.members);
  }
  return guests
    .map((guest, index) => ({ guest, index, value: sortValue(guest, sort.key) }))
    .sort((a, b) => {
      if (a.value < b.value) return -sign;
      if (a.value > b.value) return sign;
      return a.index - b.index;
    })
    .map((row) => row.guest);
}

/** Clicking a column's heading: sort by it, then the other way, then back to the list's own order. */
export function nextSort(current: Sort | null, key: SortKey): Sort | null {
  // Dates and counts read best biggest first.
  const first: Sort["dir"] = key === "sent" || key === "people" ? "desc" : "asc";
  if (!current || current.key !== key) return { key, dir: first };
  if (current.dir === first) return { key, dir: first === "asc" ? "desc" : "asc" };
  return null;
}

// ── The People column ────────────────────────────────────────

/**
 * "4 · 2 kids" for people coming, "2 of 3" when some of a family can't come,
 * "—" for someone who can't go, and how many are invited for no reply yet.
 */
export function peopleText(guest: TableGuest, invited: number, askKids: boolean): string {
  if (guest.rsvp_status === "no") return "—";
  const coming = peopleComing(guest);
  if (!coming) return String(invited);
  const of = invited > 1 && coming < invited ? ` of ${invited}` : "";
  const kids = askKids && guest.kids_count > 0 ? ` · ${guest.kids_count} ${guest.kids_count === 1 ? "child" : "children"}` : "";
  return `${coming}${of}${kids}`;
}

// ── To-dos ───────────────────────────────────────────────────

/** What on the guest list needs the host, each list in the guests' order. */
export interface GuestTodos<G> {
  /** Not invited, with an email Regibee can send to. */
  toEmail: G[];
  /** Not invited, with no email but a phone number. */
  toText: G[];
  /** Not invited, with neither: the host copies their link. */
  noWay: G[];
  /** No reply, and Regibee stopped emailing their address or the last email bounced. */
  bounced: G[];
  /**
   * Invited by email, no reply, and not reminded in the last day: the guests
   * Remind reaches (remindableGuests). An address that bounced once is still
   * emailed, so it can be here and under `bounced` too.
   */
  remind: G[];
  /** Invited in person or by mail, no reply: the host sets their answer. */
  offline: G[];
}

export function guestTodos<G extends TableGuest>(guests: readonly G[], now: number = Date.now()): GuestTodos<G> {
  const pending = guests.filter((g) => g.rsvp_status === "pending");
  const isBounced = (g: G) => Boolean(g.email_stopped) || (Boolean(g.invited_at) && seenState(g) === "bounced");
  const notSent = pending.filter((g) => !g.invited_at && !method(g) && !g.added_by_guest);
  const ownAddress = (g: G) => canEmail(g) && !g.email_stopped;
  // A guest with no address of their own, like a kid, is reached through
  // their family's addresses (familyEmails in src/lib/event-updates.ts).
  const emailable = (g: G) =>
    ownAddress(g) ||
    (Boolean(g.household_id) && guests.some((o) => o.id !== g.id && o.household_id === g.household_id && ownAddress(o)));
  return {
    toEmail: notSent.filter(emailable),
    toText: notSent.filter((g) => !emailable(g) && Boolean(g.phone)),
    noWay: notSent.filter((g) => !emailable(g) && !g.phone && !g.email_stopped),
    bounced: pending.filter(isBounced),
    remind: remindableGuests(guests as G[], now, emailable),
    offline: pending.filter((g) => method(g) !== null),
  };
}

// ── The Emails view ──────────────────────────────────────────

/** How one send went for one guest, as event_send_guests keeps it. */
export type SendResult = "sent" | "delivered" | "opened" | "bounced";

/** The fields of a send the Emails view reads. EventSendSummary has them all. */
export interface GridSend {
  id: string;
  kind: string;
  status: string;
  guestIds: string[];
  sendAt: string | null;
  sentAt: string | null;
  automatic: boolean;
  /** By guest id: how it went for each guest it reached. Older servers leave it out. */
  results?: Record<string, SendResult>;
}

/** The sends that get a column: those sent or waiting to go, oldest first. Drafts don't. */
export function gridSends<S extends GridSend>(sends: readonly S[]): S[] {
  const when = (s: S) => time(s.sentAt ?? s.sendAt);
  return sends.filter((s) => s.status === "sent" || s.status === "scheduled" || s.status === "sending").sort((a, b) => when(a) - when(b));
}

export type SendCell = SendResult | "skipped" | "scheduled" | null;

/**
 * One guest's cell under one send: how it went, "scheduled" for a send still
 * to go, "skipped" when the send picked them but didn't reach them (no email,
 * or their address stopped), or null when it wasn't for them.
 */
export function sendCell(send: GridSend, guestId: string): SendCell {
  if (send.status === "scheduled" || send.status === "sending") return send.guestIds.includes(guestId) ? "scheduled" : null;
  const result = send.results?.[guestId];
  if (result) return result;
  return send.guestIds.includes(guestId) ? "skipped" : null;
}

/** Keeps the furthest a send got for a guest: bounced, then opened, delivered and sent. */
export function sendResult(row: { delivered_at: string | null; opened_at: string | null; bounced_at: string | null }): SendResult {
  if (row.bounced_at) return "bounced";
  if (row.opened_at) return "opened";
  if (row.delivered_at) return "delivered";
  return "sent";
}

export const SEND_CELL_LABELS: Record<Exclude<SendCell, null>, string> = {
  opened: "Opened",
  delivered: "Delivered",
  sent: "Sent",
  bounced: "Bounced",
  skipped: "Skipped",
  scheduled: "Scheduled",
};

// ── Search ───────────────────────────────────────────────────

/** Whether a guest matches what the host typed: any word of their name, their email, or a family person's name. */
export function matchesSearch(guest: TableGuest, query: string, memberNames: readonly string[] = []): boolean {
  const q = query.trim().toLocaleLowerCase();
  if (!q) return true;
  return [guest.name, guest.email ?? "", ...memberNames].some((text) => text.toLocaleLowerCase().includes(q));
}

// ── Family-wide facts ────────────────────────────────────────

/** The fields of a family member needed to lift single RSVP-wide values onto the family row. */
export interface FamilyFactGuest {
  id: string;
  rsvp_status: string;
  answers?: unknown;
  rsvp_note?: string | null;
  message?: GuestMessage | null;
}

/**
 * RSVP-wide values that apply to a whole family rather than individual people,
 * so the table can show them once on the family's header row instead of
 * repeating or burying them on a single member row.
 */
export interface FamilySharedFacts {
  /** Answers to once-per-RSVP questions (`per === "party"`) shared by everyone coming who answered. */
  answers: Record<string, string>;
  /** Sign-ups claimed by one person for the family, or null when none or split across members. */
  signups: string[] | null;
  /** The single message for the family, or null when none or when members left different messages. */
  message: GuestMessage | null;
}

function isComingStatus(status: string): boolean {
  return status === "yes" || status === "maybe" || status === "waitlist";
}

/**
 * Pulls out single RSVP-wide values for a family's visible rows:
 * - Once-per-RSVP questions (`per === "party"`) when every coming member who answered gave the same answer.
 * - Sign-ups when only one person in the family claimed them (the person who answered for the family).
 * - Message when only one person left a message (or everyone has the same message).
 * Anything that varies across people stays on each person's own row.
 */
export function familySharedFacts(
  members: readonly FamilyFactGuest[],
  questions: readonly RsvpQuestion[],
  signups?: Record<string, string[]>,
): FamilySharedFacts {
  const answers: Record<string, string> = {};
  const partyQuestions = questions.filter((q) => q.per === "party");
  if (partyQuestions.length > 0) {
    const byQuestion = new Map<string, Set<string>>();
    for (const member of members) {
      if (!isComingStatus(member.rsvp_status)) continue;
      const lines = answerLines(partyQuestions, storedAnswers(member.answers));
      for (const question of partyQuestions) {
        const value = lines.find((line) => line.label === question.label)?.value;
        if (!value) continue;
        let seen = byQuestion.get(question.id);
        if (!seen) {
          seen = new Set();
          byQuestion.set(question.id, seen);
        }
        seen.add(value);
      }
    }
    for (const question of partyQuestions) {
      const seen = byQuestion.get(question.id);
      if (seen && seen.size === 1) {
        answers[question.id] = [...seen][0];
      }
    }
  }

  let sharedSignups: string[] | null = null;
  if (signups) {
    const claimed = members.map((m) => signups[m.id] ?? []).filter((items) => items.length > 0);
    if (claimed.length === 1) sharedSignups = claimed[0];
  }

  let sharedMessage: GuestMessage | null = null;
  const messages = members
    .map((m) => messageOf({ rsvp_note: m.rsvp_note ?? null, message: m.message }))
    .filter((m): m is GuestMessage => m !== null);
  if (messages.length === 1) {
    sharedMessage = messages[0];
  } else if (messages.length > 1 && messages.every((m) => m.text === messages[0].text && m.from === messages[0].from)) {
    sharedMessage = messages[0];
  }

  return { answers, signups: sharedSignups, message: sharedMessage };
}
