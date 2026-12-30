// The host's Messages tab as one timeline: every email to guests, from the
// invitation to the event. "Today" is between what went out and what's next:
// drafts, scheduled emails, the two reminders Regibee sends by itself, and
// suggestions. It opens newest first, with the event on top, and the host can
// turn it around (shownTimeline). Each row says who it's for and why it goes then.
//
// A suggestion is only a row: nothing is saved and nothing goes until the
// host writes it. They can turn one down (events.dismissed_suggestions).
//
// Only relative imports of shared files, so the phone app can use it. The
// website's is src/components/message-timeline.tsx, and the app's is
// mobile/src/components/event/message-timeline.tsx.

import {
  guestsInGroup,
  isUnsentCopy,
  readInviteMethod,
  sendGroupLabel,
  sendKindLabel,
  type EventSendSummary,
  type GroupGuest,
  type SendKind,
  type SendTo,
  waitingForInvitation,
} from "./event-sends.ts";
import type { TableGuest } from "./guest-table.ts";
import { sendRecipients } from "./recipients.ts";
import { addDays, dateIn, dayBeforeReminderDate, daysBetween, familyEmails, inAudience, rsvpReminderDays, type EventMessage } from "./event-updates.ts";

export type Suggestion = "invitation" | "reply_reminder" | "signup";
export const SUGGESTIONS: Suggestion[] = ["invitation", "reply_reminder", "signup"];

export function isSuggestion(value: unknown): value is Suggestion {
  return typeof value === "string" && (SUGGESTIONS as string[]).includes(value);
}

/** How long before the event an invitation usually goes. */
export const INVITE_DAYS_BEFORE = 28;
/** How long after the invitation a reminder to reply helps, with no reply-by date to count back from. */
export const REPLY_REMINDER_DAYS_AFTER = 10;
/** How long before the event to ask again about the sign-up sheet. */
export const SIGNUP_DAYS_BEFORE = 7;

/** What the timeline reads from the event. */
export interface TimelineEvent {
  event_date: string | null;
  rsvp_by: string | null;
  time_zone: string | null;
  cancelled_at?: string | null;
  auto_rsvp_reminder?: boolean | null;
  rsvp_reminder_days?: number | null;
  rsvp_reminded_for?: string | null;
  remind_day_before?: boolean | null;
  day_before_days?: number | null;
  reminded_for?: string | null;
  dismissed_suggestions?: string[] | null;
  rsvp_reminder_skip?: string[] | null;
  day_before_skip?: string[] | null;
}

export type TimelineGuest = GroupGuest & {
  name: string;
  invited_at: string | null;
  email: string | null;
  /** Regibee stopped emailing their address after it bounced. */
  email_stopped?: boolean;
  reminded_at?: string | null;
  unnamed?: boolean;
  email_hidden?: boolean;
  invite_method?: string | null;
  save_the_date_at?: string | null;
  party_size?: number | null;
};

/** What decides whether the day-before reminder also asks guests who haven't replied. */
type DayBeforeEvent = Pick<TimelineEvent, "rsvp_by" | "auto_rsvp_reminder" | "rsvp_reminder_days">;

/**
 * Whether the day-before reminder, going on `date`, is also for guests who
 * haven't replied: while there's no RSVP deadline, or it hasn't passed. Not on
 * a day the reminder to reply goes to them, so nobody gets both.
 */
export function dayBeforeAsks(event: DayBeforeEvent, date: string): boolean {
  if (!event.rsvp_by) return true;
  if (event.rsvp_by < date) return false;
  return event.auto_rsvp_reminder === false || addDays(event.rsvp_by, -rsvpReminderDays(event)) !== date;
}

/** Who the day-before reminder is for: "Going and maybe". */
export function dayBeforeGroup(event: DayBeforeEvent, date: string): string {
  return dayBeforeAsks(event, date) ? "Going, maybe and no reply yet" : "Going and maybe";
}

