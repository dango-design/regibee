// Server-only: records what happened to a guest's email
// (src/lib/email-tracking.ts says how it's tracked).

import { supabaseAdmin } from "@/lib/supabase-admin";
import { type DeliveryChange, isAutomaticLoad, isForCurrentAddress, isTooSoon, replyEmailChange } from "@/lib/email-tracking";

/**
 * Records that the image in an invitation loaded: on the guest, and on the
 * send it came from, when it names one. A load the email app made by itself
 * changes nothing (isAutomaticLoad and isTooSoon in src/lib/email-tracking.ts).
 * The id is the guest's. A copy sent to a family person's own address before
 * 2026-12-08 named the copy, and the person's row took that id when the
 * family was split (src/lib/household-split.ts).
 */
export async function recordOpen(opts: {
  id: string;
  sendId?: string | null;
  at: string;
  /** What loaded the image. Left out for an open from Resend's own tracking. */
  userAgent?: string | null;
}): Promise<void> {
  const { id, sendId, at } = opts;
  if (isAutomaticLoad(opts.userAgent)) return;
  if (!sendId) return recordEmailOpen(id, at);

  const { data: copy } = await supabaseAdmin.from("event_guest_emails").select("guest_id").eq("id", id).maybeSingle();
  const guestId = (copy?.guest_id as string | undefined) ?? id;
  if (await cameTooSoon(sendId, guestId, at)) return;
  await recordEmailOpen(id, at);
  await recordSendDelivery(sendId, guestId, "opened", at);
}

/**
 * Whether a load came too soon after a send's email to a guest. The guest's
 * row is saved once every email in the send has gone, so while it's missing
 * and the send is still going, the email has only just left.
 */
async function cameTooSoon(sendId: string, guestId: string, at: string): Promise<boolean> {
  const { data: sent, error } = await supabaseAdmin
    .from("event_send_guests")
    .select("sent_at, delivered_at")
    .eq("send_id", sendId)
    .eq("guest_id", guestId)
    .maybeSingle();
  if (error) console.error("[email] Failed to read when a send's email went:", error.message);
  if (sent) return isTooSoon(at, sent as { sent_at: string | null; delivered_at: string | null });
  const { data: send } = await supabaseAdmin.from("event_sends").select("status").eq("id", sendId).maybeSingle();
  return send?.status === "sending";
}

/** Sets the first time a guest opened an invitation. Later opens, and an unknown id, change nothing. */
async function recordEmailOpen(id: string, at: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from("event_guests")
    .update({ email_opened_at: at })
    .eq("id", id)
    .is("email_opened_at", null);
  if (error) console.error("[email] Failed to record an invitation email open:", error.message);
}

type TrackedAddress = {
  id: string;
  email: string | null;
  email_bounces: number | null;
  email_last_bounce_id: string | null;
};

const TRACKED = "id, email, email_bounces, email_last_bounce_id";

/** The guest an invitation's tags name, or every guest on the event with the address. */
async function addressesFor(change: DeliveryChange): Promise<TrackedAddress[]> {
  if (change.kind === "invitation") {
    const { data, error } = await supabaseAdmin
      .from("event_guests")
      .select(TRACKED)
      .eq("id", invitationGuestId(change))
      .maybeSingle();
    if (error) {
      console.error("[email] Failed to read a guest for a delivery event:", error.message);
      return [];
    }
    if (!data) return [];
    const found = data as TrackedAddress;
    return isForCurrentAddress(change, found.email, process.env.RESEND_TEST_RECIPIENT) ? [found] : [];
  }
  // Addresses are saved in lower case (addGuests in src/lib/actions/events.ts).
  const { data, error } = await supabaseAdmin
    .from("event_guests")
    .select(TRACKED)
    .eq("event_id", change.eventId)
    .in("email", change.to);
  if (error) {
    console.error("[email] Failed to read guests for a delivery event:", error.message);
    return [];
  }
  return (data || []) as TrackedAddress[];
}

/**
 * The guest an invitation was for. A copy to a family person's address sent
 * before 2026-12-08 also names the copy, and that person's row took the
 * copy's id when the family was split.
 */
function invitationGuestId(change: Extract<DeliveryChange, { kind: "invitation" }>): string {
  return change.copyId ?? change.guestId;
}

