// Server-only: the daily jobs for events. Vercel Cron calls
// /api/cron/event-reminders once a day (vercel.json). They send:
//
// - the reminder the day before, or as many days as the host picked, to guests going or maybe, and to ones who
//   haven't replied while RSVPs are open (dayBeforeAsks)
// - one RSVP reminder, 3 days before the reply-by date or as many as the host
//   picked, to invited guests who haven't replied, unless the host turned it off
// - a gift exchange reminder to each Secret Santa before the event
//
// Each is sent once per date: a *_for column holds the date it was sent for,
// so moving the date sends another. These emails count against no allowance,
// like the other daily emails (see "Account levels" in CLAUDE.md). A guest
// with no address of their own, like a kid, hears through their family
// (familyEmails in src/lib/event-updates.ts).
//
// The *_for column is set before the emails go, so two runs can't both send.
// When Resend refuses some of them, the guests who got nothing are saved in
// event_reminder_retries, and the hourly job sends theirs later
// (processReminderRetries).

import { isSuspended, withoutSuspended } from "@/lib/suspensions-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getGiftExchange, getSignupSheet } from "@/lib/events-server";
import { dayBeforeReminderEmail, sendDayBeforeReminders } from "@/lib/email";
import { keepDesignPicture, keepSentEmails } from "@/lib/sent-emails-server";
import { sendAutomaticReminder } from "@/lib/event-sends-server";
import { sendExchangeAssignments } from "@/lib/event-email";
import { dayBeforeSubject, emailedGuestIds, familyEmails } from "@/lib/event-updates";
import { MAX_DAY_BEFORE_DAYS, MAX_RSVP_REMINDER_DAYS, addDays, dateIn, dayBeforeReminderDate, daysBetween, isDaysBefore, rsvpReminderDays } from "@/lib/event-updates";
import { daysUntil, retryStillUseful, type ReminderKind } from "@/lib/event-reminder-retries";
import { RECENT_REMINDER_DAYS, dayBeforeAsks, dayBeforeReply, getsDayBefore, skippedIds } from "@/lib/message-timeline";
import { claimsByGuest, describeClaim } from "@/lib/signups";
import type { EventDetails, EventGuest, GiftExchange } from "@/lib/events";
import { designCardUrl } from "@/lib/share-links-server";
import { emailName } from "@/lib/shown-hosts";

export interface ReminderJobResult {
  /** Events that got a reminder. */
  events: number;
  /** Emails sent. */
  emails: number;
}

const NONE: ReminderJobResult = { events: 0, emails: 0 };

function add(total: ReminderJobResult, one: ReminderJobResult) {
  total.events += one.events;
  total.emails += one.emails;
}

/** Saves the guests a reminder didn't reach, for the hourly job to try again. */
async function saveRetry(eventId: string, kind: ReminderKind, forDate: string | null, guestIds: string[]) {
  if (guestIds.length === 0 || !forDate) return;
  const { error } = await supabaseAdmin
    .from("event_reminder_retries")
    .upsert({ event_id: eventId, kind, for_date: forDate, guest_ids: guestIds });
  if (error) console.error("[reminders] Couldn't save a reminder to retry:", error.message);
}

