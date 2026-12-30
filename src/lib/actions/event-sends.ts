"use server";

import { revalidatePath } from "next/cache";
import { blockedWordsError } from "@/lib/content-filter";
import { requireAccount } from "@/lib/require-account";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { isUuid } from "@/lib/extension";
import { getEventForManager, getEventGuests, guestsHostCanChange } from "@/lib/events-server";
import { NOT_YOUR_GUEST_ERROR, canAddGuests, canEditEvent, canManageGuests, roleError } from "@/lib/event-host-roles";
import { withStopped } from "@/lib/email-bounces";
import {
  MAX_DAY_BEFORE_NOTE_LENGTH,
  MAX_DAY_BEFORE_DAYS,
  MAX_RSVP_REMINDER_DAYS,
  TOO_MANY_MESSAGES,
  addDays,
  autoReminderDate,
  dateIn,
  familyEmails,
} from "@/lib/event-updates";
import { SUGGESTIONS, isSuggestion } from "@/lib/message-timeline";
import { calendarMenuUrl, eventEmailDetails, eventForGuest, sendTestInvitation } from "@/lib/email";
import { eventInvitationHtml } from "@/lib/email-templates";
import { SEND_UNDO_SECONDS } from "@/lib/send-undo";
import {
  OLD_UNDO_SECONDS,
  UNDO_SECONDS,
  cleanSendContent,
  greetingName,
  isSendKind,
  mayWriteSend,
  messagePosting,
  readInviteMethod,
  readSendTo,
  sendAudience,
  sendGiftsPath,
  sendSubject,
  sendTimeProblem,
  type SendKind,
  type SendTo,
} from "@/lib/event-sends";
import { hadAnswered, readerOf } from "@/lib/guest-sent-emails";
import { designCardUrl } from "@/lib/share-links-server";
import { eventEmailColors } from "@/lib/event-email-colors";
import {
  atMessageLimit,
  deliverSend,
  getSend,
  loadSendContext,
  reachedBySend,
  senderName,
  sendReplies,
  sendTargets,
  underTestLimit,
} from "@/lib/event-sends-server";
import { loadSentEmail, type EmailSource, type SavedEmail } from "@/lib/sent-emails-server";
import { getSupportViewer, recordSupportView } from "@/lib/support";
import { looksLikeEmail, normalizeEmail } from "@/lib/email-address";
import { NO_TESTS_LEFT } from "@/lib/account-levels";
import { noEmailsMessage, reserveEmails, settleEmails } from "@/lib/email-budget";
import { withoutStopped } from "@/lib/email-bounces-server";
import type { EventDetails } from "@/lib/events";

// Sends (src/lib/event-sends.ts): a host emails an invitation, a save the
// date, a reminder or a message to guests they picked or to a group, now or
// later, and keeps drafts.
// The website's composer and the phone app call these. A send to go now
// waits SEND_UNDO_SECONDS so the host can undo it; the page then calls
// deliverEventSend, and the hourly job sends anything left waiting.

type Result<T = object> = ({ error: null } & T) | { error: string };

const CANCELLED = "This event is cancelled. Un-cancel it to send anything.";

const NOT_YOUR_SEND = "You can only change emails you wrote.";

/**
 * The event, for a host who can send to at least the guests they added
 * (src/lib/event-host-roles.ts). `canChange` says which guests those are, and
 * `managesAll` whether it's all of them. A co-host who can only add guests
 * changes only the drafts and scheduled sends they made.
 */
async function requireSender(eventId: string) {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error ?? "You need an account to do this." } as const;
  const found = await getEventForManager(eventId, user.id);
  if (!found) return { error: "That event wasn't found, or you can't manage it." } as const;
  if (!canAddGuests(found.role)) return { error: roleError(found.role) } as const;
  return {
    error: null,
    user,
    event: found.event,
    role: found.role,
    managesAll: canManageGuests(found.role),
    canChange: await guestsHostCanChange(eventId, found.role, user.id),
  } as const;
}

/**
 * The event, for a host who can edit it. The reminders Regibee sends by itself
 * and the suggestions belong to the event, not to one host's guests.
 */
async function requireEditor(eventId: string) {
  const access = await requireSender(eventId);
  if (access.error === null && !canEditEvent(access.role)) return { error: roleError(access.role) } as const;
  return access;
}

/** Whether a host may change this send: any of the event's, or only their own. */
function mayChangeSend(access: { managesAll: boolean; user: { id: string } }, send: { created_by: string | null }) {
  return access.managesAll || send.created_by === access.user.id;
}

