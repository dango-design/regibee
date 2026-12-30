"use server";

import { requireAccount } from "@/lib/require-account";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getEventForEditor, getEventForGuestManager, getEventGuests, getGiftExchange, getSignupSheet } from "@/lib/events-server";
import { isUuid } from "@/lib/extension";
import { isRegistryManager } from "@/lib/extension-server";
import { senderName } from "@/lib/event-sends-server";
import { claimsByGuest, describeClaim, hidesAddressUntilSignup } from "@/lib/signups";
import { dayBeforeReminderEmail, eventChangeEmail, giftThanksParts, guestRsvpUrl } from "@/lib/email";
import { MAX_THANKS_LENGTH, thanksSubject } from "@/lib/gift-thanks";
import { dayBeforeReply } from "@/lib/message-timeline";
import { giftToThank } from "@/lib/gift-thanks-server";
import {
  eventCancelledHtml,
  eventCancelledSubject,
  followInviteHtml,
  followInviteSubject,
  giftThanksHtml,
  guestMessageHtml,
  managerInviteHtml,
  managerInviteSubject,
} from "@/lib/email-templates";
import {
  coHostInviteHtml,
  coHostInviteSubject,
  exchangeAssignmentHtml,
  exchangeDrawSubject,
  listRequestHtml,
  listRequestSubject,
} from "@/lib/event-email-templates";
import { readCoHostRole } from "@/lib/event-host-roles";
import { withStopped } from "@/lib/email-bounces";
import {
  MAX_DAY_BEFORE_DAYS,
  MAX_DAY_BEFORE_NOTE_LENGTH,
  MAX_MESSAGE_BODY_LENGTH,
  MAX_MESSAGE_SUBJECT_LENGTH,
  changeRecipients,
  changedParts,
  dateIn,
  dayBeforeDays,
  isChangeAudience,
  readWhenAndWhere,
  type ChangeAudience,
} from "@/lib/event-updates";
import { formatEventDate } from "@/lib/events";
import { isOccasionId, occasionFor } from "@/lib/occasions";
import { loadSentEmail } from "@/lib/sent-emails-server";

// Emails as they'd be sent, for the previews hosts see before sending
// (src/components/email-pane.tsx and the phone app's EmailPreview). They use
// the same templates and subjects as the real emails, and send nothing. The
// website draws an email itself when its page has everything the email says.
// The app can't share the templates, so it always asks here. An event send's
// preview is previewEventSend in event-sends.ts.

type Result = { error: string } | { error: null; subject: string; html: string; from: string };

const NOT_FOUND = "That event wasn't found, or you can't manage it.";

/** Where the links that don't exist yet would go. The previews' links don't open. */
const SAMPLE_SITE = "https://www.regibee.com";

/** The event, for a host who can edit it, or with "guests", one who manages its guests. */
async function hostOf(eventId: string, need: "edit" | "guests" = "edit") {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error ?? "You need an account to do this." } as const;
  const found = await (need === "guests" ? getEventForGuestManager : getEventForEditor)(eventId, user.id);
  if (!found) return { error: NOT_FOUND } as const;
  const { event } = found;
  const hostName = await senderName(event, user.id);
  return { error: null, event, hostName, from: `${hostName} via Regibee` } as const;
}

/**
 * A host's message to guests (sendEventMessage). It says the same to each
 * guest. With `messageId`, one that already went: the copy Regibee kept, or
 * without one, drawn in the name of the host who sent it.
 */
