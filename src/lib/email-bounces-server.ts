// Server-only: leaves out guest addresses Regibee has stopped emailing
// (src/lib/email-bounces.ts says when).

import { supabaseAdmin } from "@/lib/supabase-admin";
import { BOUNCE_LIMIT } from "@/lib/email-bounces";

/**
 * The event's guest addresses that bounced too often to email, in lower
 * case. Empty when the host keeps emailing addresses that bounce. If the
 * read fails, nothing is left out: a missed email is worse than one more
 * bounce.
 */
export async function stoppedAddresses(event: {
  id: string;
  retry_bounced_emails?: boolean | null;
}): Promise<Set<string>> {
  if (event.retry_bounced_emails) return new Set();
  // Guests' own addresses, and their family's people's (src/lib/family-emails.ts).
  const [guests, copies] = await Promise.all([
    supabaseAdmin.from("event_guests").select("email").eq("event_id", event.id).gte("email_bounces", BOUNCE_LIMIT),
    supabaseAdmin.from("event_guest_emails").select("email").eq("event_id", event.id).gte("email_bounces", BOUNCE_LIMIT),
  ]);
  if (guests.error) console.error("[email] Failed to read bounced guest addresses:", guests.error.message);
  if (copies.error) console.error("[email] Failed to read bounced family addresses:", copies.error.message);
  return new Set(
    [...(guests.data || []), ...(copies.data || [])]
      .map((g) => (g as { email: string | null }).email?.trim().toLowerCase())
      .filter((e): e is string => Boolean(e)),
  );
}

/** The items whose address Regibee still emails. */
export async function withoutStopped<T>(
  event: { id: string; retry_bounced_emails?: boolean | null },
  items: T[],
  address: (item: T) => string,
): Promise<T[]> {
  if (items.length === 0) return items;
  const stopped = await stoppedAddresses(event);
  if (stopped.size === 0) return items;
  return items.filter((item) => !stopped.has(address(item).trim().toLowerCase()));
}

/**
 * The guests whose own address Regibee still emails, each with only the
 * copies it still emails (src/lib/family-emails.ts). A guest whose address
 * stopped is left out with their copies: the family's address leads.
 */
export async function withoutStoppedCopies<T extends { copies?: { email: string }[] }>(
  event: { id: string; retry_bounced_emails?: boolean | null },
  items: T[],
  address: (item: T) => string,
): Promise<T[]> {
  if (items.length === 0) return items;
  const stopped = await stoppedAddresses(event);
  if (stopped.size === 0) return items;
  const live = (email: string) => !stopped.has(email.trim().toLowerCase());
  return items
    .filter((item) => live(address(item)))
    .map((item) => (item.copies?.length ? { ...item, copies: item.copies.filter((c) => live(c.email)) } : item));
}