function revalidateEvent(event: Pick<EventDetails, "id" | "slug">) {
  revalidatePath("/dashboard/events");
  revalidatePath(`/dashboard/events/${event.id}`);
  revalidatePath(`/e/${event.slug}`);
}

/** The ids, of those given, that are guests on the event. */
async function guestsOnEvent(eventId: string, ids: unknown) {
  const wanted = new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : []);
  return (await getEventGuests(eventId)).filter((g) => wanted.has(g.id));
}

export interface SendInput {
  kind: SendKind;
  /** The host's choices (SendContent). Anything missing takes the default. */
  content: unknown;
  guestIds: string[];
  /** A group to send it to instead, worked out again when it goes. */
  to?: SendTo | null;
  /** When to send it, as an ISO time. Leave it out to send now, after the undo wait. */
  sendAt?: string | null;
  /** The draft this send comes from, or the scheduled send being changed. It becomes the send. */
  draftId?: string | null;
}

/**
 * Saves a send to go now (after SEND_UNDO_SECONDS) or at `sendAt`. It says how
 * many guests and emails it'll reach, as of now, and when it goes. Nothing
 * is emailed here: deliverEventSend does it once the wait is over.
 */
export async function sendEventEmail(
  eventId: string,
  input: SendInput,
): Promise<Result<{ sendId: string; sendAt: string; guests: number; emails: number }>> {
  const access = await requireSender(eventId);
  if (access.error !== null) return { error: access.error };
  const { event, user } = access;
  if (event.cancelled_at) return { error: CANCELLED };
  if (!isSendKind(input?.kind)) return { error: "Pick what to send." };

  const later = typeof input.sendAt === "string" && input.sendAt ? input.sendAt : null;
  if (later) {
    const problem = sendTimeProblem(later);
    if (problem) return { error: problem };
  }

  const all = withStopped(await getEventGuests(eventId), event);
  const to = readSendTo(input.to);
  if (!mayWriteSend(access.role, { kind: input.kind, to })) return { error: roleError(access.role) };
  const picked = await sendTargets(eventId, { guestIds: Array.isArray(input.guestIds) ? input.guestIds : [], to }, all);
  if (!picked.every((g) => access.canChange(g.id))) return { error: NOT_YOUR_GUEST_ERROR };
  const audience = sendAudience(input.kind, picked, Date.now(), all).send;
  // A message with nobody to email can still be posted for guests the host
  // texted the link. One scheduled for a group can go before anyone is in it.
  const posting = input.kind === "message" && to ? messagePosting(to) : "nowhere";
  const posts = posting === "everyone" || (posting === "guests" && picked.length > 0);
  if (audience.length === 0 && !posts && !(later && to)) return { error: "No one you picked can get this email." };

  const { context } = await loadSendContext(event);
  const content = cleanSendContent(input.content, input.kind, context);
  const refusedWord = blockedWordsError(Object.values(content).map((value) => (typeof value === "string" ? value : null)));
  if (refusedWord) return { error: refusedWord };
  if (input.kind === "message") {
    if (!content.message) return { error: "Write your message." };
    if (await atMessageLimit(eventId, later ? new Date(later) : new Date(), input.draftId)) return { error: TOO_MANY_MESSAGES };
  }
  const sendAt = later ? new Date(later).toISOString() : new Date(Date.now() + SEND_UNDO_SECONDS * 1000).toISOString();
  const row = {
    event_id: eventId,
    kind: input.kind,
    status: "scheduled",
    content,
    // A group's guests are worked out when it goes.
    guest_ids: to ? [] : picked.map((g) => g.id),
    send_to: to,
    send_at: sendAt,
    created_by: user.id,
    own_guests_only: !access.managesAll,
    updated_at: new Date().toISOString(),
  };

  let sendId: string | null = null;
  if (input.draftId) {
    let update = supabaseAdmin
      .from("event_sends")
      .update(row)
      .eq("id", input.draftId)
      .eq("event_id", eventId)
      .in("status", ["draft", "scheduled"]);
    // Another host's draft stays as it is: this becomes a send of its own.
    if (!access.managesAll) update = update.eq("created_by", user.id);
    const { data } = await update.select("id").maybeSingle();
    sendId = (data?.id as string | undefined) ?? null;
    // A scheduled one the hourly job took while the host was changing it:
    // saving a new one would email everyone twice.
    const before = sendId ? null : await getSend(eventId, input.draftId);
    if (before?.status === "scheduled" && !mayChangeSend(access, before)) return { error: NOT_YOUR_SEND };
    if (before && before.status !== "draft") return { error: "It already went." };
  }
  if (!sendId) {
    const { data, error } = await supabaseAdmin.from("event_sends").insert(row).select("id").single();
    if (error || !data) {
      console.error("[sends] Failed to save a send:", error?.message);
      return { error: "Something went wrong. Try again." };
    }
    sendId = data.id as string;
  }

  const emails = familyEmails(audience, all).length;
  revalidateEvent(event);
  return { error: null, sendId, sendAt, guests: audience.length, emails };
}