/**
 * Whether a guest is in that group. One who hasn't replied is only when they
 * have the invitation, so nobody hears about an event the host hasn't invited
 * them to. Like the reminder to reply, it leaves out one invited in person or
 * by mail.
 */
export function getsDayBefore(
  guest: Pick<TimelineGuest, "rsvp_status" | "invited_at" | "first_opened_at" | "save_the_date_at" | "invite_method">,
  asks: boolean,
): boolean {
  if (guest.rsvp_status === "yes" || guest.rsvp_status === "maybe") return true;
  return asks && inAudience(guest, "pending") && !waitingForInvitation(guest) && !readInviteMethod(guest.invite_method);
}

/** The answer the day-before reminder shows, and how many people it's for. */
export interface DayBeforeReply {
  status: "yes" | "maybe" | "pending";
  people: number;
}

/**
 * What the reminder says about the RSVP: the reader's own, or for an email
 * that's only about a family member with no address, that person's.
 */
export function dayBeforeReply(
  readerId: string,
  covers: readonly { id: string; rsvp_status: string; party_size?: number | null }[],
): DayBeforeReply {
  const own = covers.find((g) => g.id === readerId);
  const has = (status: string) => (own ? own.rsvp_status === status : covers.some((g) => g.rsvp_status === status));
  const status = has("yes") ? "yes" : has("maybe") ? "maybe" : "pending";
  const people = covers.filter((g) => g.rsvp_status === status).reduce((sum, g) => sum + Math.max(g.party_size ?? 1, 1), 0);
  return { status, people: Math.max(people, 1) };
}

/** The sign-up sheet, when the event has one that isn't a meal train's. */
export interface TimelineSignup {
  /** The ids of the guests who signed up for something. */
  signedUp: ReadonlySet<string>;
  /** Something is still open to sign up for. */
  open: boolean;
}

/** Every invitation the host sent, on one row however many times they sent some. */
export interface InvitationsItem {
  type: "invitations";
  id: "invitations";
  at: string;
  /** Oldest first. Empty when every invitation went another way. */
  sends: EventSendSummary[];
  /** Guests the emails reached. */
  reached: number;
  /** Guests invited by text, in person or by mail, or by an email from before sends were kept. */
  otherWays: number;
  /** Their ids. Empty when they can't be told from the guests an old send reached. */
  otherGuests: string[];
  /** Of everyone invited. */
  opened: number;
  replied: number;
  bounced: number;
  /** Guests on the list with no invitation, sent or scheduled. */
  notInvited: string[];
}

export type TimelineItem =
  | InvitationsItem
  /** `message` is what the invitation shows for a message that was sent, or null once the host took it off. */
  | { type: "send"; id: string; at: string | null; send: EventSendSummary; message: EventMessage | null }
  /** A change notice, the day-before reminder, or a message that isn't a send. */
  | { type: "message"; id: string; at: string; message: EventMessage }
  /** A reminder Regibee will send by itself. `on` is false when the host turned it off. `count` is how many guests it reaches as of now, and `leftOut` how many emails the host turned off. */
  /** `days` is how many days before the event, or the reply-by date, it goes. */
  | { type: "automatic"; id: AutomaticId; date: string; days: number; on: boolean; count: number; leftOut: number }
  /** `date` is null for "now". */
  | { type: "suggestion"; id: Suggestion; date: string | null; count: number }
  | { type: "event"; id: "event"; date: string };

export interface MessageTimeline {
  /** What went out, oldest first. The event too, once it's over. */
  past: TimelineItem[];
  /** What's still to go: drafts first, since they have no day yet, then by day. */
  upcoming: TimelineItem[];
  today: string;
}

const ms = (at: string | null | undefined) => (at ? Date.parse(at) || 0 : 0);

