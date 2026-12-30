// Emails a host sends guests after the invitation (#100): a message the host
// writes, the email about a new date, time or place, and the reminder the day
// before. Each is logged on event_messages. A host can edit
// or delete the ones the invitation shows (removed_at). The senders are
// in src/lib/email.ts, the actions in src/lib/actions/event-messages.ts and
// updateEvent, and the daily job in src/lib/event-reminders-server.ts.
//
// It imports only src/lib/households.ts, which has no imports, so the
// browser, the server, the phone app and tests can all use it.

import { reachFamilies, reachGreeting } from "./households.ts";

export type MessageAudience =
  | "going"
  | "going_maybe"
  | "maybe"
  | "pending"
  | "waitlist"
  | "declined"
  | "not_declined";

/**
 * Who a host can message, in the order the dialog lists them. `invitedOnly`
 * leaves out guests who were never sent the invitation and never opened their
 * link: "No reply yet" is for nudging people who have it.
 */
export const MESSAGE_AUDIENCES: Record<MessageAudience, { label: string; statuses: string[]; invitedOnly?: boolean }> = {
  going: { label: "Everyone going", statuses: ["yes"] },
  going_maybe: { label: "Going and maybe", statuses: ["yes", "maybe"] },
  maybe: { label: "Maybe", statuses: ["maybe"] },
  pending: { label: "No reply yet", statuses: ["pending"], invitedOnly: true },
  waitlist: { label: "Waitlist", statuses: ["waitlist"] },
  declined: { label: "Can't go", statuses: ["no"] },
  not_declined: { label: "Everyone who hasn't said no", statuses: ["yes", "maybe", "pending", "waitlist"] },
};

/**
 * What event_messages.audience can hold: an audience above, the audience a
 * host picked for a change notice (ChangeAudience), "guest" for a message to
 * one guest, "picked" for one to several guests picked by name, or
 * "no_signup" for a nudge to the guests coming who haven't signed up for
 * anything.
 */
export type StoredAudience = MessageAudience | ChangeAudience | "guest" | "picked" | "no_signup";

export function isMessageAudience(value: unknown): value is MessageAudience {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(MESSAGE_AUDIENCES, value);
}

/**
 * The audiences whose messages show on the invitation for anyone with its
 * plain link. These reach most guests, as they did before the narrower ones
 * existed. A message to a narrower audience, or to one guest, shows only on
 * the own links of the guests it's for (updateShowsTo).
 */
// "everyone" is a change notice sent to every guest invited, including
// people who said no (CHANGE_AUDIENCES).
const PUBLIC_AUDIENCES: readonly string[] = ["going", "going_maybe", "not_declined", "everyone"];

/** Whether a message to this audience shows on the invitation's plain link. */
export function postsForEveryone(audience: string | null | undefined): boolean {
  return !audience || PUBLIC_AUDIENCES.includes(audience);
}

type AudienceGuest = {
  rsvp_status: string;
  invited_at?: string | null;
  first_opened_at?: string | null;
};

/** Whether a guest is in an audience now, email or not. */
export function inAudience(guest: AudienceGuest, audience: MessageAudience): boolean {
  const rule = MESSAGE_AUDIENCES[audience];
  if (!rule.statuses.includes(guest.rsvp_status)) return false;
  return !rule.invitedOnly || Boolean(guest.invited_at) || Boolean(guest.first_opened_at);
}

/**
 * Everyone in an audience now, with an email address or not. A guest with
 * none, like one invited only by text, can't get the email.
 */
export function messageAudience<T extends AudienceGuest>(guests: T[], audience: MessageAudience): T[] {
  return guests.filter((g) => inAudience(g, audience));
}

type EmailGuest = { email: string | null; email_stopped?: boolean | null };

/** A guest as reaching their family needs them (src/lib/households.ts). */
type FamilyGuest = { id: string; name: string; household_id?: string | null; unnamed?: boolean | null };

/**
 * One email to a guest's address, for them and any of their family with no
 * address of their own. `greeting` names everyone it's for, and `covers`
 * lists them, for marking them sent or reminded.
 */
export type FamilyEmail<T> = T & { email: string; greeting: string; covers: T[] };

/**
 * The emails that reach some guests: one for each who gets email, and for a
 * guest who doesn't, one through each person in their family who does
 * (reachFamilies). `all` is every guest on the event.
 */
export function familyEmails<T extends EmailGuest & FamilyGuest>(picked: T[], all: T[]): FamilyEmail<T>[] {
  return reachFamilies(picked, all, getsEmail).reached.map((reach) => ({
    ...reach.to,
    email: reach.to.email as string,
    greeting: reachGreeting(reach),
    covers: reach.covers,
  }));
}