export async function previewEventMessage(
  eventId: string,
  input: { subject: string; body: string; messageId?: string | null },
): Promise<Result> {
  const host = await hostOf(eventId, "guests");
  if (host.error !== null) return { error: host.error };
  const kept =
    typeof input?.messageId === "string" && isUuid(input.messageId)
      ? await loadSentEmail(eventId, { messageId: input.messageId }, null)
      : null;
  if (kept) return { error: null, ...kept };
  const { data: sent } =
    typeof input?.messageId === "string" && isUuid(input.messageId)
      ? await supabaseAdmin.from("event_messages").select("sent_by").eq("event_id", eventId).eq("id", input.messageId).maybeSingle()
      : { data: null };
  const hostName = sent ? await senderName(host.event, sent.sent_by as string | null) : host.hostName;
  const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
  return {
    error: null,
    from: `${hostName} via Regibee`,
    subject: text(input?.subject, MAX_MESSAGE_SUBJECT_LENGTH),
    html: guestMessageHtml({
      guestName: "Guest",
      hostName,
      eventTitle: host.event.title,
      body: text(input?.body, MAX_MESSAGE_BODY_LENGTH),
      rsvpUrl: guestRsvpUrl(host.event.slug, "preview"),
    }),
  };
}

/**
 * The email guests get when the host cancels the event, with the host's note
 * (cancelEvent), or deletes it (deleteEvent). A deleted event has no
 * invitation left to link, and takes no note.
 */
export async function previewEventCancelled(eventId: string, note: string, deleting = false): Promise<Result> {
  const host = await hostOf(eventId);
  if (host.error !== null) return { error: host.error };
  const { event } = host;
  return {
    error: null,
    from: host.from,
    subject: eventCancelledSubject(event.title),
    html: eventCancelledHtml({
      guestName: "Guest",
      hostName: host.hostName,
      eventTitle: event.title,
      date: event.event_date ? formatEventDate(event.event_date) : null,
      note: typeof note === "string" && !deleting ? note.slice(0, 1000) : null,
      invitationUrl: deleting ? null : guestRsvpUrl(event.slug, "preview"),
    }),
  };
}

/**
 * The email about a new date, time or place, as the first guest in the
 * audience would get it (sendEventChange). On a meal train, only guests who
 * signed up see the address.
 */
export async function previewEventChange(
  eventId: string,
  input: { before: unknown; audience: ChangeAudience },
): Promise<Result> {
  const host = await hostOf(eventId);
  if (host.error !== null) return { error: host.error };
  const { event, hostName } = host;
  const before = readWhenAndWhere(input?.before);
  if (!before || !isChangeAudience(input?.audience)) return { error: "The preview didn't load." };
  const [guests, sheet] = await Promise.all([getEventGuests(eventId), getSignupSheet(eventId)]);
  const signedUp = sheet ? claimsByGuest(sheet) : new Map();
  const change = { before: { ...event, ...before }, after: event, parts: changedParts(before, event), hostName };
  for (const guest of changeRecipients(withStopped(guests, event), input.audience)) {
    const email = eventChangeEmail(change, {
      name: guest.greeting,
      token: "preview",
      rsvp_status: guest.rsvp_status,
      signedUp: guest.covers.some((c) => signedUp.has(c.id)),
    });
    if (email) return { error: null, from: host.from, ...email };
  }
  return { error: "Nobody here gets an email." };
}

/**
 * The reminder guests get the day before, with the note typed so far
 * (saveDayBeforeReminder). `guestIds` are the guests one email is for, and
 * `readerId` whose address it goes to, so it shows their RSVP and a
 * parent's lists what their child signed up for too. Without any, it's as a
 * guest who hasn't signed up for anything gets it. On a meal train, that guest
 * doesn't see the address.
 */