// The daily job sends the reminders at 15:00 UTC. A suggestion goes after
// them and the event last, when they're on the same day.
function order(item: TimelineItem): number {
  if (item.type === "automatic") return Date.parse(`${item.date}T15:00:00Z`);
  if (item.type === "suggestion") return item.date ? Date.parse(`${item.date}T16:00:00Z`) : 0;
  if (item.type === "event") return Date.parse(`${item.date}T23:59:00Z`);
  return ms(item.at);
}

const isWaiting = (send: EventSendSummary) => send.status === "scheduled" || send.status === "sending";
const pendingWithInvitation = (g: TimelineGuest) =>
  g.rsvp_status === "pending" && Boolean(g.invited_at) && !readInviteMethod(g.invite_method) && (Boolean(g.email) || Boolean(g.email_hidden));

function invitationsItem(sends: readonly EventSendSummary[], guests: readonly TimelineGuest[]): InvitationsItem | null {
  const sent = sends
    .filter((s) => s.kind === "invitation" && s.status === "sent")
    .sort((a, b) => ms(a.sentAt) - ms(b.sentAt));
  // Guests taken off the list since still count as reached.
  const results = new Map<string, string>();
  for (const send of sent) for (const [id, result] of Object.entries(send.results ?? {})) results.set(id, result);
  const others = guests.filter((g) => (g.invited_at || readInviteMethod(g.invite_method)) && !results.has(g.id));
  const starts = [...sent.map((s) => s.sentAt ?? s.createdAt), ...others.map((g) => g.invited_at)].filter((at): at is string => Boolean(at));
  if (starts.length === 0) return null;
  const waiting = new Set(sends.filter((s) => s.kind === "invitation" && isWaiting(s)).flatMap((s) => s.guestIds));
  const invited = guests.filter((g) => results.has(g.id) || others.includes(g));
  return {
    type: "invitations",
    id: "invitations",
    at: starts.reduce((a, b) => (ms(b) < ms(a) ? b : a)),
    sends: sent,
    // Sends from before each guest's result was kept only have a count.
    reached: results.size || sent.reduce((n, s) => n + s.sentCount, 0),
    // Without results, an emailed guest can't be told from one invited another way.
    otherWays: sent.length > 0 && results.size === 0 ? 0 : others.length,
    otherGuests: sent.length > 0 && results.size === 0 ? [] : others.map((g) => g.id),
    opened: invited.filter((g) => results.get(g.id) === "opened" || g.first_opened_at).length,
    replied: invited.filter((g) => g.rsvp_status !== "pending").length,
    bounced: [...results.values()].filter((r) => r === "bounced").length,
    notInvited: guests.filter((g) => needsInvitation(g) && !waiting.has(g.id)).map((g) => g.id),
  };
}

/** A guest the host added who hasn't been invited any way, and hasn't answered. */
function needsInvitation(guest: TimelineGuest): boolean {
  return guest.rsvp_status === "pending" && !guest.invited_at && !readInviteMethod(guest.invite_method);
}

// ── Who gets a reminder Regibee sends by itself ──────────────

export type AutomaticId = "reply_reminder" | "day_before";

/** A guest an automatic reminder can email. */
export interface AutomaticGuest {
  id: string;
  /** Everyone the email is for: "Maria", or "Maria & Sofia" for a parent and a child with no address. */
  name: string;
  /** The ids of everyone it's for. */
  covers: string[];
  /** The host left them out. */
  off: boolean;
  /** What the day-before reminder says about their RSVP. */
  reply: DayBeforeReply;
}

/** The daily job skips a guest reminded this recently, by the host or by Regibee. */
export const RECENT_REMINDER_DAYS = 2;

/** The ids of the guests the host left out of a reminder. */
export function skippedIds(id: AutomaticId, event: Pick<TimelineEvent, "rsvp_reminder_skip" | "day_before_skip">): string[] {
  return (id === "day_before" ? event.day_before_skip : event.rsvp_reminder_skip) ?? [];
}

