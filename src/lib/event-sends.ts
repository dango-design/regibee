// Sends: an email a host sends to guests, now or later. A send is an
// invitation, a save the date, a reminder to reply or a message about
// anything else, with its own wording. It goes to the guests the host picked,
// or to a group worked out when it goes (SendTo). Nothing goes out when a
// guest is added. The Messages tab shows every send on one timeline
// (src/lib/message-timeline.ts): drafts, scheduled and sent (event_sends,
// 20261205083753_event_sends.sql).
//
// This file has the rules both the website and the phone app follow: what
// the host can change in the email and its defaults, who a send reaches, and
// the words for what happened. It imports only other shared files, so the
// phone app can use it through @shared/*. Sending is in
// src/lib/event-sends-server.ts, and the actions in src/lib/actions/event-sends.ts.

import { canAddGuests, canManageGuests, type EventHostRole } from "./event-host-roles.ts";
import {
  MESSAGE_AUDIENCES,
  REMINDER_GAP_MS,
  OLD_REMINDER_NOTE,
  defaultReminderNote,
  inAudience,
  isMessageAudience,
  postsForEveryone,
  type MessageAudience,
} from "./event-updates.ts";
import { namesList } from "./households.ts";
import { invitationGiftPath } from "./invitation-page-types.ts";

export type SendKind = "invitation" | "save_the_date" | "reminder" | "message";

/**
 * The kinds about the invitation itself, in the order an event sends them.
 * The guest list counts each guest's. A message isn't one: an event can send
 * any number, about anything. App builds from before messages were sends
 * offer these three in their composer.
 */
export const SEND_KINDS: { id: SendKind; label: string }[] = [
  { id: "save_the_date", label: "Save the date" },
  { id: "invitation", label: "Invitation" },
  { id: "reminder", label: "Reminder" },
];

/**
 * What "New message" offers, most used first. A save the date is last, since
 * few events send one. "signup" is a message to the guests who haven't signed
 * up for anything yet, with words to start from (signupNudge).
 */
export type SendPurpose = SendKind | "signup";

export const SEND_PURPOSES: { id: SendPurpose; label: string; hint: string }[] = [
  { id: "invitation", label: "Invitation", hint: "The details and the RSVP" },
  { id: "reminder", label: "Reminder to reply", hint: "For guests who haven't replied" },
  { id: "signup", label: "Sign-up reminder", hint: "For guests who haven't picked something" },
  { id: "message", label: "Message", hint: "Parking, a thank you, anything else" },
  { id: "save_the_date", label: "Save the date", hint: "Before the details are ready" },
];

/** What the composer can send, most used first, for its "What to send". */
export const SEND_KIND_OPTIONS: { value: SendKind; label: string }[] = [
  { value: "invitation", label: "Invitation" },
  { value: "reminder", label: "Reminder to reply" },
  { value: "message", label: "Message" },
  { value: "save_the_date", label: "Save the date" },
];

/** The purposes this event offers. Only one with a sign-up sheet can remind people to sign up, and a meal train's RSVP is its sign-up. */
export function sendPurposes(event: Pick<EventEmailDetails, "signup">, role: EventHostRole = "owner"): typeof SEND_PURPOSES {
  return SEND_PURPOSES.filter(
    (p) =>
      mayWriteSend(role, { kind: p.id === "signup" ? "message" : p.id }) &&
      (p.id !== "signup" || (event.signup && !event.signup.mealTrain)),
  );
}

/**
 * Whether a host may write this send, by their role
 * (src/lib/event-host-roles.ts). A co-host who can only add guests emails the
 * guests they added, picked by name: a group would hold everyone's guests, and
 * all the hosts share a few messages a day.
 */
export function mayWriteSend(role: EventHostRole, send: { kind: SendKind; to?: SendTo | null }): boolean {
  return canManageGuests(role) || (canAddGuests(role) && send.kind !== "message" && !send.to);
}

export function isSendKind(value: unknown): value is SendKind {
  return value === "invitation" || value === "save_the_date" || value === "reminder" || value === "message";
}

// ── Groups of guests ─────────────────────────────────────────

/** A group a send can go to: an audience by answer, or the guests coming who haven't signed up for anything. */
export type SendGroup = MessageAudience | "no_signup";

/**
 * A send to a group instead of guests picked by name. Who's in it is worked
 * out when the send goes, so a message scheduled for next week follows the
 * replies that come in until then. A tag narrows it to the guests who have it.
 */
export interface SendTo {
  group: SendGroup;
  tagId: string | null;
}

/** "Everyone going", or "Going, not signed up yet". */
export function sendGroupLabel(group: SendGroup): string {
  return group === "no_signup" ? "Going, not signed up yet" : MESSAGE_AUDIENCES[group].label;
}

/** The group from what a page or the database holds, or null for guests picked by name. */
export function readSendTo(value: unknown): SendTo | null {
  if (!value || typeof value !== "object") return null;
  const { group, tagId } = value as Record<string, unknown>;
  if (group !== "no_signup" && !isMessageAudience(group)) return null;
  return { group, tagId: typeof tagId === "string" && tagId ? tagId : null };
}

/** The fields of a guest that decide whether they're in a group. */
export interface GroupGuest {
  id: string;
  rsvp_status: string;
  household_id?: string | null;
  invited_at?: string | null;
  first_opened_at?: string | null;
  tag_ids?: string[] | null;
}

/**
 * The guests in a group now. `signedUp` has the ids of the guests who signed
 * up for something. One person signs up for their whole family, so nobody in
 * that family is asked again.
 */
