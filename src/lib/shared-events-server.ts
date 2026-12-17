// Reads for a profile's "Events together" section, for "Coming up together"
// on the Friends tab, and for the events a list's page shows a visitor. The rules for which events count are in
// src/lib/shared-events.ts.
//
// Server-only. These read with the service-role client and take raw account
// ids, so call them only with the viewer's id from auth and the id of the
// profile being shown. Guest rows, emails and the other person's replies stay
// here: the page gets only the events both people go to, each with the
// viewer's own link.

import { supabaseAdmin } from "@/lib/supabase-admin";
import { formatEventTime, type EventDetails } from "@/lib/events";
import { eventIdsForRegistry } from "@/lib/events-server";
import { emailFilter, exactEmailFirst } from "@/lib/email-address";
import { accountsByEmail } from "@/lib/guest-follows";
import type { PersonSummary } from "@/lib/people-page-types";
import {
  eventIdsBothInvited,
  eventParts,
  goes,
  nextEventsTogether,
  sharedEventIds,
  sortSharedEvents,
  type EventParts,
  type EventWithFriends,
  type ListEventForViewer,
  type PartGuestRow,
  type SharedEvent,
} from "@/lib/shared-events";

/** An account, with its email address only once that's confirmed. */
interface Account {
  id: string;
  email: string | null;
}

/** Keeps the `in` filter's URL short. */
const CHUNK = 100;
/** The same, when one request filters by two lists. */
const PAIR_CHUNK = 50;
/** Supabase's API returns at most this many rows for one request. */
const PAGE = 1000;

function inChunks<T>(values: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(values.length / size) }, (_, i) => values.slice(i * size, (i + 1) * size));
}

/**
 * The account's part in every event it hosts, co-hosts or is a guest at. A
 * guest row is the account's when it's linked to it, or when it has the
 * account's confirmed email address and no other account
 * (listInvitedEventsForUser matches invitations the same way).
 */
async function partsFor(account: Account): Promise<EventParts> {
  const fields = "event_id, rsvp_status, token, email";
  const email = account.email?.trim() || null;
  const [byAccount, byEmail, coHosted, owned] = await Promise.all([
    supabaseAdmin.from("event_guests").select(fields).eq("profile_id", account.id),
    email
      ? supabaseAdmin.from("event_guests").select(fields).filter("email", ...emailFilter(email)).is("profile_id", null)
      : Promise.resolve({ data: [] as (PartGuestRow & { email: string | null })[], error: null }),
    supabaseAdmin.from("event_hosts").select("event_id").eq("user_id", account.id),
    supabaseAdmin.from("events").select("id").eq("owner_id", account.id),
  ]);
  const error = byAccount.error ?? byEmail.error ?? coHosted.error ?? owned.error;
  if (error) console.error("[shared-events] Failed to read an account's events:", error);

  return eventParts(
    [...(coHosted.data || []).map((h) => h.event_id as string), ...(owned.data || []).map((e) => e.id as string)],
    // Rows linked to the account come first and win, then ones with exactly its address.
    [...(byAccount.data || []), ...exactEmailFirst(byEmail.data || [], email ?? "")] as PartGuestRow[],
  );
}

type EventRow = Pick<
  EventDetails,
  "id" | "slug" | "title" | "event_type" | "event_date" | "start_time" | "end_time" | "time_zone"
> & { owner_id: string };

/**
 * Reads these events, a chunk at a time, only those on or after `from`
 * (YYYY-MM-DD) when it's given. Cancelled ones are left out: nobody went, and
 * nobody is going.
 */
async function readEvents(ids: string[], from?: string): Promise<EventRow[]> {
  const results = await Promise.all(
    inChunks(ids, CHUNK).map((chunk) => {
      const query = supabaseAdmin
        .from("events")
        .select("id, slug, title, event_type, event_date, start_time, end_time, time_zone, owner_id")
        .in("id", chunk)
        .is("cancelled_at", null);
      return from ? query.gte("event_date", from) : query;
    }),
  );
  const failed = results.find((result) => result.error);
  if (failed) console.error("[shared-events] Failed to read events:", failed.error);
  return results.flatMap((result) => (result.data || []) as EventRow[]);
}