/**
 * Who a reminder would go to with the guest list as it is now: everyone it can
 * email, with the ones the host left out marked `off`, and the guests it can't
 * reach, with why. The daily job works it out the same way on the day
 * (src/lib/event-reminders-server.ts), so change both together.
 *
 * `date` is the day it goes: a guest reminded just before it is skipped.
 */
export function automaticGuests(
  id: AutomaticId,
  guests: readonly TimelineGuest[],
  skip: Iterable<string>,
  date: string,
  event: DayBeforeEvent,
): { emailed: AutomaticGuest[]; missed: { id: string; name: string; reason: string }[] } {
  const off = new Set(skip);
  // A guest whose address the viewer can't see still gets the email.
  const all = guests.map((g) => (g.email_hidden && !g.email ? { ...g, email: "hidden" } : g));
  const noEmail = (g: TimelineGuest) => (g.email && g.email_stopped ? "Emails bounced" : "No email address");
  const sendsAt = Date.parse(`${date}T15:00:00Z`);
  const missed: { id: string; name: string; reason: string }[] = [];
  const asks = id === "day_before" && dayBeforeAsks(event, date);
  const due = all.filter((g) => {
    if (id === "day_before") return getsDayBefore(g, asks);
    if (g.rsvp_status !== "pending" || !g.invited_at) return false;
    // Each guest here is reached at their own address, as the job does it.
    const method = readInviteMethod(g.invite_method);
    const reason = method
      ? method === "mail"
        ? "Invited by mail"
        : "Invited in person"
      : !g.email || g.email_stopped
        ? noEmail(g)
        : g.reminded_at && sendsAt - Date.parse(g.reminded_at) < RECENT_REMINDER_DAYS * 24 * 60 * 60 * 1000
          ? "Just reminded"
          : null;
    if (reason) missed.push({ id: g.id, name: g.name, reason });
    return !reason;
  });
  const emailed = familyEmails(due, all).map((e) => ({
    id: e.id,
    name: e.greeting,
    covers: e.covers.map((c) => c.id),
    off: off.has(e.id),
    reply: dayBeforeReply(e.id, e.covers),
  }));
  const reached = new Set(emailed.flatMap((e) => e.covers));
  return {
    emailed,
    missed: [...missed, ...due.filter((g) => !reached.has(g.id)).map((g) => ({ id: g.id, name: g.name, reason: noEmail(g) }))],
  };
}

/** What a reminder's row counts. */
function automaticCounts(id: AutomaticId, event: TimelineEvent, guests: readonly TimelineGuest[], date: string) {
  const { emailed } = automaticGuests(id, guests, skippedIds(id, event), date, event);
  return { count: automaticCount(emailed), leftOut: emailed.filter((g) => g.off).length };
}

/** How many guests it reaches. Two parents' emails can cover the same child, who counts once. */
export function automaticCount(emailed: readonly AutomaticGuest[]): number {
  return new Set(emailed.filter((g) => !g.off).flatMap((g) => g.covers)).size;
}

function automaticItems(event: TimelineEvent, guests: readonly TimelineGuest[], today: string, mailedExchange: boolean): TimelineItem[] {
  const items: TimelineItem[] = [];
  if (event.rsvp_by && event.rsvp_reminded_for !== event.rsvp_by) {
    const date = addDays(event.rsvp_by, -rsvpReminderDays(event));
    if (date >= today) {
      items.push({
        type: "automatic",
        id: "reply_reminder",
        date,
        days: rsvpReminderDays(event),
        on: event.auto_rsvp_reminder !== false,
        ...automaticCounts("reply_reminder", event, guests, date),
      });
    }
  }
  // One the host turned off stays in its place, to turn on again.
  const dayBefore = dayBeforeReminderDate({ ...event, remind_day_before: true }, { mailed: mailedExchange }, today);
  if (dayBefore) {
    items.push({
      type: "automatic",
      id: "day_before",
      date: dayBefore,
      days: daysBetween(dayBefore, event.event_date!),
      on: event.remind_day_before !== false,
      ...automaticCounts("day_before", event, guests, dayBefore),
    });
  }
  return items;
}

