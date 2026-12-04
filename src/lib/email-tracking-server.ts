// Server-only: records what happened to a guest's email
// (src/lib/email-tracking.ts says how it's tracked).

import { supabaseAdmin } from "@/lib/supabase-admin";
import { type DeliveryChange, isForCurrentAddress } from "@/lib/email-tracking";

/**
 * Sets the first time the guest's email app loaded the image in their
 * invitation. Later loads change nothing. An unknown id changes nothing too.
 */
export async function recordEmailOpen(guestId: string, at = new Date().toISOString()): Promise<void> {
  const { error } = await supabaseAdmin
    .from("event_guests")
    .update({ email_opened_at: at })
    .eq("id", guestId)
    .is("email_opened_at", null);
  if (error) console.error("[email] Failed to record an invitation email open:", error.message);
}

type TrackedGuest = {
  id: string;
  email: string | null;
  email_bounces: number | null;
  email_last_bounce_id: string | null;
};

const TRACKED = "id, email, email_bounces, email_last_bounce_id";

/** The guests an event is about: the invitation's guest, or whoever on the event has the address. */
async function guestsFor(change: DeliveryChange): Promise<TrackedGuest[]> {
  if (change.kind === "invitation") {
    const { data, error } = await supabaseAdmin.from("event_guests").select(TRACKED).eq("id", change.guestId).maybeSingle();
    if (error) {
      console.error("[email] Failed to read a guest for a delivery event:", error.message);
      return [];
    }
    if (!data) return [];
    const guest = data as TrackedGuest;
    return isForCurrentAddress(change, guest.email, process.env.RESEND_TEST_RECIPIENT) ? [guest] : [];
  }
  // Guest emails are saved in lower case (addGuests in src/lib/actions/events.ts).
  const { data, error } = await supabaseAdmin
    .from("event_guests")
    .select(TRACKED)
    .eq("event_id", change.eventId)
    .in("email", change.to);
  if (error) {
    console.error("[email] Failed to read guests for a delivery event:", error.message);
    return [];
  }
  return (data || []) as TrackedGuest[];
}

/**
 * Saves a delivery, a bounce or an open from Resend's webhook. A delivery
 * clears the bounce and sets the bounces in a row back to 0. A bounce adds
 * one, once per email. Only an invitation's delivery shows as "Delivered",
 * since the guest list follows the invitation. An event for an address the
 * guest no longer has is skipped.
 */
export async function recordDelivery(change: DeliveryChange): Promise<void> {
  const guests = await guestsFor(change);
  for (const guest of guests) {
    if (change.status === "opened") {
      await recordEmailOpen(guest.id, change.at);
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
      const repeat = change.emailId !== null && change.emailId === guest.email_last_bounce_id;
      update = {
        email_bounced_at: change.at,
        email_delivered_at: null,
        ...(!repeat && { email_bounces: (guest.email_bounces ?? 0) + 1, email_last_bounce_id: change.emailId }),
      };
    }

    let query = supabaseAdmin.from("event_guests").update(update).eq("id", guest.id);
    // If another event changed the count since it was read, this one leaves it alone.
    if ("email_bounces" in update && change.status === "bounced") query = query.eq("email_bounces", guest.email_bounces ?? 0);
    const { error } = await query;
    if (error) console.error("[email] Failed to record a delivery event:", error.message);
  }
}
