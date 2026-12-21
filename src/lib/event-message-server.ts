// A host's message to one guest from their row, on the server: who it reaches
// and sending it. The phone app's older builds send every message this way.
// On the website, a message to more guests is a send
// (src/lib/event-sends-server.ts).
// The actions in src/lib/actions/event-messages.ts check who's asking, then
// call these. A held message goes out from src/lib/held-emails-server.ts
// once its undo wait is over, so this lives outside the actions file: the
// hourly job runs it, and it must not be an action anyone can call.

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { blockedWordsError } from "@/lib/content-filter";
import { getEventGuests } from "@/lib/events-server";
import { oneMessageHtml, sendGuestMessage } from "@/lib/email";
import { keepSentEmails } from "@/lib/sent-emails-server";
import { noEmailsMessage, reserveEmails, settleEmails } from "@/lib/email-budget";
import { notEnoughLeftMessage } from "@/lib/account-levels";
import { getEventTags, withTagIds } from "@/lib/guest-tags-server";
import { guestsForMessage } from "@/lib/guest-tags";
import { withStopped } from "@/lib/email-bounces";
import { atMessageLimit, senderName } from "@/lib/event-sends-server";
import type { EventDetails } from "@/lib/events";
import {
  TOO_MANY_MESSAGES,
  MAX_MESSAGE_BODY_LENGTH,
  MAX_MESSAGE_SUBJECT_LENGTH,
  emailedGuestIds,
  isMessageAudience,
  messageRecipients,
  postsForEveryone,
  familyEmails,
  type FamilyEmail,
  type MessageAudience,
  type StoredAudience,
} from "@/lib/event-updates";

type Result<T = object> = ({ error: null } & T) | { error: string };

export interface MessageInput {
  audience: MessageAudience;
  subject: string;
  body: string;
  /** To one guest instead of an audience. The audience and tag are then ignored. */
  guestId?: string | null;
  /** Only the guests with this tag, then the audience among them. */
  tagId?: string | null;
}

/** The input as the server keeps it: trimmed, with an id or null. */
export interface CleanMessage {
  audience: MessageAudience;
  subject: string;
  body: string;
  guestId: string | null;
  tagId: string | null;
}

/**
 * Checks a message and works out who it reaches now: one entry per email,
 * each with the names it greets. It sends nothing. Sending checks it all
 * again, since a held message goes out later.
 */
export async function planGuestMessage(event: EventDetails, raw: MessageInput) {
  const guestId = typeof raw?.guestId === "string" && raw.guestId ? raw.guestId : null;
  if (!guestId && !isMessageAudience(raw?.audience)) return { error: "Choose who gets it." } as const;
  const subject = String(raw?.subject ?? "").trim().slice(0, MAX_MESSAGE_SUBJECT_LENGTH);
  const body = String(raw?.body ?? "").trim().slice(0, MAX_MESSAGE_BODY_LENGTH);
  if (!subject) return { error: "Add a subject." } as const;
  if (!body) return { error: "Write your message." } as const;
  const refusedWord = blockedWordsError([subject, body]);
  if (refusedWord) return { error: refusedWord } as const;

  // A host can write a few times a day, so a message can't turn into a flood.
  if (await atMessageLimit(event.id)) return { error: TOO_MANY_MESSAGES } as const;

  // With a tag, only the guests who have it, then the audience among them.
  // A message to one guest ignores the tag.
  const tagId = !guestId && typeof raw.tagId === "string" && raw.tagId ? raw.tagId : null;
  const [allGuests, guestTags] = await Promise.all([getEventGuests(event.id), tagId ? getEventTags(event.id) : null]);
  // Addresses that bounced too often aren't emailed (src/lib/email-bounces.ts).
  const guests = withStopped(allGuests, event);
  const tag = tagId ? guestTags?.tags.find((t) => t.id === tagId) : null;
  if (tagId && !tag) return { error: "That tag wasn't found. Choose another." } as const;
  let recipients: FamilyEmail<(typeof guests)[number]>[];
  let audience: StoredAudience;
  if (guestId) {
    // One guest gets it by email, and it shows only on their own link.
    const guest = guests.find((g) => g.id === guestId);
    if (!guest) return { error: "That guest isn't on the list anymore." } as const;
    // A guest with no address of their own hears through their family.
    recipients = familyEmails([guest], guests);
    if (recipients.length === 0 && guest.email_stopped) {
      return {
        error: `Emails to ${guest.name} bounced twice, so Regibee stopped sending to them. Check their address.`,
      } as const;
    }
    if (recipients.length === 0) return { error: `${guest.name} has no email address. Text them their link instead.` } as const;
    audience = "guest";
  } else {
    recipients = messageRecipients(
      guestsForMessage(guestTags ? withTagIds(guests, guestTags.byGuest) : guests, tag?.id),
      raw.audience,
    );
    audience = raw.audience;
    if (tag && recipients.length === 0) {
      return { error: `Nobody tagged ${tag.name} in that group has an email address.` } as const;
    }
  }
  const message: CleanMessage = { audience: raw.audience, subject, body, guestId, tagId };
  return { error: null, message, recipients, audience, tag: tag ?? null } as const;
}