/**
 * The guests the first `sent` of these emails reached, for event_messages.guest_ids.
 * Two parents' emails can both cover the same child, who counts once.
 */
export function emailedGuestIds(emails: { covers: { id: string }[] }[], sent: number): string[] {
  return [...new Set(emails.slice(0, sent).flatMap((email) => email.covers.map((guest) => guest.id)))];
}

/**
 * Whether a guest gets an email: they have an address, and Regibee hasn't
 * stopped emailing it after it bounced (`email_stopped`, from withStopped in
 * src/lib/email-bounces.ts). A guest with no `email_stopped` counts as emailed.
 */
function getsEmail(guest: EmailGuest): boolean {
  return Boolean(guest.email) && !guest.email_stopped;
}

/**
 * How many guests a send leaves out only because Regibee stopped emailing
 * their address. `recipients` is the send's own rule, such as
 * messageRecipients for one audience.
 */
export function skippedForBounces<G extends EmailGuest>(guests: G[], recipients: (guests: G[]) => unknown[]): number {
  const stopped = guests.filter((g) => g.email && g.email_stopped);
  if (stopped.length === 0) return 0;
  return recipients(stopped.map((g) => ({ ...g, email_stopped: false }))).length;
}

/**
 * For each audience: how many guests are in it, how many of them will get
 * the message, and how many have an address Regibee stopped emailing.
 */
export function audienceCounts<T extends AudienceGuest & EmailGuest & FamilyGuest>(
  guests: T[],
): Record<MessageAudience, { total: number; emailed: number; stopped: number }> {
  return Object.fromEntries(
    (Object.keys(MESSAGE_AUDIENCES) as MessageAudience[]).map((a) => {
      const members = messageAudience(guests, a);
      return [
        a,
        {
          total: members.length,
          emailed: familyEmails(members, guests).length,
          stopped: members.filter((g) => g.email && g.email_stopped).length,
        },
      ];
    }),
  ) as Record<MessageAudience, { total: number; emailed: number; stopped: number }>;
}

/**
 * "2 of them have no email address, so they won't get it." for the message
 * dialog, or "" when everyone in the audience will.
 */
export function noEmailNotice(total: number, emailed: number): string {
  const missing = total - emailed;
  if (missing <= 0) return "";
  if (emailed === 0) {
    return missing === 1
      ? "They have no email address, so they won't get it."
      : `None of the ${missing} have an email address, so they won't get it.`;
  }
  return missing === 1
    ? "1 of them has no email address, so they won't get it."
    : `${missing} of them have no email address, so they won't get it.`;
}

/**
 * Whether the invitation shows an update to this viewer. Updates to everyone
 * show on every link. One to a narrower audience shows only on the own link
 * of a guest who's in that audience now, so a "please reply" note disappears
 * once they've replied. One to a guest, or to guests picked by name, shows
 * only on their links.
 */
export function updateShowsTo(
  update: { audience?: string | null; guest_id?: string | null; guest_ids?: string[] | null },
  guest: (AudienceGuest & { id: string }) | null,
): boolean {
  if (postsForEveryone(update.audience)) return true;
  if (!guest) return false;
  if (update.audience === "guest") return update.guest_id === guest.id;
  if (update.audience === "picked") return Boolean(update.guest_ids?.includes(guest.id));
  return isMessageAudience(update.audience) && inAudience(guest, update.audience);
}

// ── Reminding guests who haven't replied ─────────────────────

/** The longest note a host can add to the reminder (sendEventReminders). */
export const MAX_REMINDER_NOTE_LENGTH = 1000;

/**
 * What a reminder says until the host changes it. It names the event, since a
 * reminder has no title of its own by default (defaultSendContent in
 * src/lib/event-sends.ts). Older servers don't give the app the title.
 */
export function defaultReminderNote(eventTitle?: string | null): string {
  const title = eventTitle?.trim();
  if (!title) return "This is a reminder to please RSVP.";
  return `This is a reminder to please RSVP for ${title}${/[.!?]$/.test(title) ? "" : "."}`;
}

/** The usual note before December 30, 2026. Older app builds still send it when the host changes nothing. */
export const OLD_REMINDER_NOTE = "Hope you can make it! Let me know if you can come.";

/** Whether a note is the usual one, now or in an older app build, and not the host's own words. */
export function isUsualReminderNote(note: string, eventTitle: string): boolean {
  return note === OLD_REMINDER_NOTE || note === defaultReminderNote(eventTitle);
}

