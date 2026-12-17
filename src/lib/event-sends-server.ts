// Server-only: sending a host's emails to the guests they picked
// (src/lib/event-sends.ts says what a send is).
//
// A send is saved first, in event_sends, and delivered by deliverSend. A send
// to go now waits UNDO_SECONDS, so the host can undo it: the page calls
// deliverEventSend once the wait is over, and the hourly cron job
// (processDueSends) delivers anything still waiting, such as a send whose
// page was closed, and every scheduled send. deliverSend claims the row
// before it emails anyone, so two of them can't send it twice.

import { designCardUrl } from "@/lib/share-links-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getEventGuests, getEventHosts, getEventRegistries, getGiftExchange, getSignupSheet, type EventRegistry } from "@/lib/events-server";
import { sendEventInvitations } from "@/lib/email";
import { withStopped } from "@/lib/email-bounces";
import { eventEmailColors } from "@/lib/event-email-colors";
import { familyEmails } from "@/lib/event-updates";
import { noEmailsMessage, reserveEmails, settleEmails } from "@/lib/email-budget";
import { DAILY_TEST_EMAILS, partlySentMessage } from "@/lib/account-levels";
import { track } from "@/lib/analytics-server";
import { usuallyHasGifts } from "@/lib/occasions";
import { sendResult } from "@/lib/guest-table";
import {
  cleanSendContent,
  isSendKind,
  openSendContent,
  reminderFromInvitation,
  replyHostIds,
  replyNames,
  sendAudience,
  sendForViewer,
  type EventSendSummary,
  type SendContent,
  type SendContext,
  type SendGifts,
  type SendKind,
  type SendStatus,
} from "@/lib/event-sends";
import type { EventHostRole } from "@/lib/event-host-roles";
import { exchangeKind, type EventDetails, type GiftExchange } from "@/lib/events";