export async function previewDayBeforeReminder(
  eventId: string,
  input: { note?: string | null; days?: number; guestIds?: string[]; readerId?: string },
): Promise<Result> {
  const host = await hostOf(eventId);
  if (host.error !== null) return { error: host.error };
  // It goes by itself, in the owner's name when the event names no host, whoever is looking.
  const hostName = await senderName(host.event, null);
  // The day picked so far. App builds from before hosts could pick one send none.
  const days =
    Number.isInteger(input?.days) && input.days! >= 1 && input.days! <= MAX_DAY_BEFORE_DAYS
      ? input.days!
      : dayBeforeDays(host.event, dateIn(host.event.time_zone, new Date()));
  const note = typeof input?.note === "string" ? input.note.trim().slice(0, MAX_DAY_BEFORE_NOTE_LENGTH) : "";
  const ids = Array.isArray(input?.guestIds) ? input.guestIds : [];
  const sheet = ids.length > 0 ? await getSignupSheet(eventId) : null;
  const claims = sheet ? claimsByGuest(sheet) : null;
  const { data: covers } =
    ids.length > 0
      ? await supabaseAdmin.from("event_guests").select("id, rsvp_status, party_size").eq("event_id", eventId).in("id", ids)
      : { data: null };
  return {
    error: null,
    from: `${hostName} via Regibee`,
    ...dayBeforeReminderEmail({ ...host.event, day_before_note: note || null }, days, hostName, {
      token: "preview",
      reply: covers?.length ? dayBeforeReply(input.readerId ?? ids[0], covers) : { status: "yes", people: 1 },
      signups: ids.flatMap((id) => (claims?.get(id) ?? []).map(describeClaim)),
    }),
  };
}

/**
 * The email asking someone to make a list: for a request the event already
 * has (resendListRequest), or for an event that isn't made yet (startPlan).
 */
export async function previewListRequest(
  input:
    | { eventId: string; requestId: string }
    | { occasion: string; name: string; title: string; date: string },
): Promise<Result> {
  let about: { hostName: string; name: string; title: string; date: string | null; occasion: string };
  if ("eventId" in input) {
    const host = await hostOf(input.eventId);
    if (host.error !== null) return { error: host.error };
    const { data: request } = await supabaseAdmin
      .from("event_list_requests")
      .select("name, email")
      .eq("id", input.requestId)
      .eq("event_id", input.eventId)
      .maybeSingle();
    if (!request) return { error: "That request was cancelled." };
    about = {
      hostName: host.hostName,
      // With no name given, the request is saved under their address.
      name: request.name === request.email ? "there" : request.name,
      title: host.event.title,
      date: host.event.event_date,
      occasion: host.event.event_type,
    };
  } else {
    const { user, error } = await requireAccount();
    if (error || !user) return { error: error ?? "You need an account to do this." };
    if (!isOccasionId(input.occasion)) return { error: "Choose what you're planning." };
    about = {
      hostName: await senderName({ hosted_by: null, owner_id: user.id }, user.id),
      name: input.name.trim().slice(0, 100) || "there",
      title: input.title.trim().slice(0, 120),
      // A meal train has no day of its own.
      date: /^\d{4}-\d{2}-\d{2}$/.test(input.date) && !hidesAddressUntilSignup(input.occasion) ? input.date : null,
      occasion: input.occasion,
    };
  }
  const listNoun = occasionFor(about.occasion as Parameters<typeof occasionFor>[0]).list.noun;
  return {
    error: null,
    from: `${about.hostName} via Regibee`,
    subject: listRequestSubject(about.hostName, listNoun, about.title),
    html: listRequestHtml({
      honoreeName: about.name,
      hostName: about.hostName,
      eventTitle: about.title,
      eventDate: about.date ? formatEventDate(about.date) : null,
      listNoun,
      requestUrl: `${SAMPLE_SITE}/list-request/…`,
    }),
  };
}

/** The email inviting someone to follow the account (sendFollowInvite). */
export async function previewFollowInvite(): Promise<Result> {
  const { user, error } = await requireAccount();
  if (!user) return { error: error ?? "You need an account to do this." };
  const { data: me } = await supabaseAdmin.from("profiles").select("full_name").eq("id", user.id).single();
  const inviterName = me?.full_name?.trim().slice(0, 60);
  if (!inviterName) return { error: "Add your name on your account page first, so they know who's asking." };
  return {
    error: null,
    from: "Regibee",
    subject: followInviteSubject(inviterName),
    html: followInviteHtml({
      inviterName,
      inviterEmail: user.email_confirmed_at ? (user.email ?? null) : null,
      inviteUrl: `${SAMPLE_SITE}/follow-invite/…`,
    }),
  };
}