/** A host's reminder note, trimmed and cut to length, or null for none. */
export function cleanReminderNote(note: unknown): string | null {
  if (typeof note !== "string") return null;
  return note.trim().slice(0, MAX_REMINDER_NOTE_LENGTH) || null;
}

/**
 * The guests the Remind button emails: invited, with an email address, not
 * replied, not invited in person or by mail, and not reminded in the last day. The same rule on the server, the
 * website and the phone app. `canEmail` says whether the host's copy of a
 * guest can be emailed, since a private email shows as null there.
 */
export function remindableGuests<
  T extends {
    email: string | null;
    invited_at: string | null;
    rsvp_status: string;
    reminded_at: string | null;
    /** 'in_person' or 'mail': the host invited them another way, so no reminder emails (src/lib/event-sends.ts). */
    invite_method?: string | null;
  },
>(guests: T[], now: number = Date.now(), canEmail: (guest: T) => boolean = (g) => Boolean(g.email)): T[] {
  return guests.filter(
    (g) =>
      canEmail(g) &&
      !g.invite_method &&
      Boolean(g.invited_at) &&
      g.rsvp_status === "pending" &&
      (!g.reminded_at || now - Date.parse(g.reminded_at) >= REMINDER_GAP_MS),
  );
}

/** A guest gets the Remind button's email at most this often. */
export const REMINDER_GAP_MS = 24 * 60 * 60 * 1000;

/**
 * Invited guests who haven't replied and can't get the reminder because
 * they have no email address, like guests invited only by text.
 */
export function unremindableGuests<T extends { email: string | null; invited_at: string | null; rsvp_status: string }>(
  guests: T[],
  canEmail: (guest: T) => boolean = (g) => Boolean(g.email),
): T[] {
  return guests.filter((g) => !canEmail(g) && Boolean(g.invited_at) && g.rsvp_status === "pending");
}

export const MAX_MESSAGE_SUBJECT_LENGTH = 150;
export const MAX_MESSAGE_BODY_LENGTH = 5000;
/** Most messages a host can write to one event's guests in a day. */
export const MAX_MESSAGES_PER_DAY = 5;
export const TOO_MANY_MESSAGES = `You can send ${MAX_MESSAGES_PER_DAY} messages a day. Try again tomorrow.`;

export interface EventMessage {
  id: string;
  event_id: string;
  sent_by: string | null;
  /** The name it went out in, from the host's loader: "Hosted by", or the host who sent it. Missing from older servers. */
  sender_name?: string;
  kind: "message" | "change" | "reminder";
  audience: StoredAudience;
  /** For a message to one guest: who. */
  guest_id?: string | null;
  /** For a message to one guest: their name, from the host's guest list. */
  guest_name?: string | null;
  subject: string;
  body: string | null;
  recipients: number;
  /**
   * The guests it was emailed to, by id, for the host's page to name. Null
   * for one sent before this was kept, and missing from older servers.
   */
  guest_ids?: string[] | null;
  /** When a host last changed its words. The email guests got has the old ones. */
  edited_at?: string | null;
  /**
   * The guest tag the message went to (src/lib/guest-tags.ts), as it was
   * named then, or null for a message to everyone in the audience. Only the
   * host's page reads it.
   */
  tag_name?: string | null;
  /**
   * The send it came from (src/lib/event-sends.ts), which the host's timeline
   * shows in its place. Null for one written before messages were sends, or
   * to one guest from their row.
   */
  send_id?: string | null;
  created_at: string;
}

/**
 * A message or a change as the invitation shows it, for anyone with the event
 * link (#129). Guests the host texted the link to, and guests whose email
 * bounced, see it there. Day-before reminders stay off the invitation.
 */
export type InvitationUpdate = Pick<EventMessage, "id" | "subject" | "body" | "created_at"> & {
  kind: "message" | "change";
  /** The guest saw it on an earlier visit, so the invitation folds it away (updatesForGuest). */
  earlier?: boolean;
};

/**
 * Whether the invitation shows this: a message, or a change with its line. A
 * change's body is the line the invitation shows, and changes logged before
 * #129 have none. A message to a guest tag is left out: anyone with the link
 * sees the invitation, and the message was meant for that tag. A host can
 * edit or delete only these.
 */
export function showsOnInvitation(
  message: Pick<EventMessage, "kind" | "body"> & { tag_name?: string | null; audience?: string | null },
): boolean {
  return (
    (message.kind === "message" || message.kind === "change") &&
    Boolean(message.body?.trim()) &&
    !message.tag_name &&
    // A nudge to sign up is stale once they have.
    message.audience !== "no_signup"
  );
}