/** A row of event_sends. */
export interface SendRow {
  id: string;
  event_id: string;
  kind: SendKind;
  status: SendStatus;
  content: unknown;
  guest_ids: string[];
  send_at: string | null;
  sent_at: string | null;
  sent_count: number;
  email_count: number;
  error: string | null;
  automatic: boolean;
  /** Sent by a co-host who could only change the guests they added (src/lib/event-host-roles.ts). */
  own_guests_only: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

const SEND_COLUMNS =
  "id, event_id, kind, status, content, guest_ids, send_at, sent_at, sent_count, email_count, error, automatic, own_guests_only, created_by, created_at, updated_at";

/** What the event has, for the composer's choices and defaults. */
export function sendContextFor(
  event: Pick<EventDetails, "message" | "image_url" | "rsvp_by" | "gift_note" | "event_type">,
  extras: { registries: number; signup: boolean; exchange: Pick<GiftExchange, "kind"> | null },
): SendContext {
  return {
    message: event.message ?? null,
    hasPicture: Boolean(event.image_url),
    hasReplyBy: Boolean(event.rsvp_by),
    // When everyone gives everyone, the lists are everyone's wishlists, which
    // the exchange line covers, as on the invitation (no gift row there either).
    hasGifts: exchangeKind(extras.exchange) !== "everyone" && (extras.registries > 0 || Boolean(event.gift_note?.trim())),
    hasGiftLists: exchangeKind(extras.exchange) !== "everyone" && extras.registries > 0,
    giftsByDefault: usuallyHasGifts(event.event_type),
    hasExtras: extras.signup || Boolean(extras.exchange),
    hasSignup: extras.signup,
    hasExchange: Boolean(extras.exchange),
  };
}

/** The host's name on the email: "Hosted by", or the sender's own name. */
export async function senderName(event: Pick<EventDetails, "hosted_by" | "owner_id">, userId: string | null): Promise<string> {
  if (event.hosted_by) return event.hosted_by;
  const { data } = await supabaseAdmin
    .from("profiles")
    .select("full_name")
    .eq("id", userId ?? event.owner_id)
    .maybeSingle();
  return (data?.full_name as string | undefined)?.trim() || "Your host";
}

/**
 * Where a guest's reply to a send goes (content.replyTo): the addresses, and
 * the names for the email's last line. The sender's own address without a
 * choice. Empty when nobody gets replies.
 */
export async function sendReplies(
  event: Pick<EventDetails, "id" | "owner_id">,
  content: SendContent,
  sender: { id: string; email?: string | null },
): Promise<{ replyTo: string[]; replyNames: string[] | null }> {
  if (content.replyTo?.length === 0) return { replyTo: [], replyNames: [] };
  const hosts = content.replyTo ? (await getEventHosts(event)).map((h) => ({ id: h.userId, name: h.name })) : [];
  const ids = replyHostIds(content, sender.id, hosts.map((h) => h.id));
  const emails = await Promise.all(ids.map((id) => (id === sender.id && sender.email !== undefined ? sender.email : emailOf(id))));
  return { replyTo: emails.filter((e): e is string => Boolean(e)), replyNames: replyNames(content, sender.id, hosts) };
}

async function emailOf(userId: string | null): Promise<string | null> {
  if (!userId) return null;
  const { data } = await supabaseAdmin.auth.admin.getUserById(userId);
  return data.user?.email ?? null;
}

/** The event's gift lists and note, for the email. */
export function sendGifts(
  event: Pick<EventDetails, "gift_note">,
  registries: Pick<EventRegistry, "title" | "slug" | "look">[],
): SendGifts {
  return {
    titles: registries.map((r) => r.title),
    note: event.gift_note ?? null,
    kinds: registries.map((r) => r.look?.kind ?? ""),
    slugs: registries.map((r) => r.slug),
  };
}

async function giftsFor(event: EventDetails): Promise<SendGifts> {
  return sendGifts(event, await getEventRegistries(event.id));
}

/**
 * Logs one test email and says whether the account is still under its daily
 * limit (DAILY_TEST_EMAILS), which depends on its level. If the level can't
 * be read, it's basic. If the count fails (say the table doesn't exist yet,
 * 20261213222553_test_email_limit.sql), the test is allowed: one to someone
 * else's address is still held to the account's daily emails (sendTestEmail).
 */
export async function underTestLimit(userId: string): Promise<boolean> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const [{ count }, { data: level }] = await Promise.all([
    supabaseAdmin
      .from("test_email_sends")
      .select("user_id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("sent_at", since),
    supabaseAdmin.rpc("account_level", { p_user: userId }),
  ]);
  if ((count ?? 0) >= DAILY_TEST_EMAILS[level === "star" ? "star" : "basic"]) return false;
  // Only the last day counts, so older rows can go.
  await Promise.all([
    supabaseAdmin.from("test_email_sends").insert({ user_id: userId }),
    supabaseAdmin.from("test_email_sends").delete().eq("user_id", userId).lt("sent_at", since),
  ]);
  return true;
}

/**
 * The latest content a host chose for this kind of send, so a late guest gets
 * the same email. One from a co-host who could only change the guests they
 * added was for those guests, so only that co-host (`userId`) starts from it:
 * their words never reach the rest of the guest list.
 */
export async function latestSendContent(eventId: string, kind: SendKind, userId?: string): Promise<unknown | null> {
  const { data } = await supabaseAdmin
    .from("event_sends")
    .select("content")
    .eq("event_id", eventId)
    .eq("kind", kind)
    .eq("status", "sent")
    .eq("automatic", false)
    .or(`own_guests_only.eq.false${userId ? `,created_by.eq.${userId}` : ""}`)
    .order("sent_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.content ?? null;
}

export interface SendResult {
  /** Guests the send reached. */
  sent: number;
  emails: number;
  error: string | null;
  /** The guests whose email certainly didn't go because Resend refused it or a batch before it failed. */
  unsent?: string[];
}

/**
 * Emails one send to the guests it names, as it's saved, and records what
 * happened: on the guests (invited_at, save_the_date_at or reminded_at), in
 * event_send_guests, and on the send. `reserve` counts the emails against the
 * sender's daily allowance; the automatic reminder doesn't (see "Account
 * levels" in CLAUDE.md).
 */
async function runSend(
  event: EventDetails,
  send: Pick<SendRow, "id" | "kind" | "content" | "guest_ids" | "created_by">,
  { reserve = true, replyTo }: { reserve?: boolean; replyTo?: string | null } = {},
): Promise<SendResult> {
  const now = new Date();
  const picked = new Set(send.guest_ids);
  const all = withStopped(await getEventGuests(event.id), event);
  const audience = sendAudience(
    send.kind,
    all.filter((g) => picked.has(g.id)),
    now.getTime(),
    all,
  ).send;
  // One email per address. A guest with none, like a kid, is reached
  // through their family's addresses (src/lib/households.ts).
  const recipients = familyEmails(audience, all);
  if (recipients.length === 0) return { sent: 0, emails: 0, error: "There was no one to email." };

  const userId = send.created_by ?? event.owner_id;
  const reservation = reserve
    ? await reserveEmails(userId, send.kind === "reminder" ? "reminder" : "invitation", recipients.length)
    : null;
  if (reservation && reservation.granted === 0) return { sent: 0, emails: 0, error: noEmailsMessage(reservation) };

  const [exchange, signups, gifts, hostName] = await Promise.all([
    getGiftExchange(event.id),
    getSignupSheet(event.id),
    giftsFor(event),
    senderName(event, send.created_by),
  ]);
  const context = sendContextFor(event, {
    registries: gifts.titles.length,
    signup: Boolean(signups),
    exchange: exchange as GiftExchange | null,
  });
  const content = cleanSendContent(send.content, send.kind, context);
  const replies = await sendReplies(event, content, { id: userId, email: replyTo });
  const { sentTokens, emails, error, unsent } = await sendEventInvitations({
    event,
    exchange: exchange as GiftExchange | null,
    signupTitle: signups?.sheet.title ?? null,
    hostName,
    replyTo: replies.replyTo,
    guests: (reservation ? recipients.slice(0, reservation.granted) : recipients).map((r) => ({
      id: r.id,
      name: r.greeting,
      email: r.email,
      token: r.token,
      profile_id: r.profile_id,
      people: [r, ...r.covers.filter((c) => c.id !== r.id)].map((p) => ({ name: p.name, kid: p.is_kid })),
    })),
    send: { id: send.id, kind: send.kind, content, designUrl: designCardUrl(event), gifts, colors: eventEmailColors(event), replyNames: replies.replyNames },
  });
  if (reservation) await settleEmails(reservation, emails);

  const sentTokenSet = new Set(sentTokens);
  // Everyone an email that went was for: its guest, and the family it reached.
  const reached = [...new Set(recipients.filter((r) => sentTokenSet.has(r.token)).flatMap((r) => r.covers))];
  if (reached.length > 0) {
    const at = now.toISOString();
    const column =
      send.kind === "invitation" ? "invited_at" : send.kind === "save_the_date" ? "save_the_date_at" : "reminded_at";
    // A new email clears an old bounce. Resend's webhook says how this one went.
    await supabaseAdmin
      .from("event_guests")
      .update({ [column]: at, email_bounced_at: null })
      .eq("event_id", event.id)
      .in("id", reached.map((g) => g.id));
    const { error: historyError } = await supabaseAdmin
      .from("event_send_guests")
      .upsert(reached.map((g) => ({ send_id: send.id, guest_id: g.id, event_id: event.id, sent_at: at })));
    if (historyError) console.error("[sends] Failed to save who a send reached:", historyError.message);
    if (send.kind !== "reminder" && send.created_by) {
      track("event_invites_sent", { userId: send.created_by }, { count: reached.length });
    }
  }
  return {
    sent: reached.length,
    emails,
    error: error ?? partlySentMessage(reached.length, audience.length),
    unsent,
  };
}

/**
 * Delivers a waiting send if it's due: claims it, emails it and saves what
 * happened. Null when there's nothing to do: it isn't due yet, it was
 * undone, or another run already has it.
 */
export async function deliverSend(sendId: string, now: Date = new Date()): Promise<SendResult | null> {
  const { data: claimed } = await supabaseAdmin
    .from("event_sends")
    .update({ status: "sending", updated_at: now.toISOString() })
    .eq("id", sendId)
    .eq("status", "scheduled")
    .lte("send_at", now.toISOString())
    .select(SEND_COLUMNS)
    .maybeSingle();
  if (!claimed) return null;
  const send = claimed as SendRow;

  const { data: event } = await supabaseAdmin.from("events").select("*").eq("id", send.event_id).maybeSingle();
  let result: SendResult;
  if (!event) result = { sent: 0, emails: 0, error: "The event was deleted." };
  else if ((event as EventDetails).cancelled_at) result = { sent: 0, emails: 0, error: "The event was cancelled." };
  else {
    try {
      result = await runSend(event as EventDetails, send);
    } catch (err) {
      console.error("[sends] A send failed:", err);
      result = { sent: 0, emails: 0, error: "Some emails didn't send. Try again in a few minutes." };
    }
  }
  await supabaseAdmin
    .from("event_sends")
    .update({
      status: "sent",
      sent_at: new Date().toISOString(),
      sent_count: result.sent,
      email_count: result.emails,
      error: result.error,
      updated_at: new Date().toISOString(),
    })
    .eq("id", send.id);
  return result;
}

/**
 * Saves a send and delivers it at once, for the actions that send with no
 * wait: older app builds' Send invitations and Remind, and a guest's own
 * "Send invitation". It's in the Messages tab like any other.
 */
export async function sendRightAway(
  event: EventDetails,
  input: {
    kind: SendKind;
    content: unknown;
    guestIds: string[];
    userId: string;
    replyTo: string | null;
    /** The sender can only change the guests they added. */
    ownGuestsOnly?: boolean;
  },
): Promise<SendResult> {
  const now = new Date().toISOString();
  const { context } = await loadSendContext(event);
  const { data: row, error } = await supabaseAdmin
    .from("event_sends")
    .insert({
      event_id: event.id,
      kind: input.kind,
      status: "sending",
      content: openSendContent(input.content, input.kind, context),
      guest_ids: input.guestIds,
      send_at: now,
      created_by: input.userId,
      own_guests_only: input.ownGuestsOnly === true,
    })
    .select(SEND_COLUMNS)
    .single();
  if (error || !row) {
    console.error("[sends] Failed to save a send:", error?.message);
    return { sent: 0, emails: 0, error: "Something went wrong. Try again." };
  }
  const send = row as SendRow;
  let result: SendResult;
  try {
    result = await runSend(event, send, { replyTo: input.replyTo });
  } catch (err) {
    console.error("[sends] A send failed:", err);
    result = { sent: 0, emails: 0, error: "Some emails didn't send. Try again in a few minutes." };
  }
  await supabaseAdmin
    .from("event_sends")
    .update({
      status: "sent",
      sent_at: new Date().toISOString(),
      sent_count: result.sent,
      email_count: result.emails,
      error: result.error,
      updated_at: new Date().toISOString(),
    })
    .eq("id", send.id);
  return result;
}

/**
 * The automatic reminder before the reply-by date, as a send: saved in the
 * Messages tab as sent by Regibee, with the latest invitation's look. Its
 * emails count against no allowance. The caller sends the `unsent` ones again
 * later, so the tab doesn't ask the host to.
 */
export async function sendAutomaticReminder(
  event: EventDetails,
  guestIds: string[],
  replyTo: string | null,
): Promise<SendResult> {
  // With what the event has gained since, such as the reply-by date this reminder is for.
  const { context } = await loadSendContext(event);
  const content = openSendContent(reminderFromInvitation(await latestSendContent(event.id, "invitation")), "reminder", context);
  const now = new Date().toISOString();
  const { data: row, error } = await supabaseAdmin
    .from("event_sends")
    .insert({
      event_id: event.id,
      kind: "reminder",
      status: "sending",
      content,
      guest_ids: guestIds,
      send_at: now,
      automatic: true,
      created_by: null,
    })
    .select(SEND_COLUMNS)
    .single();
  if (error || !row) {
    console.error("[sends] Failed to save the automatic reminder:", error?.message);
    return { sent: 0, emails: 0, error: "Couldn't save the send." };
  }
  const send = row as SendRow;
  const result = await runSend(event, send, { reserve: false, replyTo });
  await supabaseAdmin
    .from("event_sends")
    .update({
      status: "sent",
      sent_at: new Date().toISOString(),
      sent_count: result.sent,
      email_count: result.emails,
      error: result.sent > 0 && !result.unsent?.length ? result.error : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", send.id);
  // A reminder that reached nobody isn't worth a line in the Messages tab.
  if (result.sent === 0) await supabaseAdmin.from("event_sends").delete().eq("id", send.id);
  return result;
}

/** Delivers every send that's due. The hourly cron job calls it. */
export async function processDueSends(now: Date = new Date()): Promise<{ sends: number; emails: number }> {
  const { data } = await supabaseAdmin
    .from("event_sends")
    .select("id")
    .eq("status", "scheduled")
    .lte("send_at", now.toISOString())
    .order("send_at")
    .limit(50);
  const totals = { sends: 0, emails: 0 };
  for (const { id } of (data || []) as { id: string }[]) {
    const result = await deliverSend(id, now);
    if (result) {
      totals.sends += 1;
      totals.emails += result.emails;
    }
  }
  return totals;
}

type HistoryRow = {
  send_id: string;
  guest_id: string;
  delivered_at: string | null;
  opened_at: string | null;
  bounced_at: string | null;
};

// Supabase's API returns at most this many rows for one request, so longer
// histories are read a page at a time.
const HISTORY_PAGE = 1000;

/**
 * Every guest's row for these sends, from event_send_guests. A few sends to
 * a big guest list pass the API's 1,000-row limit, so it reads pages, in
 * primary-key order so no row is skipped or read twice.
 */
async function sendHistory(sendIds: string[]): Promise<HistoryRow[]> {
  const rows: HistoryRow[] = [];
  for (let from = 0; ; from += HISTORY_PAGE) {
    const { data, error } = await supabaseAdmin
      .from("event_send_guests")
      .select("send_id, guest_id, delivered_at, opened_at, bounced_at")
      .in("send_id", sendIds)
      .order("send_id")
      .order("guest_id")
      .range(from, from + HISTORY_PAGE - 1);
    if (error) break;
    const page = (data || []) as HistoryRow[];
    rows.push(...page);
    if (page.length < HISTORY_PAGE) break;
  }
  return rows;
}

/**
 * The event's sends for the Messages tab, newest first, with how each one
 * went, and what this viewer can do with each (sendForViewer in
 * src/lib/event-sends.ts).
 */
export async function getEventSends(
  eventId: string,
  context: SendContext,
  viewer: { id: string; role: EventHostRole },
  limit = 30,
): Promise<EventSendSummary[]> {
  const { data } = await supabaseAdmin
    .from("event_sends")
    .select(SEND_COLUMNS)
    .eq("event_id", eventId)
    .order("created_at", { ascending: false })
    .limit(limit);
  const rows = ((data || []) as SendRow[]).filter((r) => isSendKind(r.kind));
  const sentIds = rows.filter((r) => r.status === "sent").map((r) => r.id);
  const counts = new Map<string, { delivered: number; opened: number; bounced: number }>();
  const results = new Map<string, NonNullable<EventSendSummary["results"]>>();
  if (sentIds.length > 0) {
    for (const row of await sendHistory(sentIds)) {
      const c = counts.get(row.send_id) ?? { delivered: 0, opened: 0, bounced: 0 };
      if (row.delivered_at) c.delivered++;
      if (row.opened_at) c.opened++;
      if (row.bounced_at) c.bounced++;
      counts.set(row.send_id, c);
      const byGuest = results.get(row.send_id) ?? {};
      byGuest[row.guest_id] = sendResult(row);
      results.set(row.send_id, byGuest);
    }
  }
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    status: r.status,
    content: cleanSendContent(r.content, r.kind, context) as SendContent,
    guestIds: r.guest_ids ?? [],
    sendAt: r.send_at,
    sentAt: r.sent_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    sentCount: r.sent_count,
    emailCount: r.email_count,
    error: r.error,
    automatic: r.automatic,
    ...sendForViewer(viewer, { createdBy: r.created_by, ownGuestsOnly: r.own_guests_only, status: r.status }),
    ...(counts.get(r.id) ?? { delivered: 0, opened: 0, bounced: 0 }),
    results: results.get(r.id) ?? {},
  }));
}

/** Reads one send of the event, or null. */
export async function getSend(eventId: string, sendId: string): Promise<SendRow | null> {
  const { data } = await supabaseAdmin
    .from("event_sends")
    .select(SEND_COLUMNS)
    .eq("event_id", eventId)
    .eq("id", sendId)
    .maybeSingle();
  return (data as SendRow | null) ?? null;
}

/** What the composer needs to know about the event: its choices, and what the email shows. */
export async function loadSendContext(event: EventDetails): Promise<{
  context: SendContext;
  gifts: SendGifts;
  exchange: GiftExchange | null;
  signupTitle: string | null;
}> {
  const [exchange, signups, gifts] = await Promise.all([
    getGiftExchange(event.id),
    getSignupSheet(event.id),
    giftsFor(event),
  ]);
  return {
    context: sendContextFor(event, { registries: gifts.titles.length, signup: Boolean(signups), exchange: exchange as GiftExchange | null }),
    gifts,
    exchange: exchange as GiftExchange | null,
    signupTitle: signups?.sheet.title ?? null,
  };
}