/** Whether the host already wrote, scheduled or sent something for this group or kind. */
function alreadyOn(sends: readonly EventSendSummary[], kind: SendKind, group?: SendTo["group"]): boolean {
  return sends.some((s) => s.kind === kind && !s.automatic && (kind === "message" ? s.to?.group === group : !isUnsentCopy(s)));
}

function suggestedItems(
  event: TimelineEvent,
  guests: readonly TimelineGuest[],
  sends: readonly EventSendSummary[],
  invitations: InvitationsItem | null,
  signup: TimelineSignup | null,
  today: string,
): TimelineItem[] {
  const items: TimelineItem[] = [];
  const dismissed = new Set(event.dismissed_suggestions ?? []);
  // A day that has come is "now".
  const from = (date: string) => (date > today ? date : null);

  // Every event needs this one, so it can't be turned down.
  if (!invitations && !sends.some((s) => s.kind === "invitation")) {
    items.push({
      type: "suggestion",
      id: "invitation",
      date: event.event_date ? from(addDays(event.event_date, -INVITE_DAYS_BEFORE)) : null,
      count: guests.filter(needsInvitation).length,
    });
  }

  // The day before, the event has its own reminder, and it's too late for these.
  const last = event.event_date && addDays(event.event_date, -2);
  if (last && last < today) return items;

  const waitingOn = guests.filter(pendingWithInvitation).length;
  if (
    invitations &&
    !event.rsvp_by &&
    waitingOn > 0 &&
    !dismissed.has("reply_reminder") &&
    !alreadyOn(sends, "reminder") &&
    !alreadyOn(sends, "message", "pending")
  ) {
    const date = addDays(dateIn(event.time_zone, new Date(invitations.at)), REPLY_REMINDER_DAYS_AFTER);
    items.push({ type: "suggestion", id: "reply_reminder", date: from(last && date > last ? last : date), count: waitingOn });
  }

  if (signup?.open && event.event_date && !dismissed.has("signup") && !alreadyOn(sends, "message", "no_signup")) {
    const count = guestsInGroup({ group: "no_signup", tagId: null }, guests, signup.signedUp).length;
    if (count > 0) items.push({ type: "suggestion", id: "signup", date: from(addDays(event.event_date, -SIGNUP_DAYS_BEFORE)), count });
  }
  return items;
}

/** Puts an event's emails to guests on one timeline. */
export function messageTimeline(opts: {
  event: TimelineEvent;
  guests: readonly TimelineGuest[];
  /** Every send, messages included. */
  sends: readonly EventSendSummary[];
  /** What event_messages holds: messages, change notices and day-before reminders. */
  messages: readonly EventMessage[];
  signup?: TimelineSignup | null;
  /** The event is a gift exchange by mail, with no get-together. */
  mailedExchange?: boolean;
  /** The composer can't open, as in the demo, so nothing is suggested. */
  noSuggestions?: boolean;
  now?: Date;
}): MessageTimeline {
  const { event, guests, sends, messages, signup = null, mailedExchange = false, noSuggestions = false, now = new Date() } = opts;
  const today = dateIn(event.time_zone, now);
  const invitations = invitationsItem(sends, guests);
  const ids = new Set(sends.map((s) => s.id));

  const past: TimelineItem[] = [
    ...(invitations ? [invitations] : []),
    ...sends
      .filter((s) => s.status === "sent" && s.kind !== "invitation")
      .map((send) => ({
        type: "send" as const,
        id: send.id,
        at: send.sentAt ?? send.createdAt,
        send,
        message: messages.find((m) => m.send_id === send.id) ?? null,
      })),
    // A message that came from a send is on its row.
    ...messages
      .filter((m) => !m.send_id || !ids.has(m.send_id))
      .map((message) => ({ type: "message" as const, id: message.id, at: message.created_at, message })),
  ];

  const over = Boolean(event.event_date && event.event_date < today);
  const drafts = sends.filter((s) => s.status === "draft").sort((a, b) => ms(b.updatedAt ?? b.createdAt) - ms(a.updatedAt ?? a.createdAt));
  const upcoming: TimelineItem[] = sends
    .filter(isWaiting)
    .map((send) => ({ type: "send" as const, id: send.id, at: send.sendAt, send, message: null }));
  if (!event.cancelled_at && !over) {
    upcoming.push(...automaticItems(event, guests, today, mailedExchange));
    if (!noSuggestions) upcoming.push(...suggestedItems(event, guests, sends, invitations, signup, today));
  }
  if (event.event_date) (over ? past : upcoming).push({ type: "event", id: "event", date: event.event_date });

  const byTime = (a: TimelineItem, b: TimelineItem) => order(a) - order(b);
  return {
    past: past.sort(byTime),
    upcoming: [
      ...drafts.map((send) => ({ type: "send" as const, id: send.id, at: null, send, message: null })),
      ...upcoming.sort(byTime),
    ],
    today,
  };
}

