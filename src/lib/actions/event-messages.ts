"use server";

import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/require-account";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { blockedWordsError } from "@/lib/content-filter";
import { getEventForManager } from "@/lib/events-server";
import { canEditEvent, canManageGuests, roleError } from "@/lib/event-host-roles";
import { planGuestMessage, sendGuestMessageNow, type MessageInput } from "@/lib/event-message-server";
import { deliverHeld, heldKind, heldState, holdEmail, undoHeld } from "@/lib/held-emails-server";
import { cleanUpdateEdit, showsOnInvitation } from "@/lib/event-updates";

// "Message guests" on an event (#100): the host writes to a group of guests
// by their answer (MESSAGE_AUDIENCES), or to one guest, by email. Replies go
// to the host. The message also shows on the invitation (#129), so guests the
// host texted the link to see it: for everyone with the link when it went to
// one of the wide groups, and otherwise only on the own links of the guests
// it's for (updateShowsTo). With nobody to email, it's only posted there.
//
// A host can also send to the guests with one tag (src/lib/guest-tags.ts),
// on top of the audience: "Family" who haven't said no. That message is
// emailed only. The invitation leaves it out, so it needs someone to email.

type Result<T = object> = ({ error: null } & T) | { error: string };

/** Someone who can manage every guest of this event, as the message actions need. */
async function requireMessenger(eventId: string) {
  const { user, error: authError } = await requireAccount();
  if (authError || !user) return { error: authError ?? "You need an account to do this." } as const;
  const found = await getEventForManager(eventId, user.id);
  if (!found) return { error: "That event wasn't found, or you can't manage it." } as const;
  // All the hosts share a few messages a day, so a co-host who can only add guests sends none.
  if (!canManageGuests(found.role)) return { error: roleError(found.role) } as const;
  return { error: null, user, event: found.event, role: found.role } as const;
}

/**
 * Someone who can send or undo this held email: a host who can manage guests
 * for a message, or one who can edit the event for a change notice.
 */
async function requireHeldSender(eventId: string, heldId: string) {
  const access = await requireMessenger(eventId);
  if (access.error !== null || canEditEvent(access.role)) return access;
  if ((await heldKind(eventId, heldId)) === "change") return { error: roleError(access.role) } as const;
  return access;
}

/**
 * Sends a message right away. The website and the app now ask first and hold
 * it for the undo wait (checkEventMessage, holdEventMessage). Older app
 * builds still call this.
 */
export async function sendEventMessage(eventId: string, input: MessageInput): Promise<Result<{ sent: number; posted: boolean }>> {
  const access = await requireMessenger(eventId);
  if (access.error !== null) return { error: access.error };
  return sendGuestMessageNow(access.event, { id: access.user.id, email: access.user.email ?? null }, input);
}

/**
 * Who a message would reach now, for the host's last look before it goes:
 * the names each email greets, one per email. It sends nothing.
 */
export async function checkEventMessage(
  eventId: string,
  input: MessageInput,
): Promise<Result<{ names: string[]; emails: number }>> {
  const access = await requireMessenger(eventId);
  if (access.error !== null) return { error: access.error };
  const plan = await planGuestMessage(access.event, input);
  if (plan.error !== null) return { error: plan.error };
  return { error: null, names: plan.recipients.map((r) => r.greeting), emails: plan.recipients.length };
}

/**
 * Saves a message to go once the undo wait is over (src/lib/held-emails-server.ts).
 * The page then calls deliverHeldEmail, or undoHeldEmail. Nothing is
 * emailed here.
 */
export async function holdEventMessage(
  eventId: string,
  input: MessageInput,
): Promise<Result<{ heldId: string; sendAt: string; emails: number }>> {
  const access = await requireMessenger(eventId);
  if (access.error !== null) return { error: access.error };
  if (access.event.cancelled_at) return { error: "This event is cancelled. Undo the cancellation first." };
  const plan = await planGuestMessage(access.event, input);
  if (plan.error !== null) return { error: plan.error };
  const held = await holdEmail(eventId, "message", plan.message, access.user.id);
  if (held.error !== null) return { error: held.error };
  return { error: null, heldId: held.heldId, sendAt: held.sendAt, emails: plan.recipients.length };
}

/**
 * Sends a held message or change notice now that its undo wait is over.
 * Says how it went, or `waiting` when it isn't due yet or another run is
 * sending it.
 */