/**
 * Sends a waiting send now that its undo wait is over. Says how it went, or
 * `waiting` when it isn't due yet, and the counts of a send that already went.
 */
export async function deliverEventSend(
  eventId: string,
  sendId: string,
): Promise<Result<{ sent: number; emails: number; waiting?: boolean; problem?: string | null }>> {
  const access = await requireSender(eventId);
  if (access.error !== null) return { error: access.error };
  const send = await getSend(eventId, sendId);
  if (!send) return { error: "That email was undone or deleted." };
  if (!mayChangeSend(access, send)) return { error: NOT_YOUR_SEND };

  // The page waits UNDO_SECONDS on its own clock; allow it to run a little
  // ahead. A page or app build from before the wait went up waits only
  // OLD_UNDO_SECONDS, and its send goes then, as it said it would.
  const result = await deliverSend(sendId, new Date(Date.now() + (UNDO_SECONDS - OLD_UNDO_SECONDS) * 1000 + 2000));
  revalidateEvent(access.event);
  if (result) {
    if (result.sent === 0 && result.error) return { error: result.error };
    return { error: null, sent: result.sent, emails: result.emails, problem: result.error };
  }
  const now = await getSend(eventId, sendId);
  if (now?.status === "draft") return { error: "That email was undone." };
  if (now?.status === "sent") return { error: null, sent: now.sent_count, emails: now.email_count, problem: now.error };
  return { error: null, sent: 0, emails: 0, waiting: true };
}

/**
 * Stops a send that hasn't gone yet. It goes back to being a draft, to change
 * and send again. With `undo`, the draft keeps no guests, so the composer
 * opens with it next time, whoever the host picks (sendStart). A message
 * keeps its guests: it's a draft of its own.
 */
export async function cancelEventSend(eventId: string, sendId: string, opts?: { undo?: boolean }): Promise<Result> {
  const access = await requireSender(eventId);
  if (access.error !== null) return { error: access.error };
  const before = await getSend(eventId, sendId);
  if (before && !mayChangeSend(access, before)) return { error: NOT_YOUR_SEND };
  const copy = opts?.undo && before?.kind !== "message";
  const { data } = await supabaseAdmin
    .from("event_sends")
    .update({ status: "draft", send_at: null, updated_at: new Date().toISOString(), ...(copy && { guest_ids: [], send_to: null }) })
    .eq("id", sendId).eq("event_id", eventId).eq("status", "scheduled").select("id");
  revalidateEvent(access.event);
  if (!data || data.length === 0) {
    const send = await getSend(eventId, sendId);
    if (send && (send.status === "sending" || send.status === "sent")) return { error: "It already went." };
  }
  return { error: null };
}

/** Saves the composer as a draft, new or over an earlier draft. */
export async function saveSendDraft(
  eventId: string,
  input: { draftId?: string | null; kind: SendKind; content: unknown; guestIds: string[]; to?: SendTo | null },
): Promise<Result<{ sendId: string }>> {
  const access = await requireSender(eventId);
  if (access.error !== null) return { error: access.error };
  if (!isSendKind(input?.kind)) return { error: "Pick what to send." };
  const to = readSendTo(input.to);
  if (!mayWriteSend(access.role, { kind: input.kind, to })) return { error: roleError(access.role) };
  const { context } = await loadSendContext(access.event);
  const row = {
    event_id: eventId,
    kind: input.kind,
    status: "draft",
    content: cleanSendContent(input.content, input.kind, context),
    guest_ids: to ? [] : (await guestsOnEvent(eventId, input.guestIds)).map((g) => g.id).filter(access.canChange),
    send_to: to,
    send_at: null,
    created_by: access.user.id,
    own_guests_only: !access.managesAll,
    updated_at: new Date().toISOString(),
  };
  if (input.draftId) {
    let update = supabaseAdmin
      .from("event_sends")
      .update(row)
      .eq("id", input.draftId)
      .eq("event_id", eventId)
      .eq("status", "draft");
    if (!access.managesAll) update = update.eq("created_by", access.user.id);
    const { data } = await update.select("id").maybeSingle();
    if (data) {
      revalidateEvent(access.event);
      return { error: null, sendId: data.id as string };
    }
  }
  const { data, error } = await supabaseAdmin.from("event_sends").insert(row).select("id").single();
  if (error || !data) return { error: "Something went wrong. Try again." };
  revalidateEvent(access.event);
  return { error: null, sendId: data.id as string };
}