// ── Which way round it shows ─────────────────────────────────

/** "newest" has the event on top and the first email at the bottom. "oldest" is the other way round. */
export type TimelineOrder = "newest" | "oldest";

/** The order button's words: how it is now, and what a tap changes it to. */
export const TIMELINE_ORDERS: Record<TimelineOrder, { label: string; other: TimelineOrder }> = {
  newest: { label: "Newest first", other: "oldest" },
  oldest: { label: "Oldest first", other: "newest" },
};

/** With this many sent rows, the oldest fold, so what's next is still in view. */
const FOLD_FROM = 9;
const KEEP_SHOWN = 6;

/**
 * The rows as they show, top to bottom. Newest first, `upcoming` goes above
 * "Today" and `past` below it. Oldest first, they swap places. The oldest sent
 * rows fold either way, unless `all` is on, and `folded` is how many did.
 */
export function shownTimeline(
  timeline: Pick<MessageTimeline, "past" | "upcoming">,
  order: TimelineOrder,
  all: boolean,
): { past: TimelineItem[]; upcoming: TimelineItem[]; folded: number } {
  const folded = !all && timeline.past.length >= FOLD_FROM ? timeline.past.length - KEEP_SHOWN : 0;
  const past = timeline.past.slice(folded);
  if (order === "oldest") return { past, upcoming: timeline.upcoming, folded };
  // The sendings inside the invitations' card turn around with the rest.
  const turned = past.map((item) => (item.type === "invitations" ? { ...item, sends: [...item.sends].reverse() } : item));
  return { past: turned.reverse(), upcoming: [...timeline.upcoming].reverse(), folded };
}

// ── The day a reminder goes ──────────────────────────────────

const REMINDER_DAYS = [1, 2, 3, 5, 7, 10, 14, 21, 30];

/**
 * The days the host can pick for the reminder to reply, latest first: how many
 * days before the reply-by date, and the day that is. The one it has now is
 * always there. Any other must still be ahead.
 */
export function reminderDayChoices(now: { rsvpBy: string; today: string; days: number }): { days: number; date: string }[] {
  return daysBefore(now.rsvpBy, now.today, now.days);
}

/** The same for the reminder before the event. */
export function dayBeforeChoices(now: { eventDate: string; today: string; days: number }): { days: number; date: string }[] {
  return daysBefore(now.eventDate, now.today, now.days);
}

function daysBefore(from: string, today: string, now: number): { days: number; date: string }[] {
  return [...new Set([...REMINDER_DAYS, now])]
    .sort((a, b) => a - b)
    .map((days) => ({ days, date: addDays(from, -days) }))
    .filter(({ days, date }) => days === now || date > today);
}

// ── The words on each row ────────────────────────────────────

const guestsWord = (n: number, one: string, many: string) => (n === 1 ? `1 guest ${one}` : `${n} guests ${many}`);