export async function deliverHeldEmail(
  eventId: string,
  heldId: string,
): Promise<Result<{ sent: number; posted?: boolean; waiting?: boolean }>> {
  const access = await requireHeldSender(eventId, heldId);
  if (access.error !== null) return { error: access.error };
  const state = await heldState(eventId, heldId);
  if (state === "gone") return { error: "That was undone, or it already went. Look in Messages." };
  if (state === "sending") return { error: null, sent: 0, waiting: true };
  // The page waits on its own clock; allow it to run a little ahead.
  const result = await deliverHeld(heldId, new Date(Date.now() + 2000));
  if (!result) return { error: null, sent: 0, waiting: true };
  if (result.error !== null) return { error: result.error };
  return { error: null, sent: result.sent, posted: result.posted };
}

/** Stops a held message or change notice before it goes. */
export async function undoHeldEmail(eventId: string, heldId: string): Promise<Result> {
  const access = await requireHeldSender(eventId, heldId);
  if (access.error !== null) return { error: access.error };
  if (await undoHeld(eventId, heldId)) return { error: null };
  return { error: (await heldState(eventId, heldId)) === "sending" ? "It already went." : "It already went, or was undone." };
}

/**
 * The update a host may edit or delete: one of this event's, still posted,
 * that the invitation shows. Day-before reminders aren't on the invitation,
 * so there's nothing of theirs to change.
 */
async function updateForHost(eventId: string, messageId: string) {
  const { user, error: authError } = await requireAccount();
  if (authError || !user) return { error: authError ?? "You need an account to do this." } as const;
  const found = await getEventForManager(eventId, user.id);
  if (!found) return { error: "That event wasn't found, or you can't manage it." } as const;
  if (!canManageGuests(found.role)) return { error: roleError(found.role) } as const;
  const { data } = await supabaseAdmin
    .from("event_messages")
    .select("id, kind, body, tag_name")
    .eq("id", messageId)
    .eq("event_id", eventId)
    .is("removed_at", null)
    .maybeSingle();
  const update = data as { id: string; kind: "message" | "change" | "reminder"; body: string | null; tag_name: string | null } | null;
  if (!update || !showsOnInvitation(update)) return { error: "That update isn't on the invitation anymore." } as const;
  return { error: null, event: found.event, kind: update.kind as "message" | "change" } as const;
}

/**
 * Changes the words of an update on the invitation: a message's subject and
 * body, or the line about a new date, time or place. Emails already sent stay
 * as they were, and nobody is emailed again.
 */
export async function editEventUpdate(
  eventId: string,
  messageId: string,
  input: { subject?: string; body: string },
): Promise<Result> {
  const access = await updateForHost(eventId, messageId);
  if (access.error !== null) return { error: access.error };
  const edit = cleanUpdateEdit(access.kind, input ?? { body: "" });
  if (edit.error !== null) return { error: edit.error };
  const refusedWord = blockedWordsError([edit.fields.subject, edit.fields.body]);
  if (refusedWord) return { error: refusedWord };
  const { error } = await supabaseAdmin
    .from("event_messages")
    .update({ ...edit.fields, edited_at: new Date().toISOString() })
    .eq("id", messageId)
    .eq("event_id", eventId);
  if (error) {
    console.error("[event-messages] Failed to edit an update:", error);
    return { error: "That didn't save. Try again." };
  }
  revalidatePath(`/dashboard/events/${eventId}`);
  revalidatePath(`/e/${access.event.slug}`);
  return { error: null };
}

/**
 * Takes an update off the invitation and the host's page. The row stays,
 * marked removed, so it still counts toward the day's messages.
 */
export async function deleteEventUpdate(eventId: string, messageId: string): Promise<Result> {
  const access = await updateForHost(eventId, messageId);
  if (access.error !== null) return { error: access.error };
  const { error } = await supabaseAdmin
    .from("event_messages")
    .update({ removed_at: new Date().toISOString() })
    .eq("id", messageId)
    .eq("event_id", eventId);
  if (error) {
    console.error("[event-messages] Failed to delete an update:", error);
    return { error: "That wasn't deleted. Try again." };
  }
  revalidatePath(`/dashboard/events/${eventId}`);
  revalidatePath(`/e/${access.event.slug}`);
  return { error: null };
}
