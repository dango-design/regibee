"use server";

import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/require-account";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getEventForManager, getEventGuests } from "@/lib/events-server";
import { VIEW_ONLY_ERROR } from "@/lib/event-host-roles";
import { sendGuestMessage } from "@/lib/email";
import { noEmailsMessage, reserveEmails, settleEmails } from "@/lib/email-budget";
import { notEnoughLeftMessage } from "@/lib/account-levels";
import { getEventTags, withTagIds } from "@/lib/guest-tags-server";
import { guestsForMessage } from "@/lib/guest-tags";
import {
  MAX_MESSAGES_PER_DAY,
  MAX_MESSAGE_BODY_LENGTH,
  MAX_MESSAGE_SUBJECT_LENGTH,
  cleanUpdateEdit,
  isMessageAudience,
  messageRecipients,
  showsOnInvitation,
  type MessageAudience,
} from "@/lib/event-updates";

// "Message guests" on an event (#100): the host writes to everyone going, or
// a wider group, by email. Replies go to the host. The message also shows on
// the invitation for anyone with its link (#129), so guests the host texted
// the link to see it. With nobody to email, it's only posted there.
//
// A host can also send to the guests with one tag (src/lib/guest-tags.ts),
// on top of the audience: "Family" who haven't said no. That message is
// emailed only. The invitation, which anyone with the link sees, leaves it
// out, so it needs someone to email.

type Result<T = object> = ({ error: null } & T) | { error: string };

export async function sendEventMessage(
  eventId: string,
  input: { audience: MessageAudience; subject: string; body: string; tagId?: string | null },
): Promise<Result<{ sent: number; posted: boolean }>> {
  const { user, error: authError } = await requireAccount();
  if (authError || !user) return { error: authError ?? "You need an account to do this." };
  const found = await getEventForManager(eventId, user.id);
  if (!found) return { error: "That event wasn't found, or you can't manage it." };
  if (!found.canEdit) return { error: VIEW_ONLY_ERROR };
  const { event } = found;

  if (!isMessageAudience(input.audience)) return { error: "Choose who gets it." };
  const subject = input.subject.trim().slice(0, MAX_MESSAGE_SUBJECT_LENGTH);
  const body = input.body.trim().slice(0, MAX_MESSAGE_BODY_LENGTH);
  if (!subject) return { error: "Add a subject." };
  if (!body) return { error: "Write your message." };

  // A host can write a few times a day, so a message can't turn into a flood.
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await supabaseAdmin
    .from("event_messages")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId)
    .eq("kind", "message")
    .gte("created_at", since);
  if ((count ?? 0) >= MAX_MESSAGES_PER_DAY) {
    return { error: `You can send ${MAX_MESSAGES_PER_DAY} messages a day. Try again tomorrow.` };
  }

  // With a tag, only the guests who have it, then the audience among them.
  const tagId = typeof input.tagId === "string" && input.tagId ? input.tagId : null;
  const [guests, guestTags] = await Promise.all([getEventGuests(eventId), tagId ? getEventTags(eventId) : null]);
  const tag = tagId ? guestTags?.tags.find((t) => t.id === tagId) : null;
  if (tagId && !tag) return { error: "That tag wasn't found. Choose another." };
  const recipients = messageRecipients(
    guestsForMessage(guestTags ? withTagIds(guests, guestTags.byGuest) : guests, tag?.id),
    input.audience,
  );
  if (tag && recipients.length === 0) {
    return { error: `Nobody tagged ${tag.name} in that group has an email address.` };
  }

  let sent = 0;
  let error: string | null = null;
  if (recipients.length > 0) {
    // Everyone chosen gets it, or nobody does, within today's email limit.
    const reservation = await reserveEmails(user.id, "message", recipients.length, { allOrNothing: true });
    if (reservation.granted === 0) {
      return {
        error: reservation.failed
          ? noEmailsMessage(reservation)
          : notEnoughLeftMessage(recipients.length, reservation.left, "message"),
      };
    }
    const { data: profile } = await supabaseAdmin.from("profiles").select("full_name").eq("id", user.id).single();
    const hostName = event.hosted_by || profile?.full_name?.trim() || "Your host";
    ({ sent, error } = await sendGuestMessage({
      event,
      hostName,
      replyTo: user.email ?? null,
      subject,
      body,
      guests: recipients,
    }));
    await settleEmails(reservation, sent);
    // Nothing went out, so the host tries again rather than posting it twice.
    if (sent === 0) return { error: error ?? "Your message wasn't sent. Try again." };
  }

  const { error: saveError } = await supabaseAdmin.from("event_messages").insert({
    event_id: eventId,
    sent_by: user.id,
    kind: "message",
    audience: input.audience,
    subject,
    body,
    recipients: sent,
    tag_name: tag?.name ?? null,
  });
  if (saveError) {
    console.error("[event-messages] Failed to save a message:", saveError);
    // Emailed but not posted: say so, without inviting a second send.
    if (sent > 0) {
      return { error: tag ? `Emailed to ${sent}, but it couldn't be saved.` : `Emailed to ${sent}, but it couldn't be posted on the invitation.` };
    }
    return { error: "Your message wasn't posted. Try again." };
  }
  revalidatePath(`/dashboard/events/${eventId}`);
  if (!tag) revalidatePath(`/e/${event.slug}`);
  if (error) return { error: `${error} ${sent} sent.` };
  return { error: null, sent, posted: !tag };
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
  if (!found.canEdit) return { error: VIEW_ONLY_ERROR } as const;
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
  const { error } = await supabaseAdmin
    .from("event_messages")
    .update(edit.fields)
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