export async function deleteSendDraft(eventId: string, sendId: string): Promise<Result> {
  const access = await requireSender(eventId);
  if (access.error !== null) return { error: access.error };
  const draft = await getSend(eventId, sendId);
  if (draft && !mayChangeSend(access, draft)) return { error: NOT_YOUR_SEND };
  await supabaseAdmin.from("event_sends").delete().eq("id", sendId).eq("event_id", eventId).eq("status", "draft");
  revalidateEvent(access.event);
  return { error: null };
}

/**
 * Marks a guest as invited in person or by mail, or back to email or text
 * with null. Marking them counts them as invited, and sends skip them.
 * Going back keeps when they were invited.
 */
export async function setGuestInviteMethod(eventId: string, guestId: string, method: string | null): Promise<Result> {
  const access = await requireSender(eventId);
  if (access.error !== null) return { error: access.error };
  if (!access.canChange(guestId)) return { error: NOT_YOUR_GUEST_ERROR };
  const invite = readInviteMethod(method);
  if (method !== null && !invite) return { error: "Pick how they're invited." };
  const { data: guest } = await supabaseAdmin
    .from("event_guests")
    .select("id, invited_at")
    .eq("id", guestId)
    .eq("event_id", eventId)
    .maybeSingle();
  if (!guest) return { error: "That guest isn't on the list anymore." };
  const { error } = await supabaseAdmin
    .from("event_guests")
    .update({ invite_method: invite, ...(invite && !guest.invited_at && { invited_at: new Date().toISOString() }) })
    .eq("id", guestId);
  if (error) return { error: "Something went wrong. Try again." };
  revalidateEvent(access.event);
  return { error: null };
}

/**
 * A sent email as a guest got it, for any of the event's hosts and the
 * support team. `email` is null when Regibee kept no copy, as for one sent
 * before it kept them. The page then draws it from the event as it is now.
 * Without `guestId`, it's as one of its guests got it.
 */
export async function openSentEmail(
  eventId: string,
  which: { sendId?: string | null; messageId?: string | null; guestId?: string | null },
): Promise<Result<{ email: SavedEmail | null }>> {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error ?? "You need an account to do this." };
  const id = (value: unknown) => (typeof value === "string" && isUuid(value) ? value : null);
  const [event, sendId, messageId] = [id(eventId), id(which?.sendId), id(which?.messageId)];
  const source: EmailSource | null = sendId ? { sendId } : messageId ? { messageId } : null;
  const notFound = { error: "That email wasn't found, or you can't see it." };
  if (!event || !source) return notFound;
  if (!(await getEventForManager(event, user.id))) {
    const support = await getSupportViewer();
    const { data: found } = support ? await supabaseAdmin.from("events").select("owner_id").eq("id", event).maybeSingle() : { data: null };
    if (!support || !found) return notFound;
    await recordSupportView({ supportUserId: support.id, what: "event", accountId: found.owner_id as string, eventId: event });
  }
  return { error: null, email: await loadSentEmail(event, source, id(which.guestId)) };
}

/**
 * The email a send would be, as one guest would get it, for the phone app's
 * preview. The website draws its own from the page's data. One that went is
 * the copy Regibee kept, when there is one, so app builds from before
 * openSentEmail show it too.
 */