/** The email inviting someone to co-host the event (inviteCoHost). */
export async function previewCoHostInvite(eventId: string, role: unknown): Promise<Result> {
  const host = await hostOf(eventId);
  if (host.error !== null) return { error: host.error };
  return {
    error: null,
    from: "Regibee",
    subject: coHostInviteSubject(host.hostName, host.event.title),
    html: coHostInviteHtml({
      inviterName: host.hostName,
      eventTitle: host.event.title,
      inviteUrl: `${SAMPLE_SITE}/host-invite/…`,
      role: readCoHostRole(role),
    }),
  };
}

/**
 * The email each person in a gift exchange gets when names are drawn
 * (drawExchangeNames). No real name is in it: names aren't drawn yet, and the
 * host never sees who drew whom.
 */
export async function previewExchangeDraw(eventId: string, input?: { again?: boolean }): Promise<Result> {
  const host = await hostOf(eventId);
  if (host.error !== null) return { error: host.error };
  const { event, hostName } = host;
  const exchange = await getGiftExchange(eventId);
  if (!exchange) return { error: "This event has no gift exchange." };
  const redraw = input?.again === true;
  return {
    error: null,
    from: host.from,
    subject: exchangeDrawSubject(event.title, redraw),
    html: exchangeAssignmentHtml({
      giverName: "Guest",
      gifteeName: "[Name]",
      eventTitle: event.title,
      hostName,
      budget: exchange.budget,
      eventDate: event.event_date ? formatEventDate(event.event_date) : null,
      mailed: exchange.mailed,
      wishlist: { url: "#", title: "[Name]'s wishlist" },
      shippingAddress: exchange.mailed ? "[Their address]" : null,
      pageUrl: "#",
      redraw,
    }),
  };
}

/** The email inviting someone to help manage a list (inviteManagerByEmail). */
export async function previewManagerInvite(registryId: string): Promise<Result> {
  const { user, error } = await requireAccount();
  if (!user) return { error: error ?? "You need an account to do this." };
  if (!isUuid(registryId) || !(await isRegistryManager(user.id, registryId))) return { error: "You don't manage this list." };
  const [{ data: registry }, accountName] = await Promise.all([
    supabaseAdmin.from("registries").select("title").eq("id", registryId).maybeSingle(),
    supabaseAdmin.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
  ]);
  if (!registry) return { error: "List not found." };
  // Who sends it, as inviteManagerByEmail says.
  const inviterName = (accountName.data?.full_name as string | null | undefined)?.trim() || "Someone";
  return {
    error: null,
    from: "Regibee",
    subject: managerInviteSubject(inviterName, registry.title),
    html: managerInviteHtml({ inviterName, registryTitle: registry.title, inviteUrl: `${SAMPLE_SITE}/invite/…` }),
  };
}

/**
 * A thank-you for a gift (sendGiftThanks). The website draws the email again
 * as the words change, from `parts`. The app asks for `html` each time.
 */
export async function previewGiftThanks(
  purchaseId: string,
  registryId: string,
  input: { body?: string | null },
): Promise<
  { error: string } | { error: null; subject: string; html: string; from: string; to: string; parts: ReturnType<typeof giftThanksParts> }
> {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error ?? "You need an account to do this." };
  const gift = await giftToThank(purchaseId, registryId, user);
  if (!gift) return { error: "This gift can't be thanked from here." };
  const parts = giftThanksParts(gift);
  const body = typeof input?.body === "string" ? input.body.trim().slice(0, MAX_THANKS_LENGTH) : "";
  return {
    error: null,
    from: `${gift.senderName} via Regibee`,
    to: gift.giverName,
    subject: thanksSubject(gift.senderName, gift.giftTitle),
    html: giftThanksHtml({ ...parts, body: body || null }),
    parts,
  };
}
