// Sends: an email a host sends to guests they picked, now or later. A send is
// an invitation, a save the date or a reminder, with its own wording. The
// host picks guests on the guest list, checks the email in the composer and
// sends. Nothing goes out when a guest is added. The Messages tab lists every
// send: drafts, scheduled and sent (event_sends, 20261205083753_event_sends.sql).
//
// This file has the rules both the website and the phone app follow: what
// the host can change in the email and its defaults, who a send reaches, and
// the words for what happened. It imports only other shared files, so the
// phone app can use it through @shared/*. Sending is in
// src/lib/event-sends-server.ts, and the actions in src/lib/actions/event-sends.ts.

import { DEFAULT_REMINDER_NOTE, REMINDER_GAP_MS } from "./event-updates.ts";

export type SendKind = "invitation" | "save_the_date" | "reminder";

export const SEND_KINDS: { id: SendKind; label: string }[] = [
  { id: "invitation", label: "Invitation" },
  { id: "save_the_date", label: "Save the date" },
  { id: "reminder", label: "Reminder" },
];

export function isSendKind(value: unknown): value is SendKind {
  return value === "invitation" || value === "save_the_date" || value === "reminder";
}

/** What leads the email: the invitation's design as a picture, the host's uploaded picture, or nothing. */
export type SendHero = "design" | "picture" | "none";

/** The words the email's button can say. A save the date always says "See the details". */
export const SEND_BUTTONS = ["RSVP", "Will you come?", "See the invitation", "Reply"] as const;

export const SAVE_THE_DATE_BUTTON = "See the details";

export const MAX_SEND_SUBJECT_LENGTH = 120;
export const MAX_SEND_MESSAGE_LENGTH = 2000;

export const SAVE_THE_DATE_MESSAGE = "Save the date! The invitation with all the details will follow.";

/**
 * What the host chose for one send's email. Each send keeps its own copy, so
 * changing the event later doesn't change an email already sent or scheduled.
 */
export interface SendContent {
  /** Empty for the default subject (defaultSendSubject). */
  subject: string;
  /** The host's words for this send. Starts as the event's message. */
  message: string;
  hero: SendHero;
  /** "Hi Maria," at the top (greetingName). */
  greeting: boolean;
  /** The date, time and place. */
  details: boolean;
  /** "Please reply by …", when the event has a reply-by date. */
  replyBy: boolean;
  /** The event's gift lists and gift note. */
  gifts: boolean;
  /** The sign-up sheet and gift exchange lines. */
  extras: boolean;
  /** One of SEND_BUTTONS. */
  button: string;
}

/** What the event has, which sets what the composer offers and its defaults. */
export interface SendContext {
  /** The event's message, the default for an invitation's. */
  message: string | null;
  /** The host uploaded a picture for the invitation. */
  hasPicture: boolean;
  /** The event has a reply-by date. */
  hasReplyBy: boolean;
  /** The event has a gift list or a gift note. */
  hasGifts: boolean;
  /** Guests usually bring gifts to this kind of event (usuallyHasGifts in src/lib/occasions.ts). */
  giftsByDefault: boolean;
  /** The event has a sign-up sheet or a gift exchange. */
  hasExtras: boolean;
}

/** The email a send starts with, before the host changes anything. */
export function defaultSendContent(kind: SendKind, context: SendContext): SendContent {
  const base: SendContent = {
    subject: "",
    message: context.message?.trim() ?? "",
    hero: context.hasPicture ? "picture" : "design",
    greeting: true,
    details: true,
    replyBy: context.hasReplyBy,
    gifts: context.hasGifts && context.giftsByDefault,
    extras: context.hasExtras,
    button: "RSVP",
  };
  if (kind === "save_the_date") {
    // A save the date goes out before the details are settled: just the
    // date, no RSVP, no gifts.
    return { ...base, message: SAVE_THE_DATE_MESSAGE, replyBy: false, gifts: false, extras: false, button: SAVE_THE_DATE_BUTTON };
  }
  if (kind === "reminder") return { ...base, message: DEFAULT_REMINDER_NOTE };
  return base;
}

/**
 * A send's content from what a form or the database holds, starting from the
 * defaults and keeping only values it knows. A line the event can't show,
 * such as the reply-by line with no reply-by date, stays off.
 */
export function cleanSendContent(value: unknown, kind: SendKind, context: SendContext): SendContent {
  const content = defaultSendContent(kind, context);
  if (!value || typeof value !== "object") return content;
  const input = value as Record<string, unknown>;
  if (typeof input.subject === "string") content.subject = input.subject.trim().slice(0, MAX_SEND_SUBJECT_LENGTH);
  if (typeof input.message === "string") content.message = input.message.trim().slice(0, MAX_SEND_MESSAGE_LENGTH);
  if (input.hero === "design" || input.hero === "picture" || input.hero === "none") content.hero = input.hero;
  if (content.hero === "picture" && !context.hasPicture) content.hero = "design";
  for (const key of ["greeting", "details", "replyBy", "gifts", "extras"] as const) {
    if (typeof input[key] === "boolean") content[key] = input[key] as boolean;
  }
  if (!context.hasReplyBy || kind === "save_the_date") content.replyBy = false;
  if (!context.hasGifts) content.gifts = false;
  if (!context.hasExtras) content.extras = false;
  if (kind === "save_the_date") content.button = SAVE_THE_DATE_BUTTON;
  else if (typeof input.button === "string" && (SEND_BUTTONS as readonly string[]).includes(input.button)) {
    content.button = input.button;
  }
  return content;
}