export async function processEventReminders(now: Date = new Date()): Promise<ReminderJobResult> {
  // Each event picks its own day, checked below. A day either side is for time zones.
  const from = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const to = new Date(now.getTime() + (MAX_DAY_BEFORE_DAYS + 1) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { data } = await supabaseAdmin
    .from("events")
    .select("*")
    .is("cancelled_at", null)
    .eq("remind_day_before", true)
    .gte("event_date", from)
    .lte("event_date", to);
  // Nothing goes out in a suspended host's name (see "Support actions" in
  // .claude/rules/support-view.md).
  const due = await withoutSuspended(
    ((data || []) as (EventDetails & { reminded_for: string | null })[]).filter(
      (event) => {
        const today = dateIn(event.time_zone, now);
        return dayBeforeReminderDate(event, null, today) === today;
      },
    ),
    (event) => event.owner_id,
  );

  const result: ReminderJobResult = { events: 0, emails: 0 };
  for (const event of due) {
    // A mailed gift exchange has no get-together to remind anyone about.
    const exchange = await getGiftExchange(event.id);
    if (exchange?.mailed) continue;

    // Claim the reminder first, so two runs can't both send it.
    const { data: claimed } = await supabaseAdmin
      .from("events")
      .update({ reminded_for: event.event_date })
      .eq("id", event.id)
      .or(`reminded_for.is.null,reminded_for.neq.${event.event_date}`)
      .select("id");
    if (!claimed || claimed.length === 0) continue;
    add(result, await remindDayBefore(event, now));
  }
  return result;
}

/** Sends one event's day-before reminder: to everyone due one, or only to the guests in `only` on a retry. */
async function remindDayBefore(event: EventDetails, now: Date, only?: Set<string>): Promise<ReminderJobResult> {
  const { data: guestRows } = await supabaseAdmin
    .from("event_guests")
    .select(
      "id, name, email, token, profile_id, household_id, unnamed, rsvp_status, party_size, invited_at, first_opened_at, save_the_date_at, invite_method",
    )
    .eq("event_id", event.id)
    .not("rsvp_status", "in", "(requested,declined)");
  const all = (guestRows || []) as Pick<
    EventGuest,
    | "id"
    | "name"
    | "email"
    | "token"
    | "profile_id"
    | "household_id"
    | "unnamed"
    | "rsvp_status"
    | "party_size"
    | "invited_at"
    | "first_opened_at"
    | "save_the_date_at"
    | "invite_method"
  >[];
  // Everyone due one (getsDayBefore), a kid with no address through their family (src/lib/households.ts),
  // but for the emails the host turned off. The Messages tab shows the same list (automaticGuests).
  const today = dateIn(event.time_zone, now);
  const days = daysBetween(today, event.event_date!);
  const asks = dayBeforeAsks(event, today);
  const skip = new Set(skippedIds("day_before", event));
  const due = familyEmails(
    all.filter((g) => getsDayBefore(g, asks)),
    all,
  ).filter((g) => !skip.has(g.id) && (!only || only.has(g.id)));
  if (due.length === 0) return NONE;

  const [sheet, hostName, owner] = await Promise.all([
    getSignupSheet(event.id),
    hostNameOf(event),
    supabaseAdmin.auth.admin.getUserById(event.owner_id),
  ]);
  const claims = sheet ? claimsByGuest(sheet) : new Map();
  const reminded = (g: (typeof due)[number]) => ({
    name: g.greeting,
    email: g.email,
    token: g.token,
    profile_id: g.profile_id,
    reply: dayBeforeReply(g.id, g.covers),
    signups: g.covers.flatMap((c) => (claims.get(c.id) ?? []).map(describeClaim)),
  });
  const { sent, to, unsent } = await sendDayBeforeReminders({
    event,
    days,
    hostName,
    replyTo: owner.data.user?.email ?? null,
    guests: due.map(reminded),
  });
  const missed = new Set(unsent);
  await saveRetry(event.id, "day_before", event.event_date, due.filter((g) => missed.has(g.email)).map((g) => g.id));
  if (sent === 0) return NONE;
  // An address that bounced too often is skipped wherever it is in the list,
  // so this goes by who the email went to, not by the first ones.
  const emailed = new Set(to);
  const reached = due.filter((g) => emailed.has(g.email));
  // It asks them to reply, so it counts as a reminder to them.
  const asked = [...new Set(reached.flatMap((g) => g.covers.filter((c) => c.rsvp_status === "pending").map((c) => c.id)))];
  if (asked.length > 0) {
    await supabaseAdmin.from("event_guests").update({ reminded_at: new Date().toISOString() }).in("id", asked);
  }
  const { data: saved } = await supabaseAdmin.from("event_messages").insert({
    event_id: event.id,
    sent_by: null,
    kind: "reminder",
    audience: asks ? "not_declined" : "going_maybe",
    subject: dayBeforeSubject(event.title, days).slice(0, 150),
    recipients: sent,
    guest_ids: emailedGuestIds(reached, reached.length),
  }).select("id").single();
  if (saved) {
    await keepSentEmails(
      { messageId: saved.id as string },
      { subject: dayBeforeSubject(event.title, days), from: `${hostName} via Regibee` },
      async () => {
        const designUrl = event.image_url ? null : await keepDesignPicture(event.id, designCardUrl(event));
        return reached.map((g) => ({
          html: dayBeforeReminderEmail(event, days, hostName, reminded(g), { designUrl }).html,
          guestIds: [g.id, ...g.covers.map((c) => c.id)],
          greeting: null,
        }));
      },
    );
  }
  return { events: 1, emails: sent };
}

async function hostNameOf(event: EventDetails): Promise<string> {
  const named = emailName(event);
  if (named) return named;
  const { data } = await supabaseAdmin.from("profiles").select("full_name").eq("id", event.owner_id).single();
  return data?.full_name?.trim() || "Your host";
}

/** A host's manual reminder within this long means the automatic one skips that guest. */
const RECENT_REMINDER_MS = RECENT_REMINDER_DAYS * 24 * 60 * 60 * 1000;

/**
 * One reminder, rsvpReminderDays before the reply-by date, to the invited
 * guests who haven't replied. The same email as the host's Remind button.
 */
export async function processRsvpReminders(now: Date = new Date()): Promise<ReminderJobResult> {
  const today = now.toISOString().slice(0, 10);
  const { data } = await supabaseAdmin
    .from("events")
    .select("*")
    .is("cancelled_at", null)
    .eq("auto_rsvp_reminder", true)
    // Each event picks its own day, checked below. A day either side is for time zones.
    .gte("rsvp_by", today)
    .lte("rsvp_by", addDays(today, MAX_RSVP_REMINDER_DAYS + 1));
  const due = await withoutSuspended(
    ((data || []) as (EventDetails & { rsvp_reminded_for: string | null })[]).filter(
      (event) =>
        isDaysBefore(event.rsvp_by, rsvpReminderDays(event), event.time_zone, now) && event.rsvp_reminded_for !== event.rsvp_by,
    ),
    (event) => event.owner_id,
  );

  const result: ReminderJobResult = { events: 0, emails: 0 };
  for (const event of due) {
    const { data: claimed } = await supabaseAdmin
      .from("events")
      .update({ rsvp_reminded_for: event.rsvp_by })
      .eq("id", event.id)
      .or(`rsvp_reminded_for.is.null,rsvp_reminded_for.neq.${event.rsvp_by}`)
      .select("id");
    if (!claimed || claimed.length === 0) continue;
    add(result, await remindToReply(event, now));
  }
  return result;
}

/** Sends one event's RSVP reminder: to everyone due one, or only to the guests in `only` on a retry. */
async function remindToReply(event: EventDetails, now: Date, only?: Set<string>): Promise<ReminderJobResult> {
  const { data: guestRows } = await supabaseAdmin
    .from("event_guests")
    .select("id, reminded_at")
    .eq("event_id", event.id)
    .eq("rsvp_status", "pending")
    .is("invite_method", null)
    .not("invited_at", "is", null)
    .not("email", "is", null);
  // The guests the host left out. The Messages tab shows the same list (automaticGuests).
  const skip = new Set(skippedIds("reply_reminder", event));
  const guests = ((guestRows || []) as { id: string; reminded_at: string | null }[]).filter(
    (g) =>
      !skip.has(g.id) &&
      (!only || only.has(g.id)) &&
      (!g.reminded_at || now.getTime() - Date.parse(g.reminded_at) >= RECENT_REMINDER_MS),
  );
  if (guests.length === 0) return NONE;

  // Sent as a send, so it's in the host's Messages tab with the rest
  // (src/lib/event-sends-server.ts).
  const owner = await supabaseAdmin.auth.admin.getUserById(event.owner_id);
  const sent = await sendAutomaticReminder(
    event,
    guests.map((g) => g.id),
    owner.data.user?.email ?? null,
  );
  await saveRetry(event.id, "rsvp", event.rsvp_by, sent.unsent ?? []);
  return sent.sent > 0 ? { events: 1, emails: sent.emails } : NONE;
}

/** Days before the event each Secret Santa is reminded: more when gifts are mailed. */
export function exchangeReminderDays(mailed: boolean): number {
  return mailed ? 7 : 3;
}

/**
 * Reminds each Secret Santa to get their gift, a few days before the event,
 * with their person's latest wishlist. Once per event date.
 */
export async function processExchangeReminders(now: Date = new Date()): Promise<ReminderJobResult> {
  const today = now.toISOString().slice(0, 10);
  const { data } = await supabaseAdmin
    .from("events")
    .select("*")
    .is("cancelled_at", null)
    .gte("event_date", addDays(today, 1))
    .lte("event_date", addDays(today, 9));
  const result: ReminderJobResult = { events: 0, emails: 0 };
  const events = await withoutSuspended(
    (data || []) as (EventDetails & { exchange_reminded_for: string | null })[],
    (event) => event.owner_id,
  );
  for (const event of events) {
    if (event.exchange_reminded_for === event.event_date) continue;
    const exchange = await drawnExchange(event.id);
    if (!exchange || !isDaysBefore(event.event_date, exchangeReminderDays(exchange.mailed), event.time_zone, now)) continue;

    const { data: claimed } = await supabaseAdmin
      .from("events")
      .update({ exchange_reminded_for: event.event_date })
      .eq("id", event.id)
      .or(`exchange_reminded_for.is.null,exchange_reminded_for.neq.${event.event_date}`)
      .select("id");
    if (!claimed || claimed.length === 0) continue;
    add(result, await remindSecretSantas(event, exchange, now));
  }
  return result;
}

/** The event's gift exchange once names are drawn. Null when everyone gives everyone. */
async function drawnExchange(eventId: string): Promise<GiftExchange | null> {
  const exchange = (await getGiftExchange(eventId)) as GiftExchange | null;
  return exchange?.drawn_at && exchange.kind !== "everyone" ? exchange : null;
}

/** Sends one event's Secret Santa reminder: to every giver, or only to the guests in `only` on a retry. */
async function remindSecretSantas(
  event: EventDetails,
  exchange: GiftExchange,
  now: Date,
  only?: Set<string>,
): Promise<ReminderJobResult> {
  const { data: guestRows } = await supabaseAdmin
    .from("event_guests")
    .select("*")
    .eq("event_id", event.id)
    .eq("in_exchange", true);
  const guests = (guestRows || []) as EventGuest[];
  const byId = new Map(guests.map((g) => [g.id, g]));
  const pairs = guests
    .filter((g) => g.email && g.giftee_id && byId.has(g.giftee_id) && (!only || only.has(g.id)))
    .map((g) => ({ giver: g as EventGuest & { email: string }, giftee: byId.get(g.giftee_id!)! }));
  if (pairs.length === 0) return NONE;

  const [hostName, owner] = await Promise.all([hostNameOf(event), supabaseAdmin.auth.admin.getUserById(event.owner_id)]);
  const { sent, unsent } = await sendExchangeAssignments({
    event,
    exchange,
    hostName,
    replyTo: owner.data.user?.email ?? null,
    redraw: false,
    reason: "reminder",
    daysLeft: daysUntil(event.event_date!, event.time_zone, now),
    pairs,
  });
  await saveRetry(event.id, "exchange", event.event_date, unsent);
  return sent > 0 ? { events: 1, emails: sent } : NONE;
}

/**
 * Sends the reminders Resend refused earlier, while they're still useful
 * (retryStillUseful). The hourly job calls it. It deletes each row before
 * sending, so two runs can't both send it. If Resend refuses again, the row
 * goes back for the next hour. Resend's daily limit resets at midnight UTC.
 */
export async function processReminderRetries(now: Date = new Date()): Promise<ReminderJobResult> {
  const result: ReminderJobResult = { events: 0, emails: 0 };
  const { data, error } = await supabaseAdmin
    .from("event_reminder_retries")
    .select("event_id, kind, for_date")
    .order("created_at")
    .limit(50);
  if (error) {
    console.error("[reminders] Couldn't read the reminders to retry:", error.message);
    return result;
  }
  for (const row of data as { event_id: string; kind: ReminderKind; for_date: string }[]) {
    try {
      const { data: claimed } = await supabaseAdmin
        .from("event_reminder_retries")
        .delete()
        .match({ event_id: row.event_id, kind: row.kind, for_date: row.for_date })
        .select("guest_ids")
        .maybeSingle();
      if (!claimed) continue;
      const { data: found } = await supabaseAdmin.from("events").select("*").eq("id", row.event_id).maybeSingle();
      const event = found as EventDetails | null;
      if (!event || !retryStillUseful(row.kind, row.for_date, event, now)) continue;
      if (await isSuspended(event.owner_id)) continue;

      const only = new Set(claimed.guest_ids as string[]);
      if (row.kind === "day_before") {
        add(result, await remindDayBefore(event, now, only));
      } else if (row.kind === "rsvp") {
        add(result, await remindToReply(event, now, only));
      } else {
        const exchange = await drawnExchange(event.id);
        if (exchange) add(result, await remindSecretSantas(event, exchange, now, only));
      }
    } catch (err) {
      console.error("[reminders] Failed to retry a reminder:", err);
    }
  }
  return result;
}