/** An event as the viewer sees it, opening on their own part in it. */
function eventForViewer(event: EventRow, mine: EventParts): SharedEvent {
  const token = mine.tokens.get(event.id);
  return {
    id: event.id,
    title: event.title,
    eventType: event.event_type,
    eventDate: event.event_date,
    time: formatEventTime(event),
    // A host opens the event's own page. A guest opens the invitation on
    // their own guest link, so it shows their RSVP.
    href:
      mine.parts.get(event.id) === "host" || !token
        ? `/dashboard/events/${event.id}`
        : `/e/${event.slug}?g=${encodeURIComponent(token)}`,
  };
}

/**
 * The events `viewer` and `person` both went to or are going to, as the
 * viewer sees them on the person's profile: upcoming first, then past.
 * `today` is YYYY-MM-DD.
 */
export async function listSharedEvents(viewer: Account, person: Account, today: string): Promise<SharedEvent[]> {
  if (viewer.id === person.id) return [];
  const [mine, theirs] = await Promise.all([partsFor(viewer), partsFor(person)]);
  const ids = sharedEventIds(mine, theirs);
  if (ids.length === 0) return [];
  const events = (await readEvents(ids)).map((event) => eventForViewer(event, mine));
  return sortSharedEvents(events, today);
}

/** Guests who said yes to these events, and are known only by their email address. */
async function emailedGuestsGoing(eventIds: string[]): Promise<(PartGuestRow & { email: string })[]> {
  const rows: (PartGuestRow & { email: string })[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabaseAdmin
      .from("event_guests")
      .select("event_id, rsvp_status, token, email")
      .in("event_id", eventIds)
      .eq("rsvp_status", "yes")
      .is("profile_id", null)
      .not("email", "is", null)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    const page = (data || []) as (PartGuestRow & { email: string })[];
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

/**
 * The next event `viewer` has with each friend, for the Friends tab, soonest
 * first. Each opens the viewer's own part in it. `friends` are the accounts
 * that follow the viewer and are followed back, both approved. Anyone either
 * side blocked is left out here. `today` is YYYY-MM-DD.
 *
 * It starts from the events the viewer is going to, then looks for all the
 * friends on those at once, so nothing about a friend's other events is read.
 * Friends' ids and emails stay here: the page gets names, profile ids and
 * photos. Empty when something can't be read, so the rest of the tab shows.
 */
export async function listNextEventsTogether(
  viewer: Account,
  friends: { id: string; person: PersonSummary }[],
  today: string,
): Promise<EventWithFriends[]> {
  if (friends.length === 0) return [];
  try {
    const mine = await partsFor(viewer);
    const events = await readEvents([...mine.parts.keys()].filter((id) => goes(mine.parts.get(id))), today);
    if (events.length === 0) return [];
    // Two on the same day: the earlier one is next.
    const order = (event: EventRow) => `${event.start_time ?? "99"} ${event.title}`;
    events.sort((a, b) => order(a).localeCompare(order(b)));

    const eventIds = events.map((event) => event.id);
    const friendIds = friends.map((friend) => friend.id);
    const pairs = inChunks(eventIds, PAIR_CHUNK).flatMap((e) => inChunks(friendIds, PAIR_CHUNK).map((f) => [e, f] as const));
    const [blocks, hosts, linked, emailed] = await Promise.all([
      supabaseAdmin
        .from("user_blocks")
        .select("blocker_id, blocked_id")
        .or(`blocker_id.eq.${viewer.id},blocked_id.eq.${viewer.id}`),
      Promise.all(
        pairs.map(([e, f]) => supabaseAdmin.from("event_hosts").select("event_id, user_id").in("event_id", e).in("user_id", f)),
      ),
      // Every reply, not only yes: a row linked to the account wins over one
      // with its email address, whatever it says.
      Promise.all(
        pairs.map(([e, f]) =>
          supabaseAdmin
            .from("event_guests")
            .select("event_id, rsvp_status, token, profile_id")
            .in("event_id", e)
            .in("profile_id", f),
        ),
      ),
      Promise.all(inChunks(eventIds, CHUNK).map(emailedGuestsGoing)),
    ]);
    // Without the blocks, nobody can be ruled out, so name nobody.
    const error = [blocks, ...hosts, ...linked].find((result) => result.error)?.error;
    if (error) throw error;

    const blocked = new Set((blocks.data || []).flatMap((b) => [b.blocker_id as string, b.blocked_id as string]));
    const emailRows = emailed.flat();
    const emails = [...new Set(emailRows.map((row) => row.email.trim().toLowerCase()))];
    const byEmail = new Map(
      (await Promise.all(inChunks(emails, PAGE).map(accountsByEmail))).flatMap((accounts) => [...accounts]),
    );

    const hostedBy = new Map<string, string[]>();
    const guestRows = new Map<string, PartGuestRow[]>();
    const add = <T>(map: Map<string, T[]>, key: string, value: T) => map.set(key, [...(map.get(key) ?? []), value]);
    for (const event of events) add(hostedBy, event.owner_id, event.id);
    for (const row of hosts.flatMap((result) => result.data || [])) add(hostedBy, row.user_id as string, row.event_id as string);
    // Rows linked to the account come first and win, as in partsFor.
    for (const row of linked.flatMap((result) => (result.data || []) as (PartGuestRow & { profile_id: string })[])) {
      add(guestRows, row.profile_id, row);
    }
    for (const row of emailRows) {
      const accountId = byEmail.get(row.email.trim().toLowerCase());
      if (accountId) add(guestRows, accountId, row);
    }

    return nextEventsTogether(
      events.map((event) => eventForViewer(event, mine)),
      mine,
      friends
        .filter((friend) => friend.id !== viewer.id && !blocked.has(friend.id))
        .map((friend) => ({
          person: friend.person,
          parts: eventParts(hostedBy.get(friend.id) ?? [], guestRows.get(friend.id) ?? []),
        })),
      today,
    );
  } catch (error) {
    console.error("[shared-events] Failed to read events with friends:", error);
    return [];
  }
}

/**
 * The events a list is on, as its page shows them to a signed-in visitor who
 * isn't its owner: only the ones both the visitor and the list's owner are
 * invited to, where neither said no. Each opens on the visitor's own part:
 * the event's page for a host, their own guest link for a guest. Upcoming
 * first, then events with no date, then past ones. `today` is YYYY-MM-DD.
 *
 * Nothing about the owner leaves this function but which events pass. The
 * visitor already sees each of these events and the lists on it from their
 * own invitation.
 */
export async function listEventsOnListForViewer(
  registryId: string,
  viewer: Account,
  owner: Account,
  today: string,
): Promise<ListEventForViewer[]> {
  if (viewer.id === owner.id) return [];
  const { linked, guestLists } = await eventIdsForRegistry(registryId);
  if (linked.size === 0 && guestLists.size === 0) return [];
  const [mine, theirs] = await Promise.all([partsFor(viewer), partsFor(owner)]);
  const ids = eventIdsBothInvited([...linked, ...guestLists], mine, theirs);
  if (ids.length === 0) return [];
  const events = (await readEvents(ids)).map(
    (event): ListEventForViewer => ({
      ...eventForViewer(event, mine),
      part: mine.parts.get(event.id) as ListEventForViewer["part"],
    }),
  );
  return sortSharedEvents(events, today);
}

/** An account's id and its email address once confirmed, for matching guest rows by email. */
export async function accountForEvents(userId: string): Promise<Account | null> {
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email_confirmed_at ? (data.user.email ?? null) : null };
}
