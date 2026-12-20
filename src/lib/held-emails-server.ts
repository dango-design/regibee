// A host's message to guests, or their email about a new date, time or place,
// waits SEND_UNDO_SECONDS after they confirm it, so they can undo it, as an
// invitation does (src/lib/event-sends.ts). The wait is a row in
// held_guest_emails (20261217224027_held_guest_emails.sql). The page sends it
// when the wait is over (deliverHeldEmail in src/lib/actions/event-messages.ts),
// and the hourly job sends anything left waiting because the page closed
// (processDueHeldEmails, from /api/cron/gift-holds). Undo deletes the row.

import { anySuspended } from "@/lib/suspensions-server";
import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getEventForManager } from "@/lib/events-server";
import { canEditEvent, canManageGuests } from "@/lib/event-host-roles";
import { SEND_UNDO_SECONDS } from "@/lib/send-undo";
import { sendGuestMessageNow, type MessageInput } from "@/lib/event-message-server";
import { sendChangeNotice } from "@/lib/event-change-server";
import { changedParts, isChangeAudience, readWhenAndWhere } from "@/lib/event-updates";
import type { EventDetails } from "@/lib/events";

export type HeldKind = "message" | "change";

/** What a held email holds: a message's input, or a change's old details and audience. */
export type HeldInput = MessageInput | { before: unknown; audience: unknown };

/** How a held email went: as sendEventMessage and sendEventChange answer. */
export type HeldResult = { error: null; sent: number; posted?: boolean } | { error: string };

interface HeldRow {
  id: string;
  event_id: string;
  kind: HeldKind;
  input: HeldInput;
  created_by: string;
}

/** Saves an email to go after the undo wait. Says its id and when it goes. */
export async function holdEmail(
  eventId: string,
  kind: HeldKind,
  input: HeldInput,
  userId: string,
): Promise<{ error: null; heldId: string; sendAt: string } | { error: string }> {
  const sendAt = new Date(Date.now() + SEND_UNDO_SECONDS * 1000).toISOString();
  const { data, error } = await supabaseAdmin
    .from("held_guest_emails")
    .insert({ event_id: eventId, kind, input, send_at: sendAt, created_by: userId })
    .select("id")
    .single();
  if (error || !data) {
    console.error("[held-emails] Failed to hold an email:", error);
    return { error: "It wasn't sent. Try again." };
  }
  return { error: null, heldId: data.id as string, sendAt };
}

async function accountEmail(userId: string): Promise<string | null> {
  const { data } = await supabaseAdmin.auth.admin.getUserById(userId);
  return data.user?.email ?? null;
}

async function runHeld(row: HeldRow): Promise<HeldResult> {
  const { data } = await supabaseAdmin.from("events").select("*").eq("id", row.event_id).maybeSingle();
  const event = data as EventDetails | null;
  if (!event) return { error: "The event was deleted." };
  if (event.cancelled_at) return { error: "The event was cancelled, so nothing was sent." };
  // Nothing goes out in a suspended account's name (see "Support actions" in
  // .claude/rules/support-view.md).
  if (await anySuspended([event.owner_id, row.created_by])) return { error: "This account is suspended." };
  // Whoever wrote it must still be able to send it: a message takes a host who
  // can manage guests, and a change notice one who can edit the event.
  const access = await getEventForManager(event.id, row.created_by);
  const allowed = row.kind === "message" ? canManageGuests : canEditEvent;
  if (!access || !allowed(access.role)) return { error: "You can't send to this event's guests anymore." };
  const sender = { id: row.created_by, email: await accountEmail(row.created_by) };

  if (row.kind === "message") return sendGuestMessageNow(event, sender, row.input as MessageInput);

  const input = row.input as { before: unknown; audience: unknown };
  const before = readWhenAndWhere(input.before);
  if (!before || !isChangeAudience(input.audience)) return { error: "That didn't come through. Try again." };
  const parts = changedParts(before, event);
  if (parts.length === 0) return { error: "The date, time and place are the same as before, so nothing was sent." };
  const result = await sendChangeNotice({ ...event, ...before }, event, parts, sender, input.audience, "refuse");
  revalidatePath("/dashboard/events");
  revalidatePath(`/dashboard/events/${event.id}`);
  revalidatePath(`/e/${event.slug}`);
  return result;
}

/**
 * Sends a held email if it's due by `now`, and deletes its row. Null when
 * it isn't due, was undone or something else already claimed it.
 */
export async function deliverHeld(heldId: string, now: Date = new Date()): Promise<HeldResult | null> {
  const { data: claimed } = await supabaseAdmin
    .from("held_guest_emails")
    .update({ status: "sending" })
    .eq("id", heldId)
    .eq("status", "waiting")
    .lte("send_at", now.toISOString())
    .select("id, event_id, kind, input, created_by")
    .maybeSingle();
  if (!claimed) return null;
  let result: HeldResult;
  try {
    result = await runHeld(claimed as HeldRow);
  } catch (err) {
    console.error("[held-emails] A held email failed:", err);
    result = { error: "Something went wrong. Look in Messages before you send it again." };
  }
  await supabaseAdmin.from("held_guest_emails").delete().eq("id", heldId);
  if (result.error !== null) console.warn(`[held-emails] A held ${claimed.kind} didn't go: ${result.error}`);
  return result;
}

/** The state of a held email of this event: still waiting, being sent, or gone (sent or undone). */
export async function heldState(eventId: string, heldId: string): Promise<"waiting" | "sending" | "gone"> {
  const { data } = await supabaseAdmin
    .from("held_guest_emails")
    .select("status")
    .eq("id", heldId)
    .eq("event_id", eventId)
    .maybeSingle();
  return (data?.status as "waiting" | "sending" | undefined) ?? "gone";
}

/** What kind of email is held, or null once it's gone. */
export async function heldKind(eventId: string, heldId: string): Promise<HeldKind | null> {
  const { data } = await supabaseAdmin
    .from("held_guest_emails")
    .select("kind")
    .eq("id", heldId)
    .eq("event_id", eventId)
    .maybeSingle();
  return (data?.kind as HeldKind | undefined) ?? null;
}

/** Deletes a held email that hasn't started going. Says whether it did. */
export async function undoHeld(eventId: string, heldId: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("held_guest_emails")
    .delete()
    .eq("id", heldId)
    .eq("event_id", eventId)
    .eq("status", "waiting")
    .select("id");
  return (data?.length ?? 0) > 0;
}

/**
 * Sends every held email that's due, for the hourly job: the page that held
 * it closed during the wait. Rows stuck in 'sending' for a day, from a run
 * that stopped partway, are deleted without sending again.
 */
export async function processDueHeldEmails(now: Date = new Date()): Promise<{ sent: number }> {
  const { data } = await supabaseAdmin
    .from("held_guest_emails")
    .select("id")
    .eq("status", "waiting")
    .lte("send_at", now.toISOString())
    .order("send_at")
    .limit(50);
  let sent = 0;
  for (const { id } of (data || []) as { id: string }[]) {
    if (await deliverHeld(id, now)) sent += 1;
  }
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  await supabaseAdmin.from("held_guest_emails").delete().eq("status", "sending").lt("send_at", dayAgo);
  return { sent };
}
