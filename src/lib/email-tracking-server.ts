// Server-only: records what happened to a guest's email
// (src/lib/email-tracking.ts says how it's tracked).

import { supabaseAdmin } from "@/lib/supabase-admin";
import { type DeliveryChange, isForCurrentAddress } from "@/lib/email-tracking";

/**
 * Sets the first time the email app loaded the image in an invitation. The
 * id is the guest's. A copy sent to a family person's own address before
 * 2026-12-08 named the copy, and the person's row took that id when the
 * family was split (src/lib/household-split.ts). Later loads change
 * nothing. An unknown id changes nothing too.
 */
export async function recordEmailOpen(id: string, at = new Date().toISOString()): Promise<void> {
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
  if (change.kind === "invitation" && change.sendId && addresses.length > 0) {
    await recordSendDelivery(change.sendId, invitationGuestId(change), change.status, change.at);
  }
  for (const address of addresses) {
    if (change.status === "opened") {
      await recordEmailOpen(address.id, change.at);
      continue;
    }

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

/**
 * Records an open from the image in a send's email. The id is the guest's,
 * or a copy's to a family person's own address, which counts for its family.
 */
export async function recordSendOpen(sendId: string, id: string, at = new Date().toISOString()): Promise<void> {
  const { data: copy } = await supabaseAdmin.from("event_guest_emails").select("guest_id").eq("id", id).maybeSingle();
  await recordSendDelivery(sendId, (copy?.guest_id as string | undefined) ?? id, "opened", at);
}