/**
 * Emails a message and posts it on the invitation, as the host who wrote it.
 * Everyone chosen gets it, or nobody does, within today's email limit.
 */
export async function sendGuestMessageNow(
  event: EventDetails,
  sender: { id: string; email: string | null },
  input: MessageInput,
): Promise<Result<{ sent: number; posted: boolean }>> {
  const plan = await planGuestMessage(event, input);
  if (plan.error !== null) return { error: plan.error };
  const { recipients, audience, tag, message } = plan;
  const { subject, body, guestId } = message;

  let sent = 0;
  let error: string | null = null;
  let hostName = "";
  let emailedTo: string[] = [];
  if (recipients.length > 0) {
    // One email per address: a guest with none hears through their family
    // (familyEmails in src/lib/event-updates.ts).
    const emailCount = recipients.length;
    const reservation = await reserveEmails(sender.id, "message", emailCount, { allOrNothing: true });
    if (reservation.granted === 0) {
      return {
        error: reservation.failed
          ? noEmailsMessage(reservation)
          : notEnoughLeftMessage(emailCount, reservation.left, "message"),
      };
    }
    hostName = await senderName(event, sender.id);
    let emails = 0;
    ({ sent, emails, error, to: emailedTo } = await sendGuestMessage({
      event,
      hostName,
      replyTo: sender.email,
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
          .eq("event_id", event.id)
          .in("id", nudged);
      }
    }
  }

  const { data: saved, error: saveError } = await supabaseAdmin.from("event_messages").insert({
    event_id: event.id,
    sent_by: sender.id,
    kind: "message",
    audience,
    ...(guestId ? { guest_id: guestId } : {}),
    subject,
    body,
    recipients: sent,
    guest_ids: emailedGuestIds(recipients, sent),
    tag_name: tag?.name ?? null,
  }).select("id").single();
  if (saveError) {
    console.error("[event-messages] Failed to save a message:", saveError);
    // Emailed but not posted: say so, without inviting a second send.
    if (sent > 0 && (tag || !postsForEveryone(audience))) return { error: `Emailed to ${sent}, but it couldn't be saved.` };
    if (sent > 0) return { error: `Emailed to ${sent}, but it couldn't be posted on the invitation.` };
    return { error: "Your message wasn't posted. Try again." };
  }
  await keepSentEmails({ messageId: saved.id as string }, { subject, from: `${hostName} via Regibee` }, () =>
    recipients
      .filter((r) => emailedTo.includes(r.email))
      .map((r) => ({ html: oneMessageHtml({ event, hostName, body }, null), guestIds: [r.id, ...r.covers.map((c) => c.id)], greeting: null })),
  );
  revalidatePath(`/dashboard/events/${event.id}`);
  if (!tag) revalidatePath(`/e/${event.slug}`);
  if (error) return { error: `${error} ${sent} sent.` };
  return { error: null, sent, posted: !tag };
}
