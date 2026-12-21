// The host's guest list as a table (src/components/guest-table.tsx): what its
// columns say, how they sort, the to-dos above it (GuestTodos), and the Emails
// view, which has one column per email the host sent.
//
// Only relative imports of files with no imports of their own, so the phone
// app shares it (mobile/src/components/event/guests-panel.tsx).

import { canEmail } from "./guest-emails.ts";
import { guestsToNudge, remindableGuests, type NudgeEvent } from "./event-updates.ts";
import { seenState, trackingState, type SeenState } from "./guest-opens.ts";
import { messageOf, type GuestMessage } from "./guest-messages.ts";
import { answerLines, storedAnswers, type RsvpQuestion } from "./rsvp-questions.ts";
import { byHousehold, familiesTogether, familyOf, firstName, householdName, namesList } from "./households.ts";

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

// ── The line under the RSVP ──────────────────────────────────

export type ProgressTone = "strong" | "medium" | "light" | "outline" | "error";

export interface Progress {
  state: SeenState;
  label: string;
  tone: ProgressTone;
  /**
   * For someone reached through a family member's email: how that email
   * went, "Krystal: Viewed invite". The label then names who it went to.
   */
  detail?: string;
}

const TONES: Record<SeenState, ProgressTone> = {
  opened: "strong",
  email_opened: "medium",
  delivered: "light",
  not_opened: "outline",
  bounced: "error",
};

/**
 * The line under a guest's RSVP. For a guest who hasn't replied, how far
 * they got (seenState). For one who has, only a bounce or a stopped address,
 * since later emails won't reach them. Their answer is the RSVP itself, and
 * how each email went is on the Emails view. Null when there's nothing to
 * say.
 *
 * It describes the guest, not the last thing sent: "May have opened email" is the
 * first open of any tracked email, and a bounce can come from any email.
 *
 * A guest with no address of their own, reached through a family member's
 * email (reachedVia), says "Via Krystal", with the tone of how far that
 * email got. `everyone` is every guest on the event, so the family can be
 * found.
 */
export function guestProgress(
  guest: TableGuest,
  labels: Record<SeenState, string>,
  stoppedLabel: string,
  everyone: readonly TableGuest[] = [],
): Progress | null {
  const state = progressState(guest, everyone);
  if (!state) return null;
  // A guest who opened their own link speaks for themselves.
  const via = guest.first_opened_at ? [] : pendingVia(guest, everyone);
  if (via.length > 0) {
    const stopped = state === "bounced" && via.every((g) => g.email_stopped);
    return {
      state,
      label: viaLabel(via),
      tone: TONES[state],
      detail: `${namesList(via.map((g) => firstName(g.name)))}: ${stopped ? stoppedLabel : labels[state]}`,
    };
  }
  return { state, label: state === "bounced" && guest.email_stopped ? stoppedLabel : labels[state], tone: TONES[state] };
}

function progressState(guest: TableGuest, everyone: readonly TableGuest[]): SeenState | null {
  if (guest.rsvp_status === "pending") return familySeenState(guest, everyone);
  return guest.email_bounced_at || guest.email_stopped ? "bounced" : null;
}

// ── Reached through family ───────────────────────────────────

function wasSent(guest: TableGuest): boolean {
  return Boolean(guest.invited_at || guest.save_the_date_at || guest.reminded_at);
}

/**
 * The family members whose emails reached a guest with no address of their
 * own, like a child: reachFamilies (src/lib/households.ts) sends them the
 * email for the whole family, and marks everyone it covers as sent. Their
 * delivery, opens and link views are recorded on the person it went to, so
 * the guest list reads them from there. Empty for a guest who has an
 * address, was invited by mail, in person or by text, or was sent nothing.
 */
export function reachedVia<G extends TableGuest>(guest: G, everyone: readonly G[]): G[] {
  if (canEmail(guest) || method(guest) || guest.phone || !guest.household_id || !wasSent(guest)) return [];
  return familyOf(guest, everyone).filter((g) => g.id !== guest.id && canEmail(g) && wasSent(g));
}

function pendingVia<G extends TableGuest>(guest: G, everyone: readonly G[]): G[] {
  return guest.rsvp_status === "pending" ? reachedVia(guest, everyone) : [];
}

/** "Via Krystal", or "Via Krystal & Joe". */
export function viaLabel(via: readonly { name: string }[]): string {
  return `Via ${namesList(via.map((g) => firstName(g.name)))}`;
}

/** The furthest of some states: viewed, opened, delivered, not opened, then bounced. */
function furthest(states: readonly (SeenState | null)[]): SeenState | null {
  let best: SeenState | null = null;
  for (const state of states) {
    if (state && (!best || PROGRESS_ORDER[state] < PROGRESS_ORDER[best])) best = state;
  }
  return best;
}

