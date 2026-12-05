// Server-only: records what happened to a guest's email
// (src/lib/email-tracking.ts says how it's tracked).

import { supabaseAdmin } from "@/lib/supabase-admin";
import { type DeliveryChange, isForCurrentAddress } from "@/lib/email-tracking";

/** The two tables an address is tracked in: a guest's own, or a family person's (src/lib/family-emails.ts). */
type Table = "event_guests" | "event_guest_emails";

/**
 * Sets the first time the email app loaded the image in an invitation. The
 * id is the guest's, or a copy's to a family person's own address. Later
 * loads change nothing. An unknown id changes nothing too.
 */
export async function recordEmailOpen(id: string, at = new Date().toISOString(), table?: Table): Promise<void> {
  for (const t of table ? [table] : (["event_guests", "event_guest_emails"] as const)) {
    const { data, error } = await supabaseAdmin
      .from(t)
      .update({ email_opened_at: at })
      .eq("id", id)
      .is("email_opened_at", null)
      .select("id");
    if (error) console.error("[email] Failed to record an invitation email open:", error.message);
    if (data && data.length > 0) return;
  }
}

type TrackedAddress = {
  table: Table;
  id: string;
  email: string | null;
  email_bounces: number | null;
  email_last_bounce_id: string | null;
};

const TRACKED = "id, email, email_bounces, email_last_bounce_id";

/**
 * The addresses an event is about: the invitation's guest or copy, or every
 * guest and family person on the event with the address.
 */
async function addressesFor(change: DeliveryChange): Promise<TrackedAddress[]> {
  if (change.kind === "invitation") {
    const table: Table = change.copyId ? "event_guest_emails" : "event_guests";
    let query = supabaseAdmin.from(table).select(TRACKED);
    query = change.copyId ? query.eq("id", change.copyId).eq("guest_id", change.guestId) : query.eq("id", change.guestId);
    const { data, error } = await query.maybeSingle();
    if (error) {
      console.error("[email] Failed to read a guest for a delivery event:", error.message);
      return [];
    }
    if (!data) return [];
    const found = { table, ...(data as Omit<TrackedAddress, "table">) };
    return isForCurrentAddress(change, found.email, process.env.RESEND_TEST_RECIPIENT) ? [found] : [];
  }
  // Addresses are saved in lower case (addGuests in src/lib/actions/events.ts,
  // and event_guest_emails checks it).
  const results = await Promise.all(
    (["event_guests", "event_guest_emails"] as const).map(async (table) => {
      const { data, error } = await supabaseAdmin
        .from(table)
        .select(TRACKED)
        .eq("event_id", change.eventId)
        .in("email", change.to);
      if (error) {
        console.error("[email] Failed to read guests for a delivery event:", error.message);
        return [];
      }
      return ((data || []) as Omit<TrackedAddress, "table">[]).map((row) => ({ table, ...row }));
    }),
  );
  return results.flat();
}

/**
 * Saves a delivery, a bounce or an open from Resend's webhook. A delivery
 * clears the bounce and sets the bounces in a row back to 0. A bounce adds
 * one, once per email. Only an invitation's delivery shows as "Delivered",
 * since the guest list follows the invitation. An event for an address the
 * guest no longer has is skipped. A family person's own address is tracked
 * the same way, in its own row.
 */
export async function recordDelivery(change: DeliveryChange): Promise<void> {
  const addresses = await addressesFor(change);
  // The send's history counts the guest once, whichever of their addresses it was.
  if (change.kind === "invitation" && change.sendId && addresses.length > 0) {
    await recordSendDelivery(change.sendId, change.guestId, change.status, change.at);
  }
  for (const address of addresses) {
    if (change.status === "opened") {
      await recordEmailOpen(address.id, change.at, address.table);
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

    let query = supabaseAdmin.from(address.table).update(update).eq("id", address.id);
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