export function guestsInGroup<G extends GroupGuest>(to: SendTo, guests: readonly G[], signedUp: ReadonlySet<string>): G[] {
  const families = new Set(guests.filter((g) => signedUp.has(g.id) && g.household_id).map((g) => g.household_id));
  return guests.filter((g) => {
    if (to.tagId && !g.tag_ids?.includes(to.tagId)) return false;
    if (to.group !== "no_signup") return inAudience(g, to.group);
    return (g.rsvp_status === "yes" || g.rsvp_status === "maybe") && !signedUp.has(g.id) && !(g.household_id && families.has(g.household_id));
  });
}

/**
 * Where a message shows besides the email: on the invitation for anyone with
 * its link, only on the own links of the guests it went to, or nowhere. A
 * nudge to sign up is only emailed, since it's stale once they have, and so is
 * a message to a tag, which guests never see.
 */
export function messagePosting(to: SendTo | null): "everyone" | "guests" | "nowhere" {
  if (!to) return "guests";
  if (to.tagId || to.group === "no_signup") return "nowhere";
  return postsForEveryone(to.group) ? "everyone" : "guests";
}

/** The composer's line for where else a message shows, by messagePosting. "nowhere" has none. */
export const POSTING_WORDS = {
  everyone: "It also shows on the invitation, for anyone with its link.",
  guests: "It also shows on these guests' own invitations.",
};

/** The groups a kind can go to. A reminder only makes sense for guests who haven't replied. `now` is the one picked. */
export function sendGroupOptions(kind: SendKind, hasSignup: boolean, now: SendGroup | undefined): SendGroup[] {
  if (kind === "reminder") return ["pending"];
  const groups: SendGroup[] = Object.keys(MESSAGE_AUDIENCES) as MessageAudience[];
  return hasSignup || now === "no_signup" ? [...groups, "no_signup"] : groups;
}

/** The group a message or a reminder starts with: people going, or while nobody is, everyone who still might. */
export function defaultGroup(kind: SendKind, guests: readonly { rsvp_status: string }[]): SendTo | null {
  if (kind === "reminder") return { group: "pending", tagId: null };
  if (kind !== "message") return null;
  return { group: guests.some((g) => g.rsvp_status === "yes") ? "going" : "not_declined", tagId: null };
}

/** What leads the email: the invitation's design as a picture, the host's uploaded picture, or nothing. */
export type SendHero = "design" | "picture" | "none";

/** A save the date's button, unless the host words it. */
export const SAVE_THE_DATE_BUTTON = "See the details";

/** A message's button. Guests may have answered already, so it doesn't say RSVP. */
export const MESSAGE_BUTTON = "See the invitation";

export const MAX_SEND_SUBJECT_LENGTH = 120;
export const MAX_SEND_MESSAGE_LENGTH = 2000;
/** A message is all words, so it can be longer. */
export const MAX_OWN_MESSAGE_LENGTH = 5000;

export function maxSendMessage(kind: SendKind): number {
  return kind === "message" ? MAX_OWN_MESSAGE_LENGTH : MAX_SEND_MESSAGE_LENGTH;
}
export const MAX_SEND_FROM_LENGTH = 60;
export const MAX_SEND_BUTTON_LENGTH = 40;

/**
 * The email's other words, which the host can change. Each is "" for the
 * default (defaultSendWords). The date, time and place aren't here: they
 * come from the event.
 */
export interface SendWords {
  /** The small line above the title: "Linda invited you". */
  eyebrow: string;
  /** The title. The event's name by default. */
  heading: string;
  /** "Hi [name],". The guest's own name goes where [name] is (greetingLine). */
  greeting: string;
  /** "Hosted by Linda & Jo". Nothing by default when the From name already says it. */
  hosted: string;
  /** "Please reply by [date]." (replyByLine). */
  replyBy: string;
  /** The link to the gift lists, under the button: "See the registry". */
  gifts: string;
  /**
   * The line in its place when the host only mentions the lists (giftsVia):
   * "The registry is on the invitation". It has words of its own, since "See
   * our registry" would be wrong on a link that opens the invitation.
   */
  giftsMention: string;
  signup: string;
  exchange: string;
  /** The last line in the card, after everything else. Nothing by default. */
  closing: string;
  /** The small print under the card: whose link it is and who a reply reaches. */
  footer: string;
}

export type SendWord = keyof SendWords;

/**
 * A line the host can leave out of the email. Not the closing note, which is
 * empty until the host writes one, or the button, which is how guests reply.
 * "gifts" is the gift line either way, linked or mentioned.
 */
export type SendLine = Exclude<SendWord, "closing" | "giftsMention">;

/** The lines with no switch of their own in SendContent, kept in `leftOut`. */
const NO_SWITCH = ["eyebrow", "heading", "hosted", "signup", "exchange", "footer"] as const;

export const NO_SEND_WORDS: SendWords = {
  eyebrow: "",
  heading: "",
  greeting: "",
  hosted: "",
  replyBy: "",
  gifts: "",
  giftsMention: "",
  signup: "",
  exchange: "",
  closing: "",
  footer: "",
};