export async function previewEventSend(
  eventId: string,
  input: {
    kind: SendKind;
    content: unknown;
    guestId?: string | null;
    /** A reminder Regibee sends by itself, which goes in the owner's name, whoever is looking. */
    automatic?: boolean;
    /** A send that's saved already, which shows the host who sent it, whoever is looking. */
    sendId?: string | null;
  },
): Promise<Result<{ subject: string; html: string }>> {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error ?? "You need an account to do this." };
  const found = await getEventForManager(eventId, user.id);
  if (!found) return { error: "That event wasn't found, or you can't manage it." };
  if (!isSendKind(input?.kind)) return { error: "Pick what to send." };
  const { event } = found;
  const send = typeof input.sendId === "string" && isUuid(input.sendId) ? await getSend(eventId, input.sendId) : null;
  if (send?.status === "sent") {
    const kept = await loadSentEmail(eventId, { sendId: send.id }, input.guestId && isUuid(input.guestId) ? input.guestId : null);
    if (kept) return { error: null, subject: kept.subject, html: kept.html };
  }
  const sender = send ? send.created_by : input.automatic ? null : user.id;
  const [{ context, gifts, exchange, signupTitle }, hostName, guests] = await Promise.all([
    loadSendContext(event),
    senderName(event, sender),
    getEventGuests(eventId),
  ]);
  const picked = guests.find((g) => g.id === input.guestId) ?? null;
  // A child's email went to someone in their family, so it's drawn as that person got it.
  const reader =
    picked && send ? readerOf(picked, guests, send.status === "sent" ? await reachedBySend(send.id) : (send.guest_ids ?? [])) : null;
  const guest = reader?.to ?? picked;
  // The full address can wait for the RSVP, so a sent email goes by the answer its guest had then.
  const answered =
    guest && hadAnswered(guest, { kind: input.kind, sentAt: send?.status === "sent" ? (send.sent_at ?? send.created_at) : null });
  const content = cleanSendContent(input.content, input.kind, context);
  const replies = await sendReplies(event, content, user);
  const site = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const shown = eventForGuest(event, guest && answered ? guest : { rsvp_status: "pending" });
  const html = eventInvitationHtml({
    guestName: guest?.name ?? "Guest",
    hostName,
    calendarUrl: calendarMenuUrl(shown),
    event: eventEmailDetails(shown, exchange, signupTitle),
    rsvpUrl: `${site}/e/${event.slug}`,
    giftsUrl: `${site}${sendGiftsPath(event.slug, null, gifts, content.giftsVia)}`,
    send: {
      kind: input.kind,
      content,
      greeting: reader?.greeting ?? (guest ? greetingName(guest.name) : "Alex"),
      designUrl: designCardUrl(event),
      gifts,
      colors: eventEmailColors(event),
      replyNames: replies.replyNames,
    },
  });
  return { error: null, subject: sendSubject(input.kind, content, event.title), html };
}

/**
 * Emails what's in the composer, saved or not, as a test: to the host's own
 * account address, or to `to`, so someone else can look it over. It needs no
 * guests, saves no send and tracks nothing. One to another address counts
 * against the host's daily emails, like any email to an address someone
 * typed. The `to` it returns is where it went, for the page to say.
 */
export async function sendTestEmail(
  eventId: string,
  input: { kind: SendKind; content: unknown; to?: string | null },
): Promise<Result<{ to: string }>> {
  const access = await requireSender(eventId);
  if (access.error !== null) return { error: access.error };
  const { event, user } = access;
  if (event.cancelled_at) return { error: CANCELLED };
  if (!isSendKind(input?.kind)) return { error: "Pick what to send." };
  const typed = typeof input.to === "string" ? input.to.trim() : "";
  const to = typed || user.email;
  if (!to) return { error: "Your account has no email address." };
  if (!looksLikeEmail(to)) return { error: "That email address doesn't look right." };
  const own = normalizeEmail(to) === normalizeEmail(user.email ?? "");
  if (!own && (await withoutStopped(event, [to], (address) => address)).length === 0) {
    return { error: "Emails to that address bounced, so Regibee stopped sending to it." };
  }
  if (!(await underTestLimit(user.id))) {
    return { error: NO_TESTS_LEFT };
  }

  const [{ context, gifts, exchange, signupTitle }, hostName, myName] = await Promise.all([
    loadSendContext(event),
    senderName(event, user.id),
    senderName({ hosted_by: null, owner_id: user.id }, user.id),
  ]);
  const content = cleanSendContent(input.content, input.kind, context);
  const replies = await sendReplies(event, content, user);
  const reservation = own ? null : await reserveEmails(user.id, "test", 1);
  if (reservation && reservation.granted === 0) return { error: noEmailsMessage(reservation) };
  const error = await sendTestInvitation({
    event,
    exchange,
    signupTitle,
    hostName,
    to,
    replyTo: replies.replyTo,
    send: {
      kind: input.kind,
      content,
      // Nobody's name is known for an address they typed.
      greeting: own ? greetingName(myName) : "there",
      designUrl: designCardUrl(event),
      gifts,
      colors: eventEmailColors(event),
      replyNames: replies.replyNames,
    },
  });
  if (reservation) await settleEmails(reservation, error === null ? 1 : 0);
  return error === null ? { error: null, to } : { error };
}

