"use server";

import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/require-account";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getEventForManager, getEventGuests, guestsHostCanChange } from "@/lib/events-server";
import { NOT_YOUR_GUEST_ERROR, canAddGuests, canManageGuests, roleError } from "@/lib/event-host-roles";
import { withStopped } from "@/lib/email-bounces";
import { familyEmails } from "@/lib/event-updates";
import { eventEmailDetails, sendTestInvitation } from "@/lib/email";
import { eventInvitationHtml } from "@/lib/email-templates";
import { withAddressFor } from "@/lib/signups";
import { SEND_UNDO_SECONDS } from "@/lib/send-undo";
import {
  OLD_UNDO_SECONDS,
  UNDO_SECONDS,
  cleanSendContent,
  greetingName,
  isSendKind,
  readInviteMethod,
  sendAudience,
  sendGiftsPath,
  sendSubject,
  sendTimeProblem,
  type SendKind,
} from "@/lib/event-sends";
import { designCardUrl } from "@/lib/share-links-server";
import { eventEmailColors } from "@/lib/event-email-colors";
import { deliverSend, getSend, loadSendContext, senderName, sendReplies, underTestLimit } from "@/lib/event-sends-server";
import { looksLikeEmail, normalizeEmail } from "@/lib/email-address";
import { NO_TESTS_LEFT } from "@/lib/account-levels";
import { noEmailsMessage, reserveEmails, settleEmails } from "@/lib/email-budget";
import { withoutStopped } from "@/lib/email-bounces-server";
import type { EventDetails } from "@/lib/events";

// Sends (src/lib/event-sends.ts): a host emails an invitation, a save the
// date or a reminder to guests they picked, now or later, and keeps drafts.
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
    managesAll: canManageGuests(found.role),
    canChange: await guestsHostCanChange(eventId, found.role, user.id),
  } as const;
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
  /** When to send it, as an ISO time. Leave it out to send now, after the undo wait. */
  sendAt?: string | null;
  /** A draft this send comes from. It becomes the send. */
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
  const ids = new Set(Array.isArray(input.guestIds) ? input.guestIds : []);
  const picked = all.filter((g) => ids.has(g.id));
  if (!picked.every((g) => access.canChange(g.id))) return { error: NOT_YOUR_GUEST_ERROR };
  const audience = sendAudience(input.kind, picked, Date.now(), all).send;
  if (audience.length === 0) return { error: "No one you picked can get this email." };

  const { context } = await loadSendContext(event);
  const content = cleanSendContent(input.content, input.kind, context);
  const sendAt = later ? new Date(later).toISOString() : new Date(Date.now() + SEND_UNDO_SECONDS * 1000).toISOString();
  const row = {
    event_id: eventId,
    kind: input.kind,
    status: "scheduled",
    content,
    guest_ids: picked.map((g) => g.id),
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
      .eq("status", "draft");
    // Another host's draft stays as it is: this becomes a send of its own.
    if (!access.managesAll) update = update.eq("created_by", user.id);
    const { data } = await update.select("id").maybeSingle();
    sendId = (data?.id as string | undefined) ?? null;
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
 * opens with it next time, whoever the host picks (sendStart).
 */
export async function cancelEventSend(eventId: string, sendId: string, opts?: { undo?: boolean }): Promise<Result> {
  const access = await requireSender(eventId);
  if (access.error !== null) return { error: access.error };
  const before = await getSend(eventId, sendId);
  if (before && !mayChangeSend(access, before)) return { error: NOT_YOUR_SEND };
  const { data } = await supabaseAdmin
    .from("event_sends")
    .update({ status: "draft", send_at: null, updated_at: new Date().toISOString(), ...(opts?.undo && { guest_ids: [] }) })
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
  input: { draftId?: string | null; kind: SendKind; content: unknown; guestIds: string[] },
): Promise<Result<{ sendId: string }>> {
  const access = await requireSender(eventId);
  if (access.error !== null) return { error: access.error };
  if (!isSendKind(input?.kind)) return { error: "Pick what to send." };
  const { context } = await loadSendContext(access.event);
  const row = {
    event_id: eventId,
    kind: input.kind,
    status: "draft",
    content: cleanSendContent(input.content, input.kind, context),
    guest_ids: (await guestsOnEvent(eventId, input.guestIds)).map((g) => g.id).filter(access.canChange),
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
 * The email a send would be, as one guest would get it, for the phone app's
 * preview. The website draws its own from the page's data.
 */
export async function previewEventSend(
  eventId: string,
  input: { kind: SendKind; content: unknown; guestId?: string | null },
): Promise<Result<{ subject: string; html: string }>> {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error ?? "You need an account to do this." };
  const found = await getEventForManager(eventId, user.id);
  if (!found) return { error: "That event wasn't found, or you can't manage it." };
  if (!isSendKind(input?.kind)) return { error: "Pick what to send." };
  const { event } = found;
  const [{ context, gifts, exchange, signupTitle }, hostName, guests] = await Promise.all([
    loadSendContext(event),
    senderName(event, user.id),
    getEventGuests(eventId),
  ]);
  const guest = guests.find((g) => g.id === input.guestId) ?? null;
  const content = cleanSendContent(input.content, input.kind, context);
  const replies = await sendReplies(event, content, user);
  const site = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const html = eventInvitationHtml({
    guestName: guest?.name ?? "Guest",
    hostName,
    event: eventEmailDetails(withAddressFor(event, false), exchange, signupTitle),
    rsvpUrl: `${site}/e/${event.slug}`,
    giftsUrl: `${site}${sendGiftsPath(event.slug, null, gifts, content.giftsVia)}`,
    send: {
      kind: input.kind,
      content,
      greeting: guest ? greetingName(guest.name) : "Alex",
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