/** The subject when the host leaves it empty. */
export function defaultSendSubject(kind: SendKind, title: string): string {
  if (kind === "save_the_date") return `Save the date: ${title}`;
  if (kind === "reminder") return `Reminder: will you be at ${title}?`;
  return `You're invited: ${title}`;
}

export function sendSubject(kind: SendKind, content: Pick<SendContent, "subject">, title: string): string {
  return content.subject.trim() || defaultSendSubject(kind, title);
}

/**
 * Who "Hi …," names: a guest's first name, or a family's grown-ups' first
 * names. "The Garcias" stays whole.
 */
export function greetingName(name: string, members?: { name: string; kid?: boolean }[] | null): string {
  const first = (full: string) => full.trim().split(/\s+/)[0] ?? "";
  const people = (members ?? []).filter((m) => !m.kid && m.name.trim());
  if (people.length >= 2) {
    const names = people.map((m) => first(m.name));
    if (names.length > 3) return `${names.slice(0, 2).join(", ")} and family`;
    return names.length === 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  }
  const trimmed = name.trim();
  if (/^the\s/i.test(trimmed)) return trimmed;
  const parts = trimmed.split(/\s*(?:&|\band\b)\s*/i).filter(Boolean);
  if (parts.length >= 2) return `${first(parts[0])} and ${first(parts[1])}`;
  return first(trimmed) || trimmed;
}

/** What every event email says about the event. Built by eventEmailDetails in email.ts. */
export interface EventEmailDetails {
  title: string;
  hostedBy?: string | null;
  /** "Saturday, March 14, 2026" */
  date?: string | null;
  /** "2 – 5 PM PDT" */
  time?: string | null;
  locationName?: string | null;
  locationAddress?: string | null;
  mapUrl?: string | null;
  /** A link for joining online, such as a video call. */
  videoUrl?: string | null;
  imageUrl?: string | null;
  rsvpBy?: string | null;
  exchange?: {
    /** "everyone" for everyone gives everyone. Missing means names are drawn. */
    kind?: "draw" | "everyone";
  } | null;
  /** The event's sign-up sheet. A meal train has no get-together: guests pick a day to help. */
  signup?: { title: string; mealTrain: boolean } | null;
}

// ── Who a send reaches ───────────────────────────────────────

/** How the host invites a guest who doesn't get emails: in person, or by mail. */
export type InviteMethod = "in_person" | "mail";

export const INVITE_METHODS: { id: InviteMethod; label: string }[] = [
  { id: "in_person", label: "In person" },
  { id: "mail", label: "By mail" },
];

export function readInviteMethod(value: unknown): InviteMethod | null {
  return value === "in_person" || value === "mail" ? value : null;
}

/** The fields of a guest the rules read. The host's copy of a guest, where a private email shows as null. */
export interface SendGuest {
  id: string;
  /** Their family (src/lib/households.ts): a guest with no address is reached through it. */
  household_id?: string | null;
  email: string | null;
  /** The guest has an email from their account that this host isn't shown. Sends still reach it. */
  email_hidden?: boolean;
  rsvp_status: string;
  invite_method?: string | null;
  /** Regibee stopped emailing the address after it bounced (src/lib/email-bounces.ts). */
  email_stopped?: boolean;
  reminded_at?: string | null;
}

export type SendSkip = "no_email" | "stopped" | "in_person" | "replied" | "reminded";

export interface SendAudience<G> {
  /** The guests the send emails. */
  send: G[];
  /** How many of the picked guests it skips, and why. */
  skipped: Record<SendSkip, number>;
}

/**
 * Which of the guests the host picked a send is for. It skips requests to
 * join, guests invited in person or by mail, guests Regibee can't email, and
 * for a reminder, guests who replied or got a reminder in the last day. A
 * guest with no address of their own, like a kid, isn't skipped when someone
 * in their family has one: the send reaches them through that person
 * (familyEmails in src/lib/event-updates.ts). `all` is every guest on the
 * event, for finding the family; without it, only the guests picked count.
 * An invitation can go again to a guest who already has one: the host picked
 * them.
 */