/**
 * Saves a delivery, a bounce or an open from Resend's webhook. A delivery
 * clears the bounce and sets the bounces in a row back to 0. A bounce adds
 * one, once per email. Only an invitation's delivery shows as "Delivered",
 * since the guest list follows the invitation. An event for an address the
 * guest no longer has is skipped.
 */
export async function recordDelivery(change: DeliveryChange): Promise<void> {
  const addresses = await addressesFor(change);
  if (change.status === "opened") {
    const sendId = change.kind === "invitation" ? change.sendId : null;
    for (const address of addresses) await recordOpen({ id: address.id, sendId, at: change.at });
    return;
  }
  if (change.kind === "invitation" && change.sendId && addresses.length > 0) {
    await recordSendDelivery(change.sendId, invitationGuestId(change), change.status, change.at);
  }
  for (const address of addresses) {
    let update: Record<string, unknown>;
    if (change.status === "delivered") {
      update = {
        email_bounced_at: null,
        email_bounces: 0,
        email_last_bounce_id: null,
        ...(change.kind === "invitation" && { email_delivered_at: change.at }),
      };
    } else {
      // Resend can send the same event again. The same email counts once.
      const repeat = change.emailId !== null && change.emailId === address.email_last_bounce_id;
      update = {
        email_bounced_at: change.at,
        email_delivered_at: null,
        ...(!repeat && { email_bounces: (address.email_bounces ?? 0) + 1, email_last_bounce_id: change.emailId }),
      };
    }

    let query = supabaseAdmin.from("event_guests").update(update).eq("id", address.id);
    // If another event changed the count since it was read, this one leaves it alone.
    if ("email_bounces" in update && change.status === "bounced") query = query.eq("email_bounces", address.email_bounces ?? 0);
    const { error } = await query;
    if (error) console.error("[email] Failed to record a delivery event:", error.message);
  }
}

/**
 * Records how a send's email to a guest went, in event_send_guests
 * (src/lib/event-sends.ts). The first delivery and open count; a bounce
 * clears the delivery and a delivery clears the bounce, as on the guest.
 */
export async function recordSendDelivery(
  sendId: string,
  guestId: string,
  status: "delivered" | "bounced" | "opened",
  at = new Date().toISOString(),
): Promise<void> {
  let query;
  if (status === "opened") {
    query = supabaseAdmin
      .from("event_send_guests")
      .update({ opened_at: at })
      .eq("send_id", sendId)
      .eq("guest_id", guestId)
      .is("opened_at", null);
  } else if (status === "delivered") {
    query = supabaseAdmin
      .from("event_send_guests")
      .update({ delivered_at: at, bounced_at: null })
      .eq("send_id", sendId)
      .eq("guest_id", guestId);
  } else {
    query = supabaseAdmin
      .from("event_send_guests")
      .update({ bounced_at: at, delivered_at: null })
      .eq("send_id", sendId)
      .eq("guest_id", guestId);
  }
  const { error } = await query;
  if (error) console.error("[email] Failed to record a send's delivery:", error.message);
}

/** Records the first time an email about replies was opened, by the same rules as an invitation's. */
export async function recordReplyEmailOpen(id: string, at: string, userAgent?: string | null): Promise<void> {
  if (isAutomaticLoad(userAgent)) return;
  const { data, error } = await supabaseAdmin
    .from("comment_reply_emails")
    .select("sent_at, delivered_at")
    .eq("id", id)
    .maybeSingle();
  if (error) console.error("[email] Failed to read an email about replies:", error.message);
  if (!data || isTooSoon(at, data as { sent_at: string; delivered_at: string | null })) return;
  const { error: saveError } = await supabaseAdmin
    .from("comment_reply_emails")
    .update({ opened_at: at })
    .eq("id", id)
    .is("opened_at", null);
  if (saveError) console.error("[email] Failed to record an open of an email about replies:", saveError.message);
}

/** Saves what Resend's webhook says about an email about replies. */
export async function recordReplyEmailDelivery(change: NonNullable<ReturnType<typeof replyEmailChange>>): Promise<void> {
  const { replyEmailId, status, at } = change;
  if (status === "opened") return recordReplyEmailOpen(replyEmailId, at);
  const { error } = await supabaseAdmin
    .from("comment_reply_emails")
    .update(status === "delivered" ? { delivered_at: at, bounced_at: null } : { bounced_at: at, delivered_at: null })
    .eq("id", replyEmailId);
  if (error) console.error("[email] Failed to record an email about replies:", error.message);
}
