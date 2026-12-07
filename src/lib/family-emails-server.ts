// Reading and saving each person's own email address on a family invitation
// (src/lib/family-emails.ts says how they work).
//
// Server-only: these read with the service-role client and check nothing.
// Call them only after checking the caller hosts the event, or to send the
// family its emails. Never send the addresses to a guest's page, another
// guest, PostHog or GitHub. The one exception: the addresses a guest typed
// for the people they bring go back to that guest's own RSVP form
// (getPartyEmailRows).

import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  copyStillEmailed,
  freshCopies,
  groupEmailRows,
  membersWithEmail,
  type CopyRow,
  type FamilyEmailRow,
  type GroupEmailRow,
  type GuestCopy,
} from "@/lib/family-emails";
import type { HouseholdMember } from "@/lib/households";
import { isPartyMemberId, partyMemberId, type PartyPerson } from "@/lib/rsvp-party";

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
  // Before the table exists, a family with no addresses still saves. The
  // addresses of people the guest brings ("p0") aren't the family's: they
  // stay (savePartyEmails).
  const saved = ((readError ? [] : data || []) as { id: string; member_id: string; email: string }[]).filter(
    (row) => !isPartyMemberId(row.member_id),
  );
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
 * Saves copied addresses on an event's new guests. A person who already has
 * one there, or an address someone on the event already has, is left out
 * (freshCopies), so the first candidate wins. A failure only logs: the guests
 * and the family's own address are already saved.
 */
async function insertCopies(toEventId: string, candidates: CopyRow[]): Promise<void> {
  if (candidates.length === 0) return;
  const [taken, rows] = await Promise.all([takenAddresses(toEventId, null), getFamilyEmailRows(toEventId)]);
  const fresh = freshCopies(
    candidates,
    taken,
    new Set(rows.map((row) => `${row.guest_id}:${row.member_id}`)),
  );
  if (fresh.length === 0) return;
  const { error } = await supabaseAdmin
    .from("event_guest_emails")
    .insert(fresh.map((row) => ({ event_id: toEventId, ...row })));
  if (error) console.error("[family-emails] Failed to copy family members' emails:", error.message);
}

/**
 * Copies the people's own addresses from one event's guests to their copies
 * on another event, when a host copies guests or plans an event again.
 * `newIds` maps each old guest's id to the new one.
 */
export async function copyFamilyEmails(fromEventId: string, toEventId: string, newIds: Map<string, string>): Promise<void> {
  if (newIds.size === 0) return;
  const rows = await getFamilyEmailRows(fromEventId, [...newIds.keys()]);
  // The people a guest brings are their answer, which isn't copied.
  await insertCopies(
    toEventId,
    rows
      .filter((row) => newIds.has(row.guest_id) && !isPartyMemberId(row.member_id))
      .map((row) => ({ guest_id: newIds.get(row.guest_id)!, member_id: row.member_id, email: row.email })),
  );
}

// ── People a guest brings ────────────────────────────────────
// A guest can give the people they bring their own address on the RSVP form
// (src/lib/rsvp-party.ts). These rows have member ids "p0", "p1", … by place
// in event_guests.party.

/**
 * The addresses of the people a guest brings, by member id. Unlike a family
 * person's, these were typed by the guest, so the guest's own link may show
 * them back on their RSVP form. Nobody else's page gets them but the hosts'.
 */
export async function getPartyEmailRows(eventId: string, guestId: string): Promise<{ member_id: string; email: string }[]> {
  return (await getFamilyEmailRows(eventId, [guestId])).filter((row) => isPartyMemberId(row.member_id));
}

/**
 * Saves the addresses of the people a guest brings, as `party` has them, by
 * place. Someone no longer in the party, or without an address, loses theirs.
 * Check them first with partyEmailProblem.
 *
 * `keep` keeps the saved addresses as far as the party still reaches, and
 * ignores the party's own: for an older phone app build, which sends names
 * but no addresses, and for a host changing the party size.
 *
 * An address that's already on the event (another guest's, or another
 * person's) is skipped without a word: the guest mustn't learn who else is
 * invited, and that person already gets the event's emails. A guest with no
 * address of their own gets no copies, so nothing is saved. A failure only
 * logs: the RSVP is already saved.
 */