export function sendAudience<G extends SendGuest>(
  kind: SendKind,
  guests: G[],
  now: number = Date.now(),
  all: readonly G[] = guests,
): SendAudience<G> {
  const skipped: Record<SendSkip, number> = { no_email: 0, stopped: 0, in_person: 0, replied: 0, reminded: 0 };
  const send: G[] = [];
  const emailable = (g: G) => (Boolean(g.email) || Boolean(g.email_hidden)) && !g.email_stopped;
  const throughFamily = (g: G) =>
    Boolean(g.household_id) && all.some((o) => o.id !== g.id && o.household_id === g.household_id && emailable(o));
  for (const guest of guests) {
    if (guest.rsvp_status === "requested" || guest.rsvp_status === "declined") continue;
    if (readInviteMethod(guest.invite_method)) skipped.in_person++;
    else if (!guest.email && !guest.email_hidden && !throughFamily(guest)) skipped.no_email++;
    else if (guest.email_stopped && !throughFamily(guest)) skipped.stopped++;
    else if (kind === "reminder" && guest.rsvp_status !== "pending") skipped.replied++;
    else if (kind === "reminder" && guest.reminded_at && now - Date.parse(guest.reminded_at) < REMINDER_GAP_MS) {
      skipped.reminded++;
    } else send.push(guest);
  }
  return { send, skipped };
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many.replace("#", String(n)));

/** One short line for each reason the composer skips some guests. */
export function skippedLines(skipped: Record<SendSkip, number>): string[] {
  const lines: string[] = [];
  if (skipped.no_email) {
    lines.push(`${plural(skipped.no_email, "1 has", "# have")} no email address. Text them their link instead.`);
  }
  if (skipped.in_person) lines.push(`${plural(skipped.in_person, "1 is", "# are")} invited in person or by mail.`);
  if (skipped.stopped) {
    lines.push(`${plural(skipped.stopped, "1 address", "# addresses")} bounced twice, so Regibee stopped emailing ${skipped.stopped === 1 ? "it" : "them"}.`);
  }
  if (skipped.replied) lines.push(`${plural(skipped.replied, "1 has", "# have")} already replied.`);
  if (skipped.reminded) lines.push(`${plural(skipped.reminded, "1 got", "# got")} a reminder in the last day.`);
  return lines;
}

// ── Sends and their history ──────────────────────────────────

export type SendStatus = "draft" | "scheduled" | "sending" | "sent";

/** How long a send to go now waits, so the host can undo it. */
export const UNDO_SECONDS = 10;

/** The furthest ahead a send can be scheduled. */
export const MAX_SCHEDULE_DAYS = 90;

/** What the Messages tab shows about one send. */
export interface EventSendSummary {
  id: string;
  kind: SendKind;
  status: SendStatus;
  content: SendContent;
  guestIds: string[];
  /** When a scheduled send goes. */
  sendAt: string | null;
  sentAt: string | null;
  createdAt: string;
  /** Guests it reached. */
  sentCount: number;
  /** Emails it sent: one per address, a family's people with none reached through it. */
  emailCount: number;
  /** Why some or all of it didn't go. */
  error: string | null;
  /** Regibee sent it on its own, like the reminder before the reply-by date. */
  automatic: boolean;
  /** Of the guests it reached: delivered, opened (or viewed their link) and bounced. */
  delivered: number;
  opened: number;
  bounced: number;
  /**
   * By guest id, how it went for each guest it reached, furthest first:
   * bounced, opened, delivered or sent (sendResult in src/lib/guest-table.ts).
   * The guest list's Emails view reads it. Older servers leave it out.
   */
  results?: Record<string, "sent" | "delivered" | "opened" | "bounced">;
}

/** Why a time picked for a scheduled send won't do, or null. */
export function sendTimeProblem(sendAt: string, now: number = Date.now()): string | null {
  const at = Date.parse(sendAt);
  if (!Number.isFinite(at)) return "Pick a day and time.";
  if (at <= now) return "Pick a time later than now.";
  if (at - now > MAX_SCHEDULE_DAYS * 24 * 60 * 60 * 1000) return `Pick a time in the next ${MAX_SCHEDULE_DAYS} days.`;
  return null;
}

/** "Invitation", "Save the date" or "Reminder". */
export function sendKindLabel(kind: SendKind): string {
  return SEND_KINDS.find((k) => k.id === kind)?.label ?? "Email";
}

/** The guest's latest send, for their row on the guest list. */
export interface GuestSendState {
  label: string;
  /** When it happened, for the caller to format, or null. */
  at: string | null;
}

/**
 * What the guest list says about what a guest was sent: "Not sent yet",
 * "Save the date sent", "Invited", "Invited in person" or "Invited by mail".
 */
export function guestSendState(guest: {
  invited_at: string | null;
  save_the_date_at?: string | null;
  invite_method?: string | null;
}): GuestSendState {
  const method = readInviteMethod(guest.invite_method);
  if (method) return { label: method === "mail" ? "Invited by mail" : "Invited in person", at: null };
  if (guest.invited_at) return { label: "Invited", at: guest.invited_at };
  if (guest.save_the_date_at) return { label: "Save the date sent", at: guest.save_the_date_at };
  return { label: "Not sent yet", at: null };
}

/**
 * Whether a guest only has a save the date so far: their own link then says
 * the invitation is coming instead of asking for an RSVP.
 */
export function waitingForInvitation(guest: {
  invited_at: string | null;
  save_the_date_at?: string | null;
  rsvp_status: string;
}): boolean {
  return Boolean(guest.save_the_date_at) && !guest.invited_at && guest.rsvp_status === "pending";
}
