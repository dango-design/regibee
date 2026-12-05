// Reading and saving each person's own email address on a family invitation
// (src/lib/family-emails.ts says how they work).
//
// Server-only: these read with the service-role client and check nothing.
// Call them only after checking the caller hosts the event, or to send the
// family its emails. Never send the addresses to a guest's page, another
// guest, PostHog or GitHub.

import { supabaseAdmin } from "@/lib/supabase-admin";
import { membersWithEmail, copyStillEmailed, type FamilyEmailRow, type GuestCopy } from "@/lib/family-emails";
import type { HouseholdMember } from "@/lib/households";

const COLUMNS = "id, guest_id, member_id, email, email_delivered_at, email_bounced_at, email_opened_at, email_bounces";

/**
 * The people's own addresses on an event, or on some of its guests. If the
 * read fails, there are none: the family's own address still gets its emails.
 */
export async function getFamilyEmailRows(eventId: string, guestIds?: string[]): Promise<FamilyEmailRow[]> {
  if (guestIds && guestIds.length === 0) return [];
  let query = supabaseAdmin.from("event_guest_emails").select(COLUMNS).eq("event_id", eventId);
  if (guestIds) query = query.in("guest_id", guestIds);
  const { data, error } = await query.order("created_at");
  if (error) {
    console.error("[family-emails] Failed to read family members' emails:", error.message);
    return [];
  }
  return (data || []) as FamilyEmailRow[];
}

/** The rows by guest id. */
export function rowsByGuest(rows: FamilyEmailRow[]): Map<string, FamilyEmailRow[]> {
  const byGuest = new Map<string, FamilyEmailRow[]>();
  for (const row of rows) byGuest.set(row.guest_id, [...(byGuest.get(row.guest_id) ?? []), row]);
  return byGuest;
}

/**
 * Each guest with `copies`: the addresses of their family's people that
 * Regibee still emails. A guest who isn't a family has none. Every guest
 * email goes to these too (src/lib/email.ts, src/lib/event-email.ts).
 */
export async function withCopies<G extends { id: string }>(
  event: { id: string; retry_bounced_emails?: boolean | null },
  guests: G[],
): Promise<(G & { copies: GuestCopy[] })[]> {
  const rows = await getFamilyEmailRows(
    event.id,
    guests.map((g) => g.id),
  );
  const byGuest = rowsByGuest(rows.filter((row) => copyStillEmailed(row, event)));
  return guests.map((g) => ({ ...g, copies: (byGuest.get(g.id) ?? []).map((row) => ({ id: row.id, email: row.email })) }));
}

/**
 * Every address on the event but this guest's people's, in lower case:
 * guests' own addresses and other families' people's. A person's address
 * can't be one of these.
 */
export async function takenAddresses(eventId: string, guestId: string | null): Promise<Set<string>> {
  const [guests, rows] = await Promise.all([
    supabaseAdmin.from("event_guests").select("id, email").eq("event_id", eventId).not("email", "is", null),
    getFamilyEmailRows(eventId),
  ]);
  const taken = new Set<string>();
  for (const g of (guests.data || []) as { id: string; email: string }[]) {
    // The guest's own address is the family's: memberEmailProblem checks it.
    if (g.id !== guestId) taken.add(g.email.trim().toLowerCase());
  }
  for (const row of rows) if (row.guest_id !== guestId) taken.add(row.email);
  return taken;
}

/**
 * Saves the people's own addresses for one guest, as `members` has them: a
 * person without one, or no longer on the guest, loses theirs. An address
 * that changed starts again with no tracking. Check them first with
 * memberEmailProblem.
 *
 * `between` runs after the old addresses are gone and before the new ones go
 * in, for saving the guest's own address: so a person's address can become
 * the family's, or the family's a person's, without the database refusing it.
 */
export async function saveFamilyEmails(
  eventId: string,
  guestId: string,
  members: HouseholdMember[],
  between?: () => Promise<{ error: string | null }>,
): Promise<{ error: string | null }> {
  const wanted = new Map(membersWithEmail(members).map((m) => [m.id, m.email]));
  const { data, error: readError } = await supabaseAdmin
    .from("event_guest_emails")
    .select("id, member_id, email")
    .eq("guest_id", guestId)
    .eq("event_id", eventId);
  if (readError && wanted.size > 0) {
    console.error("[family-emails] Failed to read family members' emails:", readError.message);
    return { error: "The family's emails weren't saved. Try again." };
  }
  // Before the table exists, a family with no addresses still saves.
  const saved = (readError ? [] : data || []) as { id: string; member_id: string; email: string }[];
  // Gone or changed first, so two people can swap addresses.
  const stale = saved.filter((row) => wanted.get(row.member_id) !== row.email).map((row) => row.id);
  if (stale.length > 0) {
    const { error } = await supabaseAdmin.from("event_guest_emails").delete().in("id", stale);
    if (error) {
      console.error("[family-emails] Failed to remove family members' emails:", error.message);
      return { error: "The family's emails weren't saved. Try again." };
    }
  }
  if (between) {
    const { error } = await between();
    if (error) return { error };
  }
  const kept = new Set(saved.filter((row) => !stale.includes(row.id)).map((row) => row.member_id));
  const fresh = [...wanted].filter(([memberId]) => !kept.has(memberId));
  if (fresh.length > 0) {
    const { error } = await supabaseAdmin
      .from("event_guest_emails")
      .insert(fresh.map(([memberId, email]) => ({ event_id: eventId, guest_id: guestId, member_id: memberId, email })));
    if (error) {
      console.error("[family-emails] Failed to save family members' emails:", error.message);
      return {
        error:
          error.code === "23505" ? "One of those emails is already on the guest list." : "The family's emails weren't saved. Try again.",
      };
    }
  }
  return { error: null };
}

/**
 * Copies the people's own addresses from one event's guests to their copies
 * on another event, when a host copies guests or plans an event again.
 * `newIds` maps each old guest's id to the new one. An address someone on the
 * new event already has is left behind. A failure only logs: the guests and
 * the family's own address are already copied.
 */
export async function copyFamilyEmails(fromEventId: string, toEventId: string, newIds: Map<string, string>): Promise<void> {
  if (newIds.size === 0) return;
  const rows = await getFamilyEmailRows(fromEventId, [...newIds.keys()]);
  if (rows.length === 0) return;
  const taken = await takenAddresses(toEventId, null);
  const fresh = rows.filter((row) => newIds.has(row.guest_id) && !taken.has(row.email) && taken.add(row.email));
  if (fresh.length === 0) return;
  const { error } = await supabaseAdmin.from("event_guest_emails").insert(
    fresh.map((row) => ({ event_id: toEventId, guest_id: newIds.get(row.guest_id)!, member_id: row.member_id, email: row.email })),
  );
  if (error) console.error("[family-emails] Failed to copy family members' emails:", error.message);
}