/**
 * Where a guest who hasn't replied stands (seenState). For a guest reached
 * through family (reachedVia), the furthest the family's emails got, unless
 * they opened their own link. The guest list's line, its filters and its
 * RSVP sort all use it.
 */
export function familySeenState(guest: TableGuest, everyone: readonly TableGuest[]): SeenState | null {
  const own = seenState(guest);
  if (!own || own === "opened") return own;
  const via = reachedVia(guest, everyone);
  if (via.length === 0) return own;
  return furthest(via.map(trackingState)) ?? own;
}

/** How many guests are in each state, for the filters, counting family as familySeenState does. */
export function familySeenCounts(guests: readonly TableGuest[], everyone: readonly TableGuest[]): Record<SeenState, number> {
  const counts: Record<SeenState, number> = { opened: 0, email_opened: 0, delivered: 0, not_opened: 0, bounced: 0 };
  for (const guest of guests) {
    const state = familySeenState(guest, everyone);
    if (state) counts[state] += 1;
  }
  return counts;
}

// ── Sorting ──────────────────────────────────────────────────

export type SortKey = "name" | "rsvp" | "people" | "sent";
export interface Sort {
  key: SortKey;
  dir: "asc" | "desc";
}

/** Going first, then maybe, waiting, no reply and can't go. */
const RSVP_ORDER: Record<string, number> = { yes: 0, maybe: 1, waitlist: 2, pending: 3, no: 4 };
/** Furthest first: viewed, opened, delivered, not opened, bounced, then nothing to say. */
const PROGRESS_ORDER: Record<string, number> = { opened: 0, email_opened: 1, delivered: 2, not_opened: 3, bounced: 4 };

/** The RSVP sort: by answer, then within each answer by the line under it, furthest first. */
function rsvpSortValue(guest: TableGuest, everyone: readonly TableGuest[]): number {
  const state = progressState(guest, everyone);
  return (RSVP_ORDER[guest.rsvp_status] ?? 9) * 10 + (state ? PROGRESS_ORDER[state] : 5);
}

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