/** The messages and changes the invitation shows, newest first as given. */
export function invitationUpdates(
  messages: (Pick<EventMessage, "id" | "kind" | "subject" | "body" | "created_at"> & { tag_name?: string | null; audience?: string | null })[],
): InvitationUpdate[] {
  return messages.filter(showsOnInvitation).map((m) => ({
    id: m.id,
    kind: m.kind as InvitationUpdate["kind"],
    subject: m.subject,
    body: m.body,
    created_at: m.created_at,
  }));
}

/**
 * The updates a viewer sees on the invitation.
 *
 * A line about a new date, time or place only matters to someone who answered
 * before it: they may have planned around the old details. Anyone else just
 * needs the details as they are now, which the invitation shows above, so the
 * line would only confuse them. So a change shows only on the link of a guest
 * who answered before it was made, and never on the plain event link. A guest
 * who answers again after a change has seen the new details, so its line goes.
 *
 * The host's own messages all stay, since "Parking is behind the building"
 * still helps a late guest.
 *
 * On a guest's own link, an update from before their last visit is marked
 * `earlier`: they've seen it, so the invitation folds it away.
 * `last_opened_at` is read before this visit is recorded.
 */
export function updatesForGuest<U extends Pick<InvitationUpdate, "kind" | "created_at">>(
  updates: U[],
  guest: {
    rsvp_status: string;
    responded_at: string | null;
    invited_at: string | null;
    created_at: string;
    last_opened_at?: string | null;
  } | null,
): (U & { earlier?: boolean })[] {
  if (!guest) return updates.filter((u) => u.kind !== "change");
  const answered = guest.rsvp_status !== "pending" && guest.rsvp_status !== "requested" && guest.rsvp_status !== "declined";
  // A host can set an answer by hand without a reply time: then the guest
  // counts from when they had the invitation.
  const answeredAt = Date.parse(guest.responded_at ?? guest.invited_at ?? guest.created_at);
  const lastVisit = guest.last_opened_at ? Date.parse(guest.last_opened_at) : NaN;
  return updates
    .filter((u) => {
      if (u.kind !== "change") return true;
      if (!answered) return false;
      return Number.isNaN(answeredAt) || Date.parse(u.created_at) > answeredAt;
    })
    .map((u) => (!Number.isNaN(lastVisit) && Date.parse(u.created_at) <= lastVisit ? { ...u, earlier: true } : u));
}

/**
 * Who sees an update on the invitation now. `everyone` is anyone with the
 * event's link. `guests` is how many guests see it on their own link, which
 * can be none: a line about a new date shows only to guests who answered
 * before the change, so it's gone once they've all answered again.
 */
export interface UpdateReach {
  everyone: boolean;
  guests: number;
}

/**
 * Where an update shows now, by the rules the invitation's loader follows
 * (updateShowsTo, updatesForGuest). Null for one the invitation never shows,
 * like the day-before reminder or a message to a tag. `guestsOnly` is an
 * event that asks people to join or hides its address, whose plain link shows
 * no updates.
 */
export function updateReach(
  update: Pick<EventMessage, "kind" | "body" | "created_at"> & {
    audience?: string | null;
    guest_id?: string | null;
    guest_ids?: string[] | null;
    tag_name?: string | null;
  },
  guests: {
    id: string;
    rsvp_status: string;
    responded_at: string | null;
    invited_at: string | null;
    created_at: string;
  }[],
  opts: { guestsOnly?: boolean } = {},
): UpdateReach | null {
  if (!showsOnInvitation(update)) return null;
  const shown = { kind: update.kind as "message" | "change", created_at: update.created_at };
  const reached = guests.filter(
    // A guest looking at their own link has the invitation, sent or not.
    (g) => updateShowsTo(update, { ...g, first_opened_at: g.created_at }) && updatesForGuest([shown], g).length > 0,
  ).length;
  return { everyone: !opts.guestsOnly && shown.kind === "message" && postsForEveryone(update.audience), guests: reached };
}

/** Nobody sees it on the invitation now. */
export function reachesNobody(reach: UpdateReach): boolean {
  return !reach.everyone && reach.guests === 0;
}

/** Where an update shows, for the host's list of messages. */
export function updateReachText(reach: UpdateReach): string {
  if (reach.everyone) return "On the invitation";
  if (reach.guests === 0) return "Not on the invitation now";
  return reach.guests === 1 ? "On 1 guest's invitation" : `On ${reach.guests} guests' invitations`;
}

/** A host wrote a message. Regibee wrote an update, when the date, time or place changed. */
export function updateNoun(kind: EventMessage["kind"]): "message" | "update" {
  return kind === "message" ? "message" : "update";
}

