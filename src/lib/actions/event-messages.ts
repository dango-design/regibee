"use server";

import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/require-account";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getEventForManager, getEventGuests } from "@/lib/events-server";
import { canManageGuests, roleError } from "@/lib/event-host-roles";
import { sendGuestMessage } from "@/lib/email";
import { noEmailsMessage, reserveEmails, settleEmails } from "@/lib/email-budget";
import { notEnoughLeftMessage } from "@/lib/account-levels";
import { getEventTags, withTagIds } from "@/lib/guest-tags-server";
import { guestsForMessage } from "@/lib/guest-tags";
import { withStopped } from "@/lib/email-bounces";
import {
  MAX_MESSAGES_PER_DAY,
  MAX_MESSAGE_BODY_LENGTH,
  MAX_MESSAGE_SUBJECT_LENGTH,
  cleanUpdateEdit,
  emailedGuestIds,
  isMessageAudience,
  messageRecipients,
  postsForEveryone,
  showsOnInvitation,
  familyEmails,
  type FamilyEmail,
  type MessageAudience,
  type StoredAudience,
} from "@/lib/event-updates";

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

export async function sendEventMessage(
  eventId: string,
  input: {
    audience: MessageAudience;
    subject: string;
    body: string;
    /** To one guest instead of an audience. The audience and tag are then ignored. */
    guestId?: string | null;
    /** Only the guests with this tag, then the audience among them. */
    tagId?: string | null;
  },
): Promise<Result<{ sent: number; posted: boolean }>> {
  const { user, error: authError } = await requireAccount();
  if (authError || !user) return { error: authError ?? "You need an account to do this." };
  const found = await getEventForManager(eventId, user.id);
  if (!found) return { error: "That event wasn't found, or you can't manage it." };
  // All the hosts share a few messages a day, so a co-host who can only add guests sends none.
  if (!canManageGuests(found.role)) return { error: roleError(found.role) };
  const { event } = found;

  const guestId = typeof input.guestId === "string" && input.guestId ? input.guestId : null;
  if (!guestId && !isMessageAudience(input.audience)) return { error: "Choose who gets it." };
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
  // A message to one guest ignores the tag.
  const tagId = !guestId && typeof input.tagId === "string" && input.tagId ? input.tagId : null;
  const [allGuests, guestTags] = await Promise.all([getEventGuests(eventId), tagId ? getEventTags(eventId) : null]);
  // Addresses that bounced too often aren't emailed (src/lib/email-bounces.ts).
  const guests = withStopped(allGuests, event);
  const tag = tagId ? guestTags?.tags.find((t) => t.id === tagId) : null;
  if (tagId && !tag) return { error: "That tag wasn't found. Choose another." };
  let recipients: FamilyEmail<(typeof guests)[number]>[];
  let audience: StoredAudience;
  if (guestId) {
    // One guest gets it by email, and it shows only on their own link.
    const guest = guests.find((g) => g.id === guestId);
    if (!guest) return { error: "That guest isn't on the list anymore." };
    // A guest with no address of their own hears through their family.
    recipients = familyEmails([guest], guests);
    if (recipients.length === 0 && guest.email_stopped) {
      return { error: `Emails to ${guest.name} bounced twice, so Regibee stopped sending to them. Check their address.` };
    }
    if (recipients.length === 0) return { error: `${guest.name} has no email address. Text them their link instead.` };
    audience = "guest";
  } else {
    recipients = messageRecipients(
      guestsForMessage(guestTags ? withTagIds(guests, guestTags.byGuest) : guests, tag?.id),
      input.audience,
    );
    audience = input.audience;
    if (tag && recipients.length === 0) {
      return { error: `Nobody tagged ${tag.name} in that group has an email address.` };
    }
  }

  let sent = 0;
  let error: string | null = null;
  if (recipients.length > 0) {
    // One email per address: a guest with none hears through their family
    // (familyEmails in src/lib/event-updates.ts).
    const emailCount = recipients.length;
    // Everyone chosen gets it, or nobody does, within today's email limit.
    const reservation = await reserveEmails(user.id, "message", emailCount, { allOrNothing: true });
    if (reservation.granted === 0) {
      return {
        error: reservation.failed
          ? noEmailsMessage(reservation)
          : notEnoughLeftMessage(emailCount, reservation.left, "message"),
      };
    }
    const { data: profile } = await supabaseAdmin.from("profiles").select("full_name").eq("id", user.id).single();
    const hostName = event.hosted_by || profile?.full_name?.trim() || "Your host";
    let emails = 0;
    ({ sent, emails, error } = await sendGuestMessage({
      event,
      hostName,
      replyTo: user.email ?? null,
      subject,
      body,
      guests: recipients.map((r) => ({ name: r.greeting, email: r.email, token: r.token, profile_id: r.profile_id })),
    }));
    await settleEmails(reservation, emails);
    // Nothing went out, so the host tries again rather than posting it twice.
    if (sent === 0) return { error: error ?? "Your message wasn't sent. Try again." };
    // A message to guests who haven't replied nudges them like a reminder,
    // so the automatic RSVP reminder doesn't follow it a day later.
    if (audience === "pending" || audience === "guest") {
      const nudged = [
        ...new Set(
          recipients
            .slice(0, sent)
            .flatMap((r) => r.covers)
            .filter((g) => g.rsvp_status === "pending")
            .map((g) => g.id),
        ),
      ];
      if (nudged.length > 0) {
        await supabaseAdmin
          .from("event_guests")
          .update({ reminded_at: new Date().toISOString() })
          .eq("event_id", eventId)
          .in("id", nudged);
      }
    }
  }

  const { error: saveError } = await supabaseAdmin.from("event_messages").insert({
    event_id: eventId,
    sent_by: user.id,
    kind: "message",
    audience,
    ...(guestId ? { guest_id: guestId } : {}),
    subject,
    body,
    recipients: sent,
    guest_ids: emailedGuestIds(recipients, sent),
    tag_name: tag?.name ?? null,
  });
  if (saveError) {
    console.error("[event-messages] Failed to save a message:", saveError);
    // Emailed but not posted: say so, without inviting a second send.
    if (sent > 0 && (tag || !postsForEveryone(audience))) return { error: `Emailed to ${sent}, but it couldn't be saved.` };
    if (sent > 0) return { error: `Emailed to ${sent}, but it couldn't be posted on the invitation.` };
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