/** "Invitation", "Reminder to reply", "Save the date", or a message's own subject. */
export function sendTitle(send: Pick<EventSendSummary, "kind">, subject: string): string {
  if (send.kind === "message") return subject;
  return send.kind === "reminder" ? "Reminder to reply" : sendKindLabel(send.kind);
}

/** Who a group send is for: "Everyone going", "Family, everyone going". `tagName` is the tag's, while it exists. */
export function sendToLabel(to: SendTo, tagName?: string | null): string {
  const label = sendGroupLabel(to.group);
  return to.tagId ? `${tagName ?? "A deleted tag"}, ${label.charAt(0).toLowerCase()}${label.slice(1)}` : label;
}

/** The invitations row, in one line: "30 guests invited, 12 have replied". */
export function invitedLine(item: Pick<InvitationsItem, "reached" | "otherWays" | "replied">): string {
  const invited = item.reached + item.otherWays;
  const replied = item.replied === 0 ? "nobody has replied yet" : `${item.replied} ${item.replied === 1 ? "has" : "have"} replied`;
  return `${invited === 1 ? "1 guest" : `${invited} guests`} invited, ${replied}`;
}

/** One sending of invitations: who got it, and how it went in one line, "9 of 10 replied · 8 may have opened". */
export function invitationSending<G extends TableGuest & TimelineGuest>(
  send: EventSendSummary,
  guests: readonly G[],
): { names: string[]; outcome: string } {
  const byId = new Map(guests.map((g) => [g.id, g]));
  const got = sendRecipients(send, guests).filter((r) => r.result !== "Skipped");
  const replied = got.filter((r) => byId.get(r.id)?.rsvp_status !== "pending").length;
  // Opening the invitation's own link counts too.
  const opened = got.filter((r) => r.result?.startsWith("May have opened") || byId.get(r.id)?.first_opened_at).length;
  const bounced = got.filter((r) => r.bad).length;
  return {
    names: got.map((r) => r.name),
    outcome:
      got.length === 0
        ? ""
        : [`${replied} of ${got.length} replied`, opened > 0 && `${opened} may have opened`, bounced > 0 && `${bounced} bounced`]
            .filter(Boolean)
            .join(" · "),
  };
}

const daysWord = (days: number) => (days === 1 ? "The day" : `${days} days`);

/** A reminder Regibee sends by itself: what it is, who gets it and why then. */
export function automaticWords(
  item: Extract<TimelineItem, { type: "automatic" }>,
  event: DayBeforeEvent,
): { title: string; who: string; why: string | null } {
  const now = `${item.count} now${item.leftOut > 0 ? `, ${item.leftOut} left out` : ""}`;
  if (item.id === "day_before") {
    return { title: "Event reminder", who: `${dayBeforeGroup(event, item.date)}, ${now}`, why: `${daysWord(item.days)} before the event` };
  }
  return {
    title: "Reminder to reply",
    who: `Guests who haven't replied, ${now}`,
    why: `${daysWord(item.days)} before the RSVP deadline`,
  };
}

/** A suggestion: what it is, who it's for and why then. */
export function suggestionWords(item: Extract<TimelineItem, { type: "suggestion" }>): { title: string; who: string; why: string | null } {
  switch (item.id) {
    case "invitation":
      return {
        title: "Invitation",
        who: item.count > 0 ? `${guestsWord(item.count, "isn't", "aren't")} invited yet` : "You can write it before you add guests",
        why: item.date ? "About a month before the event" : null,
      };
    case "reply_reminder":
      return {
        title: "Reminder to reply",
        who: guestsWord(item.count, "hasn't replied", "haven't replied"),
        why: item.date ? "A week or two after the invitation" : null,
      };
    case "signup":
      return {
        title: "Sign-up reminder",
        who: `${guestsWord(item.count, "is", "are")} going and ${item.count === 1 ? "hasn't" : "haven't"} signed up`,
        why: item.date ? "A week before the event" : null,
      };
  }
}