/** What deleting does, for the dialog that asks first. */
export function deleteUpdateText(update: Pick<EventMessage, "kind" | "recipients">, reach: UpdateReach): string {
  const noun = updateNoun(update.kind);
  const sent = update.recipients > 0 ? " Sent emails can't be deleted." : "";
  if (reachesNobody(reach)) {
    return `No guest sees this ${noun} on the invitation now, so this only removes it from your list.${sent}`;
  }
  const where = reach.everyone
    ? "the invitation"
    : reach.guests === 1
      ? "1 guest's invitation"
      : `${reach.guests} guests' invitations`;
  return `This ${noun} will be removed from ${where}.${sent}`;
}

/** What saving new words does, for the edit dialog. */
export function editUpdateText(update: Pick<EventMessage, "kind" | "recipients">, reach: UpdateReach): string {
  const where = reachesNobody(reach)
    ? `No guest sees this ${updateNoun(update.kind)} on the invitation now.`
    : "This changes the invitation.";
  return update.recipients > 0 ? `${where} Sent emails stay the same.` : where;
}

/**
 * A host's edit to an update, trimmed and cut to length, or the error to
 * show. A message keeps a subject and a body. A change is one line, so only
 * its body changes.
 */
export function cleanUpdateEdit(
  kind: "message" | "change",
  input: { subject?: string; body: string },
): { error: null; fields: { subject?: string; body: string } } | { error: string } {
  const body = (input.body ?? "").trim().slice(0, MAX_MESSAGE_BODY_LENGTH);
  if (kind === "change") {
    return body ? { error: null, fields: { body } } : { error: "Write what changed." };
  }
  const subject = (input.subject ?? "").trim().slice(0, MAX_MESSAGE_SUBJECT_LENGTH);
  if (!subject) return { error: "Add a subject." };
  if (!body) return { error: "Write your message." };
  return { error: null, fields: { subject, body } };
}

/**
 * Whether anyone might have the invitation already: a guest who said yes or
 * maybe, one who was emailed it, or one with no email address, whom the host
 * can only have sent the link. A new date, time or place is posted on the
 * invitation then, even when nobody gets an email about it.
 */
export function someoneHasInvitation<T extends { email: string | null; rsvp_status: string; invited_at: string | null }>(
  guests: T[],
): boolean {
  return guests.some(
    (g) =>
      g.rsvp_status === "yes" ||
      g.rsvp_status === "maybe" ||
      g.rsvp_status === "waitlist" ||
      (g.rsvp_status === "pending" && (Boolean(g.invited_at) || !g.email)),
  );
}

/**
 * The emails a message sends: one to each guest in the audience with an
 * address Regibee still sends to, and one through their family for each
 * who has none (familyEmails).
 */
export function messageRecipients<T extends AudienceGuest & EmailGuest & FamilyGuest>(
  guests: T[],
  audience: MessageAudience,
): FamilyEmail<T>[] {
  return familyEmails(messageAudience(guests, audience), guests);
}

// ── Telling guests about a new date, time or place ──────────

/**
 * Who a change notice can go to. After a host saves a new date, time or
 * place, the website and the app ask whether to tell guests, and whom. A
 * guest the host never sent the invitation to isn't in any of them: they
 * don't know about the event yet, so they have no old details to correct.
 */
export type ChangeAudience = "going_maybe" | "not_declined" | "everyone";

export const CHANGE_AUDIENCES: Record<ChangeAudience, { label: string }> = {
  going_maybe: { label: "Going and maybe" },
  not_declined: { label: "Going, maybe and no answer yet" },
  everyone: { label: "Everyone invited, including people who said no" },
};

export const CHANGE_AUDIENCE_ORDER: ChangeAudience[] = ["going_maybe", "not_declined", "everyone"];

/** The choice the prompt starts on: everyone who might still come. */
export const DEFAULT_CHANGE_AUDIENCE: ChangeAudience = "not_declined";

export function isChangeAudience(value: unknown): value is ChangeAudience {
  return typeof value === "string" && value in CHANGE_AUDIENCES;
}

/**
 * Whether a guest is in a change notice's audience. "Going" counts the
 * waitlist too: they asked to come, so a new time matters to them. "No
 * answer yet" means the host sent the invitation and the guest hasn't
 * answered.
 */
function inChangeAudience(guest: { rsvp_status: string; invited_at: string | null }, audience: ChangeAudience): boolean {
  const status = guest.rsvp_status;
  if (status === "yes" || status === "maybe" || status === "waitlist") return true;
  if (audience === "going_maybe") return false;
  if (status === "pending") return Boolean(guest.invited_at);
  return audience === "everyone" && status === "no";
}