function sortValue(guest: TableGuest, key: SortKey, all: readonly TableGuest[]): number | string {
  switch (key) {
    case "name":
      return guest.name.trim().toLocaleLowerCase();
    case "rsvp":
      return rsvpSortValue(guest, all);
    case "people":
      return peopleComing(guest);
    case "sent":
      return time(lastSent(guest).at);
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
  if (!isFamily && members.length === 1) return sortValue(first, key, all);

  switch (key) {
    case "name":
      return isFamily ? familyNameSortKey(householdName(fullFamily)) : first.name.trim().toLocaleLowerCase();
    case "rsvp":
      // The best answer among visible members (Going before Maybe and No reply), then how far that member got.
      return Math.min(...members.map((m) => rsvpSortValue(m, all)));
    case "people":
      return members.reduce((sum, m) => sum + peopleComing(m), 0);
    case "sent":
      // Most recent send timestamp so a member with no timestamp (e.g. a child) doesn't drag the family down.
      return Math.max(...members.map((m) => time(lastSent(m).at)));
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
  const all = options?.everyone ?? guests;
  if (groupFamilies) {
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
    .map((guest, index) => ({ guest, index, value: sortValue(guest, sort.key, all) }))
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

// ── The counts above the list ────────────────────────────────

/** One count in the "Other replies" group, like 5 maybe. */
export interface ReplyCount {
  count: number;
  /** "maybe", "can't go", "no reply" or "waiting". */
  label: string;
}

/** The counts at the top of the Guests tab, in three groups side by side. */
export interface GuestCounts {
  /** People coming, children included. */
  going: number;
  /** "55 adults, 15 children", or null when no child is coming or the event doesn't count them. */
  split: string | null;
  /** True when the guest limit is reached. */
  full: boolean;
  /** Waiting, maybe, can't go and no reply, leaving out the zeros. Empty when every guest is going. */
  replies: ReplyCount[];
  /**
   * How many guests have the invitation, out of all of them: everyone but the
   * guests "Not sent" lists (notSentGuests). Null with no guests, when the page shows no counts.
   */
  invitations: { sent: number; total: number; note: string } | null;
}

/**
 * Groups the counts so a host can tell them apart: who's going (adults and
 * children), the other answers, and how many invitations went out. Maybe is
 * counted in people, like going. Can't go, no reply and waiting count guests.
 */
export function guestCounts(input: {
  summary: { attending: number; maybeHeadcount: number; no: number; pending: number; waitlist: number; invited: number; guests: number };
  /** Children among the people going. */
  kidsComing: number;
  /** The event counts children: it asks, or the host marked some guests as children. */
  countsKids: boolean;
  spotsLeft: number | null;
  /** Guests with no invitation yet, as notSentGuests counts them, so this matches the "Not sent" filter. */
  notSent: number;
}): GuestCounts {
  const { summary, kidsComing, countsKids, spotsLeft, notSent } = input;
  const adults = summary.attending - kidsComing;
  const split =
    countsKids && kidsComing > 0
      ? `${adults} ${adults === 1 ? "adult" : "adults"}, ${kidsComing} ${kidsComing === 1 ? "child" : "children"}`
      : null;
  const replies: ReplyCount[] = [
    { count: summary.waitlist, label: "waiting" },
    { count: summary.maybeHeadcount, label: "maybe" },
    { count: summary.no, label: "can't go" },
    { count: summary.pending, label: "no reply" },
  ].filter((reply) => reply.count > 0);
  return {
    going: summary.attending,
    split,
    full: spotsLeft === 0,
    replies,
    invitations:
      summary.guests === 0
        ? null
        : {
            sent: Math.max(summary.guests - notSent, 0),
            total: summary.guests,
            note: notSent <= 0 ? "All sent" : `${notSent} not sent yet`,
          },
  };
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
   * Invited by email, no reply, and not reminded in the last day: everyone a
   * reminder can reach (remindableGuests), for "Remind guests" in the "…"
   * menu. An address that bounced once is still emailed, so it can be here
   * and under `bounced` too.
   */
  remindable: G[];
  /** Those of `remindable` who are due a nudge now (guestsToNudge): "Needs you" lists only them. */
  remind: G[];
  /** Invited in person or by mail, no reply: the host sets their answer. */
  offline: G[];
}

/**
 * Guests who still need the invitation: no reply, never sent it, not invited
 * in person or by mail, and not added by a guest. A guest who answered has it.
 */
export function notSentGuests<G extends TableGuest>(guests: readonly G[]): G[] {
  return guests.filter((g) => g.rsvp_status === "pending" && !g.invited_at && !method(g) && !g.added_by_guest);
}

export function guestTodos<G extends TableGuest>(guests: readonly G[], event: NudgeEvent, now: number = Date.now()): GuestTodos<G> {
  const pending = guests.filter((g) => g.rsvp_status === "pending");
  const isBounced = (g: G) => Boolean(g.email_stopped) || (Boolean(g.invited_at) && seenState(g) === "bounced");
  const notSent = notSentGuests(pending);
  const ownAddress = (g: G) => canEmail(g) && !g.email_stopped;
  // A guest with no address of their own, like a kid, is reached through
  // their family's addresses (familyEmails in src/lib/event-updates.ts).
  const emailable = (g: G) =>
    ownAddress(g) ||
    (Boolean(g.household_id) && guests.some((o) => o.id !== g.id && o.household_id === g.household_id && ownAddress(o)));
  const remindable = remindableGuests(guests as G[], now, emailable);
  return {
    toEmail: notSent.filter(emailable),
    toText: notSent.filter((g) => !emailable(g) && Boolean(g.phone)),
    noWay: notSent.filter((g) => !emailable(g) && !g.phone && !g.email_stopped),
    bounced: pending.filter(isBounced),
    remindable,
    remind: guestsToNudge(remindable, event, now),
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

/** Furthest first, for picking the best of a family's emails: a bounce only when nothing else got through. */
const RESULT_ORDER: Record<SendResult, number> = { opened: 0, delivered: 1, sent: 2, bounced: 3 };

/**
 * One guest's cell under one send, for someone with no address of their
 * own: the email that reached them went to a family member, and how it went
 * is recorded on that person. So their own row only ever says "Sent". This
 * gives the family member's result instead, with who it went to ("via
 * Krystal"). Anyone else gets sendCell as it is, and `via` is null.
 */
export function familySendCell<G extends TableGuest>(
  send: GridSend,
  guest: G,
  everyone: readonly G[],
): { cell: SendCell; via: string | null } {
  const own = sendCell(send, guest.id);
  if (own !== "sent" || canEmail(guest)) return { cell: own, via: null };
  const via = familyOf(guest, everyone).filter((g) => g.id !== guest.id && canEmail(g) && send.results?.[g.id]);
  if (via.length === 0) return { cell: own, via: null };
  const results = via.map((g) => send.results![g.id]).sort((a, b) => RESULT_ORDER[a] - RESULT_ORDER[b]);
  return { cell: results[0], via: viaLabel(via).replace(/^Via/, "via") };
}

/** Keeps the furthest a send got for a guest: bounced, then opened, delivered and sent. */
export function sendResult(row: { delivered_at: string | null; opened_at: string | null; bounced_at: string | null }): SendResult {
  if (row.bounced_at) return "bounced";
  if (row.opened_at) return "opened";
  if (row.delivered_at) return "delivered";
  return "sent";
}

export const SEND_CELL_LABELS: Record<Exclude<SendCell, null>, string> = {
  opened: "May have opened",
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