/** The most letters each can have. */
export const MAX_SEND_WORDS: Record<SendWord, number> = {
  eyebrow: 120,
  heading: 120,
  greeting: 80,
  hosted: 160,
  replyBy: 160,
  gifts: 60,
  giftsMention: 120,
  signup: 300,
  exchange: 300,
  closing: 500,
  footer: 300,
};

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
  /**
   * How the email points to the lists while `gifts` is on: a link to the list
   * itself, or a mention that opens the gifts on the invitation. Read and set
   * the two together with giftChoice and setGiftChoice. Older app builds only
   * know `gifts`, and their emails link to the list.
   */
  giftsVia: GiftsVia;
  /** The sign-up sheet and gift exchange lines. Either can also be left out alone (leftOut). */
  extras: boolean;
  /** The button's words, or empty for the default (defaultSendButton). */
  button: string;
  /** Who the email is from, before "via Regibee". Empty for the host's name (senderName in event-sends-server.ts). */
  from: string;
  /**
   * Who a guest's reply goes to: the account ids of hosts of the event. Null
   * for whoever sends it, and empty for nobody. Read it with replyHostIds.
   */
  replyTo: string[] | null;
  words: SendWords;
  /** Lines the host left out that have no switch above. Read every line with showsSendLine. */
  leftOut: SendLine[];
  /**
   * The lines the event had something for when this was written, so one it
   * gains later can be told from one the host left out (openSendContent).
   * Null for an email from before this was kept.
   */
  offered: EventLine[] | null;
}

/** "link" opens the gift list. "mention" says there is one and opens the invitation's gifts. */
export type GiftsVia = "link" | "mention";

/** What the host picks for the gift lists in the composer. */
export type GiftChoice = GiftsVia | "none";

export const GIFT_CHOICES: { value: GiftChoice; label: string }[] = [
  { value: "link", label: "Link" },
  { value: "mention", label: "Mention" },
  { value: "none", label: "Leave out" },
];

export function giftChoice(content: Pick<SendContent, "gifts" | "giftsVia">): GiftChoice {
  return content.gifts ? content.giftsVia : "none";
}

/** Leaving the lists out keeps how they were shown, so putting them back does too. */
export function setGiftChoice(content: SendContent, choice: GiftChoice): SendContent {
  return choice === "none" ? { ...content, gifts: false } : { ...content, gifts: true, giftsVia: choice };
}

/** A line that shows only when the event has something for it. */
const EVENT_LINES = ["replyBy", "gifts", "signup", "exchange"] as const;
export type EventLine = (typeof EVENT_LINES)[number];

/** The lines the event has something for now. */
function offeredLines(context: SendContext): EventLine[] {
  const has: Record<EventLine, boolean> = {
    replyBy: context.hasReplyBy,
    gifts: context.hasGifts,
    signup: context.hasSignup ?? context.hasExtras,
    exchange: context.hasExchange ?? context.hasExtras,
  };
  return EVENT_LINES.filter((line) => has[line]);
}

/** Whether the email has this line, when the event has something for it. */
export function showsSendLine(content: SendContent, line: SendLine): boolean {
  if (line === "greeting" || line === "replyBy" || line === "gifts") return content[line];
  if ((line === "signup" || line === "exchange") && !content.extras) return false;
  return !content.leftOut.includes(line);
}

/** The content with one line left out, or put back. The host's words for it stay either way. */
export function setSendLine(content: SendContent, line: SendLine, on: boolean): SendContent {
  if (line === "greeting" || line === "replyBy" || line === "gifts") return { ...content, [line]: on };
  const leftOut = new Set(content.leftOut);
  if (on) leftOut.delete(line);
  else leftOut.add(line);
  if (on && !content.extras && (line === "signup" || line === "exchange")) {
    // `extras` turns on both lines, and the host only asked for this one.
    leftOut.add(line === "signup" ? "exchange" : "signup");
    return { ...content, extras: true, leftOut: [...leftOut] };
  }
  return { ...content, leftOut: [...leftOut] };
}

/** What the event has, which sets what the composer offers and its defaults. */
export interface SendContext {
  /** The event's name, for a reminder's usual words. Older servers leave it out. */
  title?: string;
  /** The event's message, the default for an invitation's. */
  message: string | null;
  /** The host uploaded a picture for the invitation. */
  hasPicture: boolean;
  /** The event has a reply-by date. */
  hasReplyBy: boolean;
  /** The event has a gift list or a gift note. */
  hasGifts: boolean;
  /** The event has a gift list, not only a note. Older servers leave it out. */
  hasGiftLists?: boolean;
  /** Guests usually bring gifts to this kind of event (usuallyHasGifts in src/lib/occasions.ts). */
  giftsByDefault: boolean;
  /** The event has a sign-up sheet or a gift exchange. */
  hasExtras: boolean;
  /** Which of the two it has. Older servers leave these out. */
  hasSignup?: boolean;
  hasExchange?: boolean;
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
    // Where guests don't usually bring gifts, a list is mentioned, so a guest
    // can tell there is one, and a note alone stays on the invitation.
    gifts: context.hasGifts && (context.giftsByDefault || Boolean(context.hasGiftLists)),
    giftsVia: context.giftsByDefault ? "link" : "mention",
    extras: context.hasExtras,
    button: "",
    from: "",
    replyTo: null,
    words: { ...NO_SEND_WORDS },
    leftOut: [],
    offered: offeredLines(context),
  };
  if (kind === "save_the_date") {
    // A save the date goes out before the details are settled: just the
    // date, no RSVP, no gifts.
    return { ...base, message: SAVE_THE_DATE_MESSAGE, replyBy: false, gifts: false, extras: false };
  }
  // Its first line names the event, so it has no title over it.
  if (kind === "reminder") return { ...base, message: defaultReminderNote(context.title), leftOut: ["heading"] };
  if (kind === "message") {
    // Just the host's words and a link. They can add any of the rest.
    return {
      ...base,
      message: "",
      hero: "none",
      details: false,
      replyBy: false,
      gifts: false,
      extras: false,
      leftOut: ["hosted"],
    };
  }
  return base;
}