// ── The reminders Regibee sends by itself, and suggestions ───

async function saveEventColumns(event: EventDetails, columns: Record<string, unknown>): Promise<Result> {
  const { error } = await supabaseAdmin.from("events").update(columns).eq("id", event.id);
  if (error) {
    console.error("[sends] Failed to save an automatic reminder:", error.message);
    return { error: "That didn't save. Try again." };
  }
  revalidateEvent(event);
  return { error: null };
}

/** The guests the host left out of a reminder, without any who aren't on the event. */
async function cleanSkip(eventId: string, skip: unknown): Promise<string[]> {
  return (await guestsOnEvent(eventId, skip)).map((g) => g.id);
}

/**
 * Changes the reminder Regibee sends before the reply-by date: its words, how
 * many days before it goes, the guests left out of it (`skip`), or whether it
 * goes at all. Anything left out stays. Null `content` goes back to the usual one, with the latest
 * invitation's look.
 */
export async function saveReplyReminder(
  eventId: string,
  input: { on?: boolean; days?: number; content?: unknown; skip?: string[] },
): Promise<Result> {
  const access = await requireEditor(eventId);
  if (access.error !== null) return { error: access.error };
  const { event } = access;
  const columns: Record<string, unknown> = {};
  if (typeof input?.on === "boolean") columns.auto_rsvp_reminder = input.on;
  if (input?.days !== undefined) {
    const days = Number(input.days);
    if (!Number.isInteger(days) || days < 1 || days > MAX_RSVP_REMINDER_DAYS) return { error: "Pick a day before the RSVP deadline." };
    // Moving it to a day that has passed would turn it off without saying so.
    if (!autoReminderDate({ ...event, auto_rsvp_reminder: true, rsvp_reminder_days: days })) {
      return { error: "That day has passed. Pick a later one." };
    }
    columns.rsvp_reminder_days = days;
  }
  if (input?.skip !== undefined) columns.rsvp_reminder_skip = await cleanSkip(eventId, input.skip);
  if (input?.content !== undefined) {
    const { context } = await loadSendContext(event);
    columns.rsvp_reminder_content = input.content === null ? null : cleanSendContent(input.content, "reminder", context);
  }
  if (Object.keys(columns).length === 0) return { error: null };
  return saveEventColumns(event, columns);
}

/**
 * Changes the reminder before the event: the host's note in it, how many days
 * before it goes, the guests left out of it, or whether it goes.
 */
export async function saveDayBeforeReminder(
  eventId: string,
  input: { on?: boolean; days?: number; note?: string | null; skip?: string[] },
): Promise<Result> {
  const access = await requireEditor(eventId);
  if (access.error !== null) return { error: access.error };
  const columns: Record<string, unknown> = {};
  if (typeof input?.on === "boolean") columns.remind_day_before = input.on;
  if (input?.days !== undefined) {
    const days = Number(input.days);
    const { event_date: date, time_zone: zone } = access.event;
    if (!Number.isInteger(days) || days < 1 || days > MAX_DAY_BEFORE_DAYS) return { error: "Pick a day before the event." };
    if (date && addDays(date, -days) < dateIn(zone, new Date())) return { error: "That day has passed. Pick a later one." };
    columns.day_before_days = days;
  }
  if (input?.skip !== undefined) columns.day_before_skip = await cleanSkip(eventId, input.skip);
  if (input?.note !== undefined) {
    columns.day_before_note = String(input.note ?? "").trim().slice(0, MAX_DAY_BEFORE_NOTE_LENGTH) || null;
  }
  if (Object.keys(columns).length === 0) return { error: null };
  return saveEventColumns(access.event, columns);
}

/** Takes a suggestion off the host's timeline, or puts it back. */
export async function dismissSuggestion(eventId: string, suggestion: string, dismissed = true): Promise<Result> {
  const access = await requireEditor(eventId);
  if (access.error !== null) return { error: access.error };
  if (!isSuggestion(suggestion)) return { error: "That suggestion isn't there anymore." };
  const now = new Set((access.event.dismissed_suggestions ?? []).filter(isSuggestion));
  if (dismissed) now.add(suggestion);
  else now.delete(suggestion);
  return saveEventColumns(access.event, { dismissed_suggestions: SUGGESTIONS.filter((id) => now.has(id)) });
}