/**
 * The emails that tell guests the date, time or place changed (familyEmails).
 * With no audience, as for an older app build that never asks, it's
 * everyone who said yes or maybe, is on the waitlist, or was invited and
 * hasn't answered.
 */
export function changeRecipients<T extends EmailGuest & FamilyGuest & { rsvp_status: string; invited_at: string | null }>(
  guests: T[],
  audience: ChangeAudience = DEFAULT_CHANGE_AUDIENCE,
): FamilyEmail<T>[] {
  return familyEmails(
    guests.filter((g) => inChangeAudience(g, audience)),
    guests,
  );
}

/** How many guests each change audience emails. */
export function changeAudienceCounts<T extends EmailGuest & FamilyGuest & { rsvp_status: string; invited_at: string | null }>(
  guests: T[],
): Record<ChangeAudience, number> {
  return {
    going_maybe: changeRecipients(guests, "going_maybe").length,
    not_declined: changeRecipients(guests, "not_declined").length,
    everyone: changeRecipients(guests, "everyone").length,
  };
}

/** How many guests each change audience leaves out because Regibee stopped emailing them. */
export function changeAudienceStopped<T extends EmailGuest & FamilyGuest & { rsvp_status: string; invited_at: string | null }>(
  guests: T[],
): Record<ChangeAudience, number> {
  return {
    going_maybe: skippedForBounces(guests, (list) => changeRecipients(list, "going_maybe")),
    not_declined: skippedForBounces(guests, (list) => changeRecipients(list, "not_declined")),
    everyone: skippedForBounces(guests, (list) => changeRecipients(list, "everyone")),
  };
}

/**
 * What updateEvent hands back when a host saved a new date, time or place
 * and someone already has the invitation. The page then asks whether to tell
 * guests. `before` is the date, time and place as they were, which the
 * email shows as "was …". The page passes it back to sendEventChange.
 */
export interface PendingChange {
  parts: ChangedPart[];
  before: WhenAndWhere;
  counts: Record<ChangeAudience, number>;
  /** How many more each audience would hold but for addresses Regibee stopped emailing. Older servers leave it out. */
  stopped?: Record<ChangeAudience, number>;
}

/** "Tell guests about the new time?" */
export function changePromptTitle(parts: ChangedPart[]): string {
  return `Tell guests about the ${changeSummary(parts).replace(/^New /, "new ")}?`;
}

/** The send button's words for an audience of `count`. */
export function changeSendLabel(count: number): string {
  if (count === 0) return "Post on the invitation";
  return `Send to ${count === 1 ? "1 guest" : `${count} guests`}`;
}

export type ChangedPart = "date" | "time" | "place";

export interface WhenAndWhere {
  event_date: string | null;
  start_time: string | null;
  end_time: string | null;
  time_zone: string | null;
  location_name: string | null;
  location_address: string | null;
}

/**
 * The old date, time and place a page passes back to sendEventChange, as
 * plain strings or null, or null when it isn't that shape. The host could
 * send anything here, but it only changes the "was …" line in their own
 * email to their own guests.
 */
export function readWhenAndWhere(raw: unknown): WhenAndWhere | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  const field = (name: keyof WhenAndWhere, max: number): string | null | undefined => {
    const v = value[name];
    if (v === null || v === undefined || v === "") return null;
    return typeof v === "string" ? v.slice(0, max) : undefined;
  };
  const read = {
    event_date: field("event_date", 10),
    start_time: field("start_time", 8),
    end_time: field("end_time", 8),
    time_zone: field("time_zone", 64),
    location_name: field("location_name", 120),
    location_address: field("location_address", 300),
  };
  if (Object.values(read).some((v) => v === undefined)) return null;
  return read as WhenAndWhere;
}

function sameTime(a: string | null, b: string | null): boolean {
  return (a?.slice(0, 5) ?? null) === (b?.slice(0, 5) ?? null);
}

function sameText(a: string | null, b: string | null): boolean {
  return (a?.trim() || null) === (b?.trim() || null);
}

/** Which of the date, time and place differ between two versions of an event. */
export function changedParts(before: WhenAndWhere, after: WhenAndWhere): ChangedPart[] {
  const parts: ChangedPart[] = [];
  if (before.event_date !== after.event_date) parts.push("date");
  if (
    !sameTime(before.start_time, after.start_time) ||
    !sameTime(before.end_time, after.end_time) ||
    ((before.start_time || after.start_time) && !sameText(before.time_zone, after.time_zone))
  ) {
    parts.push("time");
  }
  if (!sameText(before.location_name, after.location_name) || !sameText(before.location_address, after.location_address)) {
    parts.push("place");
  }
  return parts;
}