/**
 * What a new message starts from: blank, with the From name and who gets
 * replies from the host's latest email (sendForViewer says which are theirs to
 * start from). A message is about something new each time, so it never starts
 * from the last one's words.
 */
export function newMessageContent(sends: readonly EventSendSummary[], context: SendContext): SendContent {
  const content = defaultSendContent("message", context);
  const when = (s: EventSendSummary) => Date.parse(s.sentAt ?? s.updatedAt ?? s.createdAt) || 0;
  const last = sends
    .filter((s) => !s.automatic && !s.not_a_start)
    .reduce<EventSendSummary | null>((best, s) => (!best || when(s) > when(best) ? s : best), null);
  return last ? { ...content, from: last.content.from, replyTo: last.content.replyTo } : content;
}

/** A message with the words for a nudge to sign up, which the host can change. */
export function signupNudge(content: SendContent, eventTitle: string): SendContent {
  return {
    ...setSendLine(content, "signup", true),
    subject: cutTo(`What can you bring to ${eventTitle}?`, MAX_SEND_SUBJECT_LENGTH),
    message: "We still need a few things. Pick one when you get a minute.",
    button: "Pick something",
    words: { ...content.words, signup: "Pick what you'll bring on the invitation." },
  };
}

// Characters that could break the From line or hide what it says: control
// characters, quotes, angle brackets and backslashes, and the marks that
// turn text around.
const NOT_IN_FROM = /[\u0000-\u001f\u007f-\u009f"<>\\\u2028\u2029\u202a-\u202e\u2066-\u2069]/g;

/** The first `max` letters, without cutting an emoji at the end in half. */
function cutTo(value: string, max: number): string {
  if (value.length <= max) return value;
  let cut = "";
  for (const character of value) {
    if (cut.length + character.length > max) break;
    cut += character;
  }
  return cut.trim();
}

/** A name that's safe in an email's From line. Accents, "&" and emoji stay. */
export function cleanFromName(name: string): string {
  return cutTo(name.replace(NOT_IN_FROM, " ").replace(/\s+/g, " ").trim(), MAX_SEND_FROM_LENGTH);
}

/** Who the email is from: the name the host typed for it, or their own. */
export function sendFromName(content: Pick<SendContent, "from">, hostName: string): string {
  return cleanFromName(content.from) || hostName;
}

/** The most hosts one email's replies go to. */
export const MAX_REPLY_HOSTS = 10;

/**
 * The hosts a reply reaches. An empty list means nobody. Someone who stopped
 * hosting since is left out, and when that leaves no one the host asked for,
 * it's the sender again.
 */
export function replyHostIds(content: Pick<SendContent, "replyTo">, senderId: string, hostIds: readonly string[]): string[] {
  if (!content.replyTo) return [senderId];
  if (content.replyTo.length === 0) return [];
  const still = content.replyTo.filter((id) => hostIds.includes(id));
  return still.length > 0 ? still : [senderId];
}

/** The content with a host added to the replies, or taken off. Only the sender is the same as no choice. */
export function setReplyHost(content: SendContent, hostId: string, on: boolean, senderId: string, hostIds: readonly string[]): SendContent {
  const now = new Set(replyHostIds(content, senderId, hostIds));
  if (on) now.add(hostId);
  else now.delete(hostId);
  const ids = hostIds.filter((id) => now.has(id));
  return { ...content, replyTo: ids.length === 1 && ids[0] === senderId ? null : ids };
}

/**
 * The names in "Reply to reach …", for the last line. Null for the usual
 * one, which names the host, and empty when nobody gets replies.
 */
export function replyNames(content: Pick<SendContent, "replyTo">, senderId: string, hosts: readonly { id: string; name: string }[]): string[] | null {
  if (!content.replyTo) return null;
  const ids = replyHostIds(content, senderId, hosts.map((h) => h.id));
  return hosts.filter((h) => ids.includes(h.id)).map((h) => h.name);
}

const text = (value: unknown, max: number): string => (typeof value === "string" ? cutTo(value.trim(), max) : "");

/**
 * Whether the button says what it did before the host could word it. Content
 * from then, and from older app builds, names the default. A save the date
 * has no RSVP yet, so its button never says that.
 */
function isDefaultButton(button: string, kind: SendKind): boolean {
  return (
    (button === "RSVP" && kind !== "message") ||
    (kind === "save_the_date" && button === SAVE_THE_DATE_BUTTON) ||
    (kind === "message" && button === MESSAGE_BUTTON)
  );
}

/**
 * A send's content from what a form or the database holds, starting from the
 * defaults and keeping only values it knows. A line the event can't show,
 * such as the reply-by line with no reply-by date, stays off. Content from
 * before `from`, `words` and `leftOut`, or from an older app build, has none
 * of them and gets the defaults.
 */
export function cleanSendContent(value: unknown, kind: SendKind, context: SendContext): SendContent {
  const content = defaultSendContent(kind, context);
  if (!value || typeof value !== "object") return content;
  const input = value as Record<string, unknown>;
  if (typeof input.subject === "string") content.subject = text(input.subject, MAX_SEND_SUBJECT_LENGTH);
  if (typeof input.message === "string") content.message = text(input.message, maxSendMessage(kind));
  if (input.hero === "design" || input.hero === "picture" || input.hero === "none") content.hero = input.hero;
  if (content.hero === "picture" && !context.hasPicture) content.hero = "design";
  for (const key of ["greeting", "details", "replyBy", "gifts", "extras"] as const) {
    if (typeof input[key] === "boolean") content[key] = input[key] as boolean;
  }
  if (input.giftsVia === "link" || input.giftsVia === "mention") content.giftsVia = input.giftsVia;
  // From before the choice, or an older app build: gifts on meant a link to the list.
  else if (input.gifts === true) content.giftsVia = "link";
  if (!context.hasReplyBy || kind === "save_the_date") content.replyBy = false;
  if (!context.hasGifts) content.gifts = false;
  if (!context.hasExtras) content.extras = false;
  content.button = text(input.button, MAX_SEND_BUTTON_LENGTH);
  if (isDefaultButton(content.button, kind)) content.button = "";
  if (typeof input.from === "string") content.from = cleanFromName(input.from);
  if (Array.isArray(input.replyTo)) {
    content.replyTo = [...new Set(input.replyTo.filter((id): id is string => typeof id === "string"))].slice(0, MAX_REPLY_HOSTS);
  }
  if (input.words && typeof input.words === "object") {
    const words = input.words as Record<string, unknown>;
    for (const key of Object.keys(NO_SEND_WORDS) as SendWord[]) content.words[key] = text(words[key], MAX_SEND_WORDS[key]);
  }
  const leftOut = input.leftOut;
  if (Array.isArray(leftOut)) content.leftOut = NO_SWITCH.filter((line) => leftOut.includes(line));
  // A reminder from before `leftOut` had a title, so it keeps it.
  else if (kind === "reminder") content.leftOut = [];
  // A line the event lost since isn't the host's choice, so it's forgotten here and comes back on with the event's.
  const { offered } = input;
  content.offered = Array.isArray(offered) ? offeredLines(context).filter((line) => offered.includes(line)) : null;
  return content;
}

/**
 * An earlier email as the next one starts from it: the same, plus the lines
 * the event has gained since, such as a sign-up sheet added after the
 * invitations went out. A line the host left out stays out. Only lines a new
 * email of this kind would show are added. An email from before `offered`
 * can't tell the two apart, so it stays as it was. Emails already sent or
 * scheduled never change; read those with cleanSendContent.
 */
export function openSendContent(value: unknown, kind: SendKind, context: SendContext): SendContent {
  let content = cleanSendContent(value, kind, context);
  const usual = defaultSendContent(kind, context);
  // The usual words from before they changed aren't the host's own, so the new
  // ones take their place, without the title they repeat. A title the host
  // worded stays, and so does everything else they changed.
  if (kind === "reminder" && content.message === OLD_REMINDER_NOTE) {
    content.message = usual.message;
    if (!content.words.heading) content = setSendLine(content, "heading", false);
  }
  const had = content.offered;
  if (had) {
    for (const line of offeredLines(context)) {
      if (!had.includes(line) && showsSendLine(usual, line)) content = setSendLine(content, line, true);
    }
  }
  return { ...content, offered: usual.offered };
}

/**
 * The content when the host picks another kind in the composer: the new
 * kind's own words. The look, the From name, who gets replies, the greeting,
 * the "Hosted by" line and the last line are kept.
 */
export function switchSendKind(current: SendContent, next: SendContent): SendContent {
  return {
    ...next,
    hero: current.hero,
    greeting: current.greeting,
    from: current.from,
    replyTo: current.replyTo,
    words: { ...next.words, greeting: current.words.greeting, hosted: current.words.hosted, footer: current.words.footer },
    leftOut: NO_SWITCH.filter((line) => (line === "hosted" || line === "footer" ? current : next).leftOut.includes(line)),
  };
}

/**
 * A reminder made from the latest invitation, for the reminders Regibee sends
 * without the composer. The look, the From name and the other lines carry
 * over. The subject, the title and the line above it say it's an invitation,
 * so those are the reminder's own. Without a `message`, it's the usual note,
 * which names the event, so the title is left out. The host's own `message`
 * may not name it, so the title stays, unless the invitation had none.
 */
export function reminderFromInvitation(invitation: unknown, message?: string): Record<string, unknown> {
  const content = invitation && typeof invitation === "object" ? (invitation as Record<string, unknown>) : {};
  const words = content.words && typeof content.words === "object" ? content.words : null;
  const leftOut = Array.isArray(content.leftOut) ? content.leftOut : [];
  return {
    ...content,
    subject: "",
    message,
    leftOut: message === undefined ? [...leftOut, "heading"] : leftOut,
    ...(words && { words: { ...words, eyebrow: "", heading: "" } }),
  };
}

/** What the composer opens an email with (sendStart). */
export interface SendStart {
  content: SendContent;
  /** The host's unsent copy it came from. Sending or saving takes its place. */
  draftId: string | null;
  /** Whether the host has written one of this kind, so it opens exactly as they left it. */
  own: boolean;
}

/**
 * What a new email starts from: exactly what the host last had for this kind,
 * since the next group of guests most likely gets the same one. Lines the
 * event has gained since are added (openSendContent).
 *
 * Closing the composer with changes, or undoing a send, keeps the email as a
 * draft with no guests: the host's unsent copy. That one opens first. Without
 * it, the latest one they sent, scheduled or saved as a draft does. Emails
 * Regibee sent by itself don't count, and neither do ones that aren't this
 * host's to start from (sendForViewer). The first reminder starts from the
 * latest invitation, like the one Regibee sends before the reply-by date.
 */
export function sendStart(kind: SendKind, sends: readonly EventSendSummary[], context: SendContext): SendStart {
  // A message is about something new each time (newMessageContent).
  if (kind === "message") return { content: newMessageContent(sends, context), draftId: null, own: false };
  const when = (s: EventSendSummary) =>
    Date.parse((s.status === "sent" ? s.sentAt : s.updatedAt) ?? s.createdAt) || 0;
  const newest = (list: EventSendSummary[]) =>
    list.reduce<EventSendSummary | null>((best, s) => (!best || when(s) > when(best) ? s : best), null);
  const lastOf = (k: SendKind) => {
    const ours = sends.filter((s) => s.kind === k && !s.automatic && !s.not_a_start);
    return newest(ours.filter(isUnsentCopy)) ?? newest(ours);
  };
  const last = lastOf(kind);
  if (last) {
    return { content: openSendContent(last.content, kind, context), draftId: isUnsentCopy(last) ? last.id : null, own: true };
  }
  const invitation = kind === "reminder" ? lastOf("invitation") : null;
  return {
    content: openSendContent(invitation && reminderFromInvitation(invitation.content), kind, context),
    draftId: null,
    own: false,
  };
}

/**
 * A draft with no guests: the email as the host left it, for whoever they
 * pick next. One for a group has someone to go to, and a message is always a
 * draft of its own.
 */
export function isUnsentCopy(send: Pick<EventSendSummary, "status" | "guestIds" | "to"> & { kind?: SendKind }): boolean {
  return send.status === "draft" && send.guestIds.length === 0 && !send.to && send.kind !== "message";
}

/**
 * The reminder Regibee sends when the host hasn't changed it: the latest
 * invitation's look, with the usual note.
 */
export function usualReminder(sends: readonly EventSendSummary[], context: SendContext): SendContent {
  const invitation = sends
    .filter((s) => s.kind === "invitation" && s.status === "sent" && !s.automatic && !s.not_a_start)
    .reduce<EventSendSummary | null>((best, s) => (!best || (s.sentAt ?? "") > (best.sentAt ?? "") ? s : best), null);
  return openSendContent(invitation && reminderFromInvitation(invitation.content), "reminder", context);
}

/** Whether two emails say and show the same. */
export function sameSendContent(a: SendContent, b: SendContent): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** The subject when the host leaves it empty. */
export function defaultSendSubject(kind: SendKind, title: string): string {
  if (kind === "save_the_date") return `Save the date: ${title}`;
  if (kind === "reminder") return `Reminder: will you be at ${title}?`;
  if (kind === "message") return `About ${title}`;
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

/** "Hi Maria,": the greeting with the guest's name where [name] is, or after it when the host left [name] out. */
export function greetingLine(greeting: string, name: string): string {
  const words = greeting.trim() || DEFAULT_GREETING;
  // A function, so a "$" in a name stays a "$".
  if (NAME_SLOT.test(words)) return words.replace(new RegExp(NAME_SLOT, "gi"), () => name);
  const end = words.match(/[,!.:]+$/)?.[0] ?? "";
  return `${words.slice(0, words.length - end.length).trimEnd()} ${name}${end || ","}`;
}

/** "Please reply by Saturday, March 7, 2026.": the line with the reply-by date where [date] is. */
export function replyByLine(line: string, date: string): string {
  return (line.trim() || DEFAULT_REPLY_BY).replace(/\[date\]/gi, () => date);
}

const NAME_SLOT = /\[name\]/i;
const DEFAULT_GREETING = "Hi [name],";
const DEFAULT_REPLY_BY = "Please reply by [date].";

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

/** The event's gift lists and the host's note about gifts, for the email. */
export interface SendGifts {
  titles: string[];
  note: string | null;
  /** What each list is called: "Wishlist", "Baby registry" (listKindLabel). Older servers leave it out. */
  kinds?: string[];
  /** Each list's own link name (/r/<slug>), for sendGiftsPath. Older servers leave it out. */
  slugs?: string[];
}

/** The id of the gift row on the invitation, which the email's gift link opens when there are several lists. */
export const INVITATION_GIFTS_ID = "gifts";

/**
 * Where the email's gift line goes. With one list, a link opens that list, by
 * the guest's own gift link, so a gift there is matched to their RSVP. With
 * several, or when the host only mentions the lists, it opens the gift row on
 * their invitation, where each list has its own link. Without a token, as in
 * a host's test, it's the same for anyone.
 */
export function sendGiftsPath(
  eventSlug: string,
  guestToken: string | null,
  gifts: SendGifts | null | undefined,
  via: GiftsVia,
): string {
  const slugs = gifts?.slugs ?? [];
  if (via === "link" && slugs.length === 1) return invitationGiftPath(eventSlug, guestToken, slugs[0]);
  return `/e/${eventSlug}${guestToken ? `?g=${encodeURIComponent(guestToken)}` : ""}#${INVITATION_GIFTS_ID}`;
}

/** What the email calls the event's lists: "registry", "wishlists", "gift lists". */
function giftListsNoun(gifts: SendGifts): string {
  const many = gifts.titles.length > 1;
  const kinds = gifts.kinds ?? [];
  if (kinds.length > 0 && kinds.every((kind) => /registry$/i.test(kind))) return many ? "registries" : "registry";
  if (kinds.length > 0 && kinds.every((kind) => /wishlist$/i.test(kind))) return many ? "wishlists" : "wishlist";
  return many ? "gift lists" : "gift list";
}

/**
 * Whether the design on top of the email says "Hosted by", as the invitation
 * does. Not when the host left the line out or has their own words for it.
 */
export function hostsOnCard(content: SendContent): boolean {
  return showsSendLine(content, "hosted") && !content.words.hosted;
}

/** The button's words when the host leaves them empty. */
export function defaultSendButton(kind: SendKind, event: Pick<EventEmailDetails, "signup">): string {
  if (kind === "save_the_date") return SAVE_THE_DATE_BUTTON;
  if (kind === "message") return MESSAGE_BUTTON;
  return event.signup?.mealTrain ? "Pick a day" : "RSVP";
}

/**
 * What each line says when the host leaves it empty. The email uses these,
 * and the composer shows them in the empty fields. A line is "" when the
 * event has nothing for it, such as a gift list.
 */
export function defaultSendWords(
  kind: SendKind,
  opts: {
    fromName: string;
    event: EventEmailDetails;
    gifts?: SendGifts | null;
    /** The host's own name, for the last line. The From name without it. */
    hostName?: string;
    /** Who a reply reaches (replyNames). */
    replyNames?: string[] | null;
  },
): SendWords {
  const { fromName, event, gifts, hostName = fromName } = opts;
  const sentIt = `${kind === "save_the_date" || kind === "message" ? "sent this" : "invited you"} on Regibee.`;
  const mealTrain = Boolean(event.signup?.mealTrain);
  return {
    eyebrow:
      kind === "reminder"
        ? `Reminder from ${fromName}`
        : kind === "save_the_date"
          ? `${fromName} asked you to save the date`
          : kind === "message"
            ? `A message from ${fromName}`
            : mealTrain
            ? `${fromName} is asking for help`
            : `${fromName} invited you`,
    heading: event.title,
    greeting: DEFAULT_GREETING,
    hosted: event.hostedBy && event.hostedBy !== fromName ? `Hosted by ${event.hostedBy}` : "",
    replyBy: event.rsvpBy ? DEFAULT_REPLY_BY : "",
    gifts: gifts && gifts.titles.length > 0 ? `See the ${giftListsNoun(gifts)}` : "",
    giftsMention:
      gifts && gifts.titles.length > 0
        ? `The ${giftListsNoun(gifts)} ${gifts.titles.length > 1 ? "are" : "is"} on the invitation`
        : "",
    signup: event.signup
      ? `${event.signup.title}: ${
          mealTrain
            ? "Pick a day to help when you reply. You'll get the drop-off address once you sign up."
            : "Pick what you'll bring when you RSVP."
        }`
      : "",
    exchange: event.exchange
      ? event.exchange.kind === "everyone"
        ? "Gifts: everyone gives everyone. Add your wishlist when you RSVP."
        : "Gift exchange: join when you RSVP."
      : "",
    closing: "",
    footer: `This link is just for you. ${
      !opts.replyNames
        ? `Reply to reach ${hostName}, who ${sentIt}`
        : opts.replyNames.length > 0
          ? `Reply to reach ${namesList(opts.replyNames)}. ${hostName} ${sentIt}`
          : `${hostName} ${sentIt} Replies to this email won't reach them.`
    }`,
  };
}

/** One of the email's words, as a field in the composer. */
export interface SendWordField {
  id: SendWord | "button";
  label: string;
  /** What the email says while the field is empty. */
  placeholder: string;
  maxLength: number;
  /** The one thing the field can't show by itself. */
  hint?: string;
  /** The line to leave out or put back (setSendLine). Missing for one that can't be left out. */
  line?: SendLine;
  /** Whether the email has it now. */
  shown: boolean;
}

/**
 * The fields under "Change other words" in the composer, in the email's
 * order: every line the event has something for. One the host left out is
 * there too, with `shown` false, so they can put it back.
 */
export function sendWordFields(
  kind: SendKind,
  content: SendContent,
  opts: {
    hostName: string;
    event: EventEmailDetails;
    gifts?: SendGifts | null;
    context: Pick<SendContext, "hasGifts">;
    replyNames?: string[] | null;
  },
): SendWordField[] {
  const defaults = defaultSendWords(kind, {
    fromName: sendFromName(content, opts.hostName),
    event: opts.event,
    gifts: opts.gifts,
    hostName: opts.hostName,
    replyNames: opts.replyNames,
  });
  const field = (id: SendLine, label: string, hint?: string): SendWordField => ({
    id,
    label,
    placeholder: defaults[id],
    maxLength: MAX_SEND_WORDS[id],
    ...(hint && { hint }),
    line: id,
    shown: showsSendLine(content, id),
  });
  const invites = kind !== "save_the_date";
  const giftField: SendWordField =
    content.giftsVia === "mention"
      ? {
          ...field("gifts", "Line about gifts", "It opens the gifts on the invitation."),
          id: "giftsMention",
          placeholder: defaults.giftsMention,
          maxLength: MAX_SEND_WORDS.giftsMention,
        }
      : field("gifts", "Link to gifts");
  // The design says who hosts too, so leaving the line out, or rewording it,
  // takes it off the picture (hostsOnCard). With neither, and a From name that
  // says it already, the email has no such line to leave out.
  const { hostedBy } = opts.event;
  const hosted = field("hosted", "Hosted by line");
  const hostedField: SendWordField =
    content.hero === "design" && hostedBy
      ? { ...hosted, placeholder: `Hosted by ${hostedBy}` }
      : defaults.hosted || content.words.hosted || !hosted.shown
        ? hosted
        : { ...hosted, line: undefined, hint: "The From name already says it." };
  return [
    field("eyebrow", "Line above the title"),
    field("heading", "Title"),
    field("greeting", "Greeting", "[name] is each guest's name."),
    ...(hostedBy || content.words.hosted ? [hostedField] : []),
    {
      id: "button" as const,
      label: "Button",
      placeholder: defaultSendButton(kind, opts.event),
      maxLength: MAX_SEND_BUTTON_LENGTH,
      shown: true,
    },
    ...(invites && defaults.replyBy ? [field("replyBy", "Reply-by line", "[date] is the RSVP deadline.")] : []),
    ...(invites && opts.context.hasGifts && defaults.gifts ? [giftField] : []),
    ...(invites && defaults.signup ? [field("signup", "Sign-up line")] : []),
    ...(invites && defaults.exchange ? [field("exchange", "Gift exchange line")] : []),
    { id: "closing" as const, label: "Closing note", placeholder: "", maxLength: MAX_SEND_WORDS.closing, shown: true },
    field("footer", "Last line"),
  ];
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
 * them. A message goes to guests invited in person or by mail too, since it
 * isn't another invitation.
 */
export function sendAudience<G extends SendGuest>(
  kind: SendKind,
  guests: G[],
  now: number = Date.now(),
  all: readonly G[] = guests,
): SendAudience<G> {
  const skipped: Record<SendSkip, number> = { no_email: 0, stopped: 0, in_person: 0, replied: 0, reminded: 0 };
  const send: G[] = [];
  for (const guest of guests) {
    if (guest.rsvp_status === "requested" || guest.rsvp_status === "declined") continue;
    const skip = sendSkip(kind, guest, now, all);
    if (skip) skipped[skip]++;
    else send.push(guest);
  }
  return { send, skipped };
}

/** Why a send skips one guest, or null when it emails them (sendAudience). */
export function sendSkip<G extends SendGuest>(kind: SendKind, guest: G, now: number, all: readonly G[]): SendSkip | null {
  const emailable = (g: G) => (Boolean(g.email) || Boolean(g.email_hidden)) && !g.email_stopped;
  const throughFamily = () =>
    Boolean(guest.household_id) &&
    all.some((o) => o.id !== guest.id && o.household_id === guest.household_id && emailable(o));
  if (kind !== "message" && readInviteMethod(guest.invite_method)) return "in_person";
  if (!emailable(guest) && !throughFamily()) return guest.email || guest.email_hidden ? "stopped" : "no_email";
  if (kind !== "reminder") return null;
  if (guest.rsvp_status !== "pending") return "replied";
  return guest.reminded_at && now - Date.parse(guest.reminded_at) < REMINDER_GAP_MS ? "reminded" : null;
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

/**
 * How long an email to go now waits, so the host can undo it: an invitation,
 * save the date or reminder, a message, or a change notice.
 */
export const UNDO_SECONDS = 15;

/**
 * The wait before December 2026. Pages and app builds from before then wait
 * this long before they ask the server to send, so the server sends that
 * early too (deliverEventSend).
 */
export const OLD_UNDO_SECONDS = 10;

/** The furthest ahead a send can be scheduled. */
export const MAX_SCHEDULE_DAYS = 90;

/** What the Messages tab shows about one send. */
export interface EventSendSummary {
  id: string;
  kind: SendKind;
  status: SendStatus;
  content: SendContent;
  guestIds: string[];
  /** The group it goes to, worked out when it goes. Null or missing for the guests in guestIds. Older servers leave it out. */
  to?: SendTo | null;
  /** When a scheduled send goes. */
  sendAt: string | null;
  sentAt: string | null;
  createdAt: string;
  /** When it was last saved. Older servers leave it out. */
  updatedAt?: string;
  /** Guests it reached. */
  sentCount: number;
  /** Emails it sent: one per address, a family's people with none reached through it. */
  emailCount: number;
  /** Why some or all of it didn't go. */
  error: string | null;
  /** Regibee sent it on its own, like the reminder before the reply-by date. */
  automatic: boolean;
  /** The name it goes out in: "Hosted by", or the host who sent it, whoever is looking. Older servers leave it out. */
  senderName?: string;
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
  /** The viewer can open this draft, or stop this scheduled send. Missing from older servers: then whoever can send can. */
  can_change?: boolean;
  /** The viewer's next email doesn't start from this one (sendStart). */
  not_a_start?: boolean;
}

/**
 * What a viewer can do with a send, by their role (src/lib/event-host-roles.ts).
 * A co-host who can only add guests changes only their own drafts and
 * scheduled sends, and starts from what went to everyone or what they sent
 * themself, never another host's draft. One they wrote while they could do
 * more, like a message, isn't theirs to change anymore either (mayWriteSend).
 * And what they send goes to the guests they added, so nobody else's next
 * email starts from it.
 */
export function sendForViewer(
  viewer: { id: string; role: EventHostRole },
  send: { createdBy: string | null; ownGuestsOnly: boolean; status: SendStatus; kind: SendKind; to?: SendTo | null },
): Pick<EventSendSummary, "can_change" | "not_a_start"> {
  const own = send.createdBy === viewer.id;
  const manages = canManageGuests(viewer.role);
  return {
    can_change: manages || (own && mayWriteSend(viewer.role, send)),
    not_a_start: !own && (send.ownGuestsOnly || (!manages && send.status !== "sent")),
  };
}

/** Why a time picked for a scheduled send won't do, or null. */
export function sendTimeProblem(sendAt: string, now: number = Date.now()): string | null {
  const at = Date.parse(sendAt);
  if (!Number.isFinite(at)) return "Pick a day and time.";
  if (at <= now) return "Pick a time later than now.";
  if (at - now > MAX_SCHEDULE_DAYS * 24 * 60 * 60 * 1000) return `Pick a time in the next ${MAX_SCHEDULE_DAYS} days.`;
  return null;
}

/** "Invitation", "Save the date", "Reminder" or "Message". */
export function sendKindLabel(kind: SendKind): string {
  if (kind === "message") return "Message";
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
