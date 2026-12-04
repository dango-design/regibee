// Server-only: records what happened to a guest's invitation email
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

/**
 * Saves a delivery, a bounce or an open from Resend's webhook. A delivery and
 * a bounce each clear the other, so the guest list shows how the latest email
 * went. An event for an address the guest no longer has is skipped.
 */
export async function recordDelivery(change: DeliveryChange): Promise<void> {
  const { data: guest, error: readError } = await supabaseAdmin
    .from("event_guests")
    .select("id, email")
    .eq("id", change.guestId)
    .maybeSingle();
  if (readError) {
    console.error("[email] Failed to read a guest for a delivery event:", readError.message);
    return;
  }
  if (!guest) return;
  if (!isForCurrentAddress(change, (guest as { email: string | null }).email, process.env.RESEND_TEST_RECIPIENT)) return;
  if (change.status === "opened") {
    await recordEmailOpen(change.guestId, change.at);
    return;
  }

  const { error } = await supabaseAdmin
    .from("event_guests")
    .update(
      change.status === "delivered"
        ? { email_delivered_at: change.at, email_bounced_at: null }
        : { email_bounced_at: change.at, email_delivered_at: null },
    )
    .eq("id", change.guestId);
  if (error) console.error("[email] Failed to record a delivery event:", error.message);
}