/** "New date", "New time and place", "New date, time and place". */
export function changeSummary(parts: ChangedPart[]): string {
  if (parts.length === 0) return "";
  const words = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return `New ${words}`;
}

/**
 * The line the invitation shows for a change: "New time. It's now Sunday,
 * March 14, 2027, 3:30 PM PDT." `when` is the new date and time as the
 * invitation writes them. A new place is never spelled out, since a meal
 * train hides its address until a guest signs up. The details above it show
 * the place to whoever may see it.
 */
export function changeNotice(parts: ChangedPart[], when: string | null): string {
  const summary = changeSummary(parts);
  if (!summary) return "";
  const timing = parts.includes("date") || parts.includes("time");
  return timing && when ? `${summary}. It's now ${when}.` : `${summary}.`;
}

// ── Dates in the event's own time zone ───────────────────────

/** Today's date (YYYY-MM-DD) in a time zone, or in UTC when it has none. */
export function dateIn(timeZone: string | null, now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/** The day after a YYYY-MM-DD date. */
export function nextDate(date: string): string {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

/** Whether the event is tomorrow, in its own time zone. */
export function isTomorrowFor(event: { event_date: string | null; time_zone: string | null }, now: Date = new Date()): boolean {
  return Boolean(event.event_date) && event.event_date === nextDate(dateIn(event.time_zone, now));
}

/** A YYYY-MM-DD date moved by `days`, which can be negative. */
export function addDays(date: string, days: number): string {
  const moved = new Date(`${date}T00:00:00Z`);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}

/** The earliest the host can have the reminder before the event go. */
export const MAX_DAY_BEFORE_DAYS = 30;

/** Whole days from one YYYY-MM-DD date to another. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / (24 * 60 * 60 * 1000));
}

/**
 * How many days before the event its reminder goes: the day before, or as many
 * as the host picked (events.day_before_days). When that day has passed, such
 * as after the event moved closer, it's the day before again, so guests still
 * get one. `today` is in the event's time zone.
 */
export function dayBeforeDays(event: { event_date: string | null; day_before_days?: number | null }, today: string): number {
  const days = event.day_before_days;
  if (!event.event_date || typeof days !== "number" || days < 1 || days > MAX_DAY_BEFORE_DAYS) return 1;
  return addDays(event.event_date, -Math.floor(days)) < today ? 1 : Math.floor(days);
}

/**
 * The day Regibee emails guests the reminder before the event (processEventReminders), as
 * YYYY-MM-DD. Null when it won't: no date, the host turned it off, the event
 * is cancelled, its gifts are mailed so there's no get-together, it went
 * already, or its day has passed.
 */
export function dayBeforeReminderDate(
  event: {
    event_date: string | null;
    time_zone: string | null;
    remind_day_before?: boolean | null;
    day_before_days?: number | null;
    cancelled_at?: string | null;
    reminded_for?: string | null;
  },
  exchange: { mailed: boolean } | null = null,
  today: string = dateIn(event.time_zone, new Date()),
): string | null {
  if (!event.event_date || event.remind_day_before === false || event.cancelled_at || exchange?.mailed) return null;
  if (event.reminded_for === event.event_date) return null;
  const day = addDays(event.event_date, -dayBeforeDays(event, today));
  return day >= today ? day : null;
}

/**
 * The subject of the reminder before the event, and the title in it
 * (sendDayBeforeReminders). `days` is how many days before it goes.
 */
export function dayBeforeSubject(title: string, days: number): string {
  return `Reminder: ${title} is ${days === 1 ? "tomorrow" : `in ${days} days`}`;
}

/** Days before the reply-by date that guests who haven't replied get a reminder, unless the host picks another day. */
export const RSVP_REMINDER_DAYS = 3;

/** The earliest the host can have it go. */
export const MAX_RSVP_REMINDER_DAYS = 60;

/** How many days before the reply-by date this event's reminder goes. */
export function rsvpReminderDays(event: { rsvp_reminder_days?: number | null }): number {
  const days = event.rsvp_reminder_days;
  return typeof days === "number" && days >= 1 && days <= MAX_RSVP_REMINDER_DAYS ? Math.floor(days) : RSVP_REMINDER_DAYS;
}

/** The longest note a host can add to the day-before reminder. */
export const MAX_DAY_BEFORE_NOTE_LENGTH = 1000;

/**
 * The day Regibee reminds guests who haven't replied (processRsvpReminders),
 * as YYYY-MM-DD. Null when it won't: no reply-by date, the host turned it
 * off, the event is cancelled, it went already, or its day has passed.
 */
export function autoReminderDate(
  event: {
    rsvp_by: string | null;
    time_zone: string | null;
    auto_rsvp_reminder?: boolean | null;
    rsvp_reminder_days?: number | null;
    cancelled_at?: string | null;
    rsvp_reminded_for?: string | null;
  },
  now: Date = new Date(),
): string | null {
  if (!event.rsvp_by || event.auto_rsvp_reminder === false || event.cancelled_at || event.rsvp_reminded_for === event.rsvp_by) return null;
  const day = addDays(event.rsvp_by, -rsvpReminderDays(event));
  return day >= dateIn(event.time_zone, now) ? day : null;
}

/** What guestsToNudge reads from the event. */
export interface NudgeEvent {
  event_date: string | null;
  rsvp_by: string | null;
  time_zone: string | null;
  auto_rsvp_reminder?: boolean | null;
  rsvp_reminder_days?: number | null;
  cancelled_at?: string | null;
  rsvp_reminded_for?: string | null;
}

/** With no reply-by date, how long after a guest's last email a nudge is due. */
export const NUDGE_AFTER_DAYS = 7;

/** With no reply-by date, how close the event is when a nudge is due sooner. */
export const NUDGE_BEFORE_EVENT_DAYS = 7;

/**
 * Which of the guests a reminder can reach (remindableGuests) "Needs you"
 * lists. Right after an invitation goes out nobody has replied, and the host
 * knows that, so it waits until a nudge is useful:
 *
 * - With a reply-by date: after the reminder Regibee sends by itself, or when
 *   that's off, from the day it would have gone.
 * - Without one: a week after the guest's last invitation or reminder, or
 *   once the event is within a week.
 *
 * Never within a day of that email, and never for an event that's cancelled
 * or over. The host can still remind everyone from the guest list's "…" menu.
 */
export function guestsToNudge<T extends { invited_at: string | null; reminded_at: string | null }>(
  remindable: T[],
  event: NudgeEvent,
  now: number = Date.now(),
): T[] {
  const at = new Date(now);
  const today = dateIn(event.time_zone, at);
  if (event.cancelled_at || (event.event_date && event.event_date < today)) return [];
  let wait = REMINDER_GAP_MS;
  if (event.rsvp_by) {
    if (autoReminderDate(event, at) || addDays(event.rsvp_by, -rsvpReminderDays(event)) > today) return [];
  } else if (!event.event_date || addDays(event.event_date, -NUDGE_BEFORE_EVENT_DAYS) > today) {
    wait = NUDGE_AFTER_DAYS * 24 * 60 * 60 * 1000;
  }
  const lastEmail = (g: T) => Math.max(...[g.invited_at, g.reminded_at].map((t) => (t ? Date.parse(t) : 0)));
  return remindable.filter((g) => now - lastEmail(g) >= wait);
}

/** Whether today, in the event's time zone, is `days` before `date`. */
export function isDaysBefore(
  date: string | null,
  days: number,
  timeZone: string | null,
  now: Date = new Date(),
): boolean {
  return Boolean(date) && addDays(date!, -days) === dateIn(timeZone, now);
}

// ── Cancelling an event ─────────────────────────────────────

/**
 * The "cancelled" emails when the owner cancels or deletes an event: to
 * guests who haven't said no (through their family for one with no address), and who were sent the
 * invitation or answered it (someone who RSVPed from the event link was
 * never sent it). Requests to join are left out. Nobody, for an event whose
 * day has passed.
 */
export function cancellationRecipients<
  G extends EmailGuest & FamilyGuest & { invited_at: string | null; rsvp_status: string; responded_at?: string | null },
>(event: { event_date: string | null; time_zone: string | null }, guests: G[], now: Date = new Date()): FamilyEmail<G>[] {
  if (event.event_date && event.event_date < dateIn(event.time_zone, now)) return [];
  // A request to join isn't a guest, even one waiting for a host.
  return familyEmails(
    guests.filter(
      (g) =>
        (g.invited_at || g.responded_at) &&
        g.rsvp_status !== "no" &&
        g.rsvp_status !== "requested" &&
        g.rsvp_status !== "declined",
    ),
    guests,
  );
}

/** The line the delete dialog adds when guests will be emailed, or "". */
export function cancellationNotice(count: number): string {
  if (count === 0) return "";
  return count === 1
    ? "The guest you invited gets an email saying it's cancelled."
    : `The ${count} guests you invited get an email saying it's cancelled.`;
}