export async function savePartyEmails(opts: {
  eventId: string;
  guestId: string;
  guestEmail: string | null;
  party: readonly PartyPerson[];
  keep?: boolean;
}): Promise<void> {
  const { eventId, guestId, party } = opts;
  const own = opts.guestEmail?.trim().toLowerCase() || null;
  const { data, error } = await supabaseAdmin
    .from("event_guest_emails")
    .select("id, member_id, email")
    .eq("guest_id", guestId)
    .eq("event_id", eventId);
  if (error) {
    console.error("[family-emails] Failed to read party emails:", error.message);
    return;
  }
  const rows = (data || []) as { id: string; member_id: string; email: string }[];
  const saved = rows.filter((row) => isPartyMemberId(row.member_id));
  const wanted = new Map<string, string>();
  if (opts.keep) {
    const reach = new Set(party.map((_, i) => partyMemberId(i)));
    for (const row of saved) if (reach.has(row.member_id)) wanted.set(row.member_id, row.email);
  } else if (own) {
    party.forEach((person, i) => {
      if (person.email && person.email !== own) wanted.set(partyMemberId(i), person.email);
    });
  }
  const stale = saved.filter((row) => wanted.get(row.member_id) !== row.email).map((row) => row.id);
  if (stale.length > 0) {
    const { error: deleteError } = await supabaseAdmin.from("event_guest_emails").delete().in("id", stale);
    if (deleteError) {
      console.error("[family-emails] Failed to remove party emails:", deleteError.message);
      return;
    }
  }
  const kept = new Set(saved.filter((row) => !stale.includes(row.id)).map((row) => row.member_id));
  const fresh = [...wanted].filter(([memberId]) => !kept.has(memberId));
  if (fresh.length === 0) return;
  // Every other address on the event, this guest's family's people's included.
  const taken = await takenAddresses(eventId, guestId);
  for (const row of rows) if (!isPartyMemberId(row.member_id)) taken.add(row.email);
  for (const row of saved) if (!stale.includes(row.id)) taken.add(row.email);
  const insert = fresh.filter(([, email]) => !taken.has(email));
  if (insert.length === 0) return;
  // One at a time, so an address someone took meanwhile skips only itself.
  for (const [memberId, email] of insert) {
    const { error: insertError } = await supabaseAdmin
      .from("event_guest_emails")
      .insert({ event_id: eventId, guest_id: guestId, member_id: memberId, email });
    if (insertError && insertError.code !== "23505") {
      console.error("[family-emails] Failed to save a party email:", insertError.message);
    }
  }
}

// ── Families in groups ───────────────────────────────────────
// A family saved in a group keeps each person's own address in
// group_member_emails (20261205054254_group_family_emails.sql). Only the
// group's owner and the support team see them. Like the rest of this file,
// these check nothing: call them after checking the caller owns the group.

/** The people's own addresses in a group. If the read fails, there are none. */
export async function getGroupEmailRows(groupId: string): Promise<GroupEmailRow[]> {
  const { data, error } = await supabaseAdmin
    .from("group_member_emails")
    .select("group_member_id, member_id, email")
    .eq("group_id", groupId)
    .order("created_at");
  if (error) {
    console.error("[family-emails] Failed to read a group's family emails:", error.message);
    return [];
  }
  return (data || []) as GroupEmailRow[];
}

/** The rows by group member id. */
export function rowsByGroupMember(rows: GroupEmailRow[]): Map<string, GroupEmailRow[]> {
  const byMember = new Map<string, GroupEmailRow[]>();
  for (const row of rows) byMember.set(row.group_member_id, [...(byMember.get(row.group_member_id) ?? []), row]);
  return byMember;
}

/**
 * Keeps the people's own addresses for families just added to a group. Each
 * entry's `members` are the people as the host's page has them, with
 * `email`. An address the group already has is left out (groupEmailRows). A
 * failure only logs: the group and its families are already saved.
 */
export async function saveGroupFamilyEmails(
  groupId: string,
  entries: { groupMemberId: string; familyEmail: string | null; members: unknown }[],
): Promise<void> {
  if (entries.length === 0) return;
  const [{ data: members }, saved] = await Promise.all([
    supabaseAdmin.from("group_members").select("email").eq("group_id", groupId).not("email", "is", null),
    getGroupEmailRows(groupId),
  ]);
  const taken = new Set<string>([
    ...((members || []) as { email: string }[]).map((m) => m.email.trim().toLowerCase()),
    ...saved.map((row) => row.email),
  ]);
  const rows = groupEmailRows(entries, taken);
  if (rows.length === 0) return;
  const { error } = await supabaseAdmin
    .from("group_member_emails")
    .insert(rows.map((row) => ({ group_id: groupId, ...row })));
  if (error) console.error("[family-emails] Failed to save a group's family emails:", error.message);
}

/**
 * Saves one group member's people's own addresses as `members` has them,
 * after the group's owner edits the family: the old ones go, and the new ones
 * go in (saveGroupFamilyEmails). Check them first with memberEmailProblem.
 */
export async function replaceGroupMemberEmails(
  groupId: string,
  groupMemberId: string,
  familyEmail: string | null,
  members: HouseholdMember[],
): Promise<{ error: string | null }> {
  const { error } = await supabaseAdmin
    .from("group_member_emails")
    .delete()
    .eq("group_id", groupId)
    .eq("group_member_id", groupMemberId);
  if (error) {
    console.error("[family-emails] Failed to remove a group family's emails:", error.message);
    return { error: "The family's emails weren't saved. Try again." };
  }
  await saveGroupFamilyEmails(groupId, [{ groupMemberId, familyEmail, members }]);
  return { error: null };
}

/**
 * Copies the people's own addresses from a group's families to the guests
 * they became on an event, when the group is invited or starts a gift
 * exchange. `newIds` maps each group member's id to the new guest's id.
 */
export async function copyGroupFamilyEmails(groupId: string, toEventId: string, newIds: Map<string, string>): Promise<void> {
  if (newIds.size === 0) return;
  const rows = await getGroupEmailRows(groupId);
  await insertCopies(
    toEventId,
    rows
      .filter((row) => newIds.has(row.group_member_id))
      .map((row) => ({ guest_id: newIds.get(row.group_member_id)!, member_id: row.member_id, email: row.email })),
  );
}
