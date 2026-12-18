import { supabaseAdmin } from "@/lib/supabase-admin";
import { sameEmail } from "@/lib/email-address";
import { displayName } from "@/lib/profile-link";
import {
  eventCanHide,
  readReservationPrivacy,
  settingsAfterEventHold,
  settingsWaitingToRelease,
  settingsWithEventHold,
  showsEverythingAfterHold,
  type EventHold,
  type HoldableList,
  type HoldEvent,
} from "@/lib/gifts";
import { revealGiftsAfterEvents, type OpeningList } from "@/lib/gift-reveals-server";
import { revealMomentFor } from "@/lib/reveal";

// Events holding lists at hidden (settingsWithEventHold in src/lib/gifts.ts).
// Server code only.
//
// An event holds a list when the event hides gifts from the people they're
// for (events.hide_gifts, on by default), isn't cancelled, its day after
// hasn't come yet (or it has no date yet), and the list's owner put it there: they linked it, they
// host the event, the list was made for the event's list request, or it's
// their own wishlist on their RSVP. Someone else pasting a list's link never
// holds it. No event holds a registry (canBeHeldByEvent): its owner decides.
//
// The hold ends the day after the last such event (12:00 UTC, the same moment
// gifts are revealed), right after the job logs the reveal and emails the
// owner (src/lib/gift-reveals-server.ts). If a list stops being on any such event some other
// way, such as being taken off or the event being deleted, it waits a day
// first, in case that was a mistake.

/** How long a list off every event waits before its hold ends. */
export const RELEASE_WAIT_MS = 24 * 60 * 60 * 1000;

interface EventRow {
  id: string;
  title: string;
  event_date: string | null;
  owner_id: string;
  hide_gifts: boolean | null;
  cancelled_at: string | null;
}

/** An event a list is on, and whether it holds that list now or did until its day after. */
export interface ListEvent extends EventRow {
  /** The event hides gifts and the owner put the list there. */
  holds: boolean;
  /** Its day after hasn't come yet. */
  upcoming: boolean;
}

/** For each list, the events its owner put it on (see the rules above). */
export async function ownerEventsForLists(registryIds: string[], now: Date = new Date()): Promise<Map<string, ListEvent[]>> {
  const result = new Map<string, ListEvent[]>(registryIds.map((id) => [id, []]));
  if (registryIds.length === 0) return result;

  const [{ data: lists }, { data: links }, { data: wishlists }, { data: more }, { data: requests }] = await Promise.all([
    supabaseAdmin.from("registries").select("id, owner_id").in("id", registryIds),
    supabaseAdmin.from("event_registries").select("event_id, registry_id, linked_by").in("registry_id", registryIds),
    supabaseAdmin
      .from("event_guests")
      .select("event_id, wishlist_registry_id, profile_id, email")
      .in("wishlist_registry_id", registryIds),
    supabaseAdmin.from("event_guest_lists").select("guest_id, registry_id").in("registry_id", registryIds),
    supabaseAdmin.from("event_list_requests").select("event_id, registry_id").in("registry_id", registryIds),
  ]);
  const ownerOf = new Map((lists ?? []).map((l) => [l.id as string, l.owner_id as string]));

  // Two reads, not a join: event_guests and event_guest_lists have more than one link.
  const guestIds = [...new Set((more ?? []).map((m) => m.guest_id as string))];
  const { data: moreGuests } = guestIds.length
    ? await supabaseAdmin.from("event_guests").select("id, event_id, profile_id, email").in("id", guestIds)
    : { data: [] };
  const guestById = new Map((moreGuests ?? []).map((g) => [g.id as string, g]));

  // A guest's own wishlist: their account, or the email on their RSVP, is the
  // list owner's, as hideReservationsOnOwnWishlist decides.
  const ownerEmails = new Map<string, string | null>();
  const ownerEmail = async (ownerId: string) => {
    if (!ownerEmails.has(ownerId)) {
      const { data } = await supabaseAdmin.auth.admin.getUserById(ownerId);
      ownerEmails.set(ownerId, data.user?.email ?? null);
    }
    return ownerEmails.get(ownerId);
  };
  const isOwnersGuest = async (guest: { profile_id?: unknown; email?: unknown }, registryId: string) => {
    const owner = ownerOf.get(registryId);
    if (!owner) return false;
    if (guest.profile_id === owner) return true;
    const email = typeof guest.email === "string" ? guest.email : null;
    return email !== null && sameEmail(email, await ownerEmail(owner));
  };

  // Each link, with whether the owner made it themselves (or it's theirs another way).
  const pairs: { registryId: string; eventId: string; byOwner: boolean | "host" }[] = [];
  const requested = new Set((requests ?? []).map((r) => `${r.registry_id}:${r.event_id}`));
  for (const link of links ?? []) {
    const registryId = link.registry_id as string;
    const eventId = link.event_id as string;
    const byOwner = link.linked_by === ownerOf.get(registryId) || requested.has(`${registryId}:${eventId}`);
    pairs.push({ registryId, eventId, byOwner: byOwner || "host" });
  }
  for (const guest of wishlists ?? []) {
    const registryId = guest.wishlist_registry_id as string;
    pairs.push({ registryId, eventId: guest.event_id as string, byOwner: await isOwnersGuest(guest, registryId) });
  }
  for (const row of more ?? []) {
    const guest = guestById.get(row.guest_id as string);
    if (!guest) continue;
    const registryId = row.registry_id as string;
    pairs.push({ registryId, eventId: guest.event_id as string, byOwner: await isOwnersGuest(guest, registryId) });
  }

  const eventIds = [...new Set(pairs.map((p) => p.eventId))];
  if (eventIds.length === 0) return result;
  const [{ data: events }, { data: hosts }] = await Promise.all([
    supabaseAdmin.from("events").select("id, title, event_date, owner_id, hide_gifts, cancelled_at").in("id", eventIds),
    supabaseAdmin.from("event_hosts").select("event_id, user_id").in("event_id", eventIds),
  ]);
  const eventById = new Map((events ?? []).map((e) => [e.id as string, e as EventRow]));
  const hostsOf = new Map<string, Set<string>>();
  for (const event of events ?? []) hostsOf.set(event.id as string, new Set([event.owner_id as string]));
  for (const host of hosts ?? []) hostsOf.get(host.event_id as string)?.add(host.user_id as string);

  for (const pair of pairs) {
    const event = eventById.get(pair.eventId);
    if (!event) continue;
    const owner = ownerOf.get(pair.registryId);
    // A link someone else made counts when the list's owner hosts the event.
    const byOwner = pair.byOwner === "host" ? Boolean(owner && hostsOf.get(event.id)?.has(owner)) : pair.byOwner;
    if (!byOwner) continue;
    // An event with no date yet, such as a Secret Santa still being planned,
    // holds the list until it gets one, or the list comes off it.
    const upcoming = !event.event_date || revealMomentFor(event.event_date).getTime() > now.getTime();
    const holds = event.hide_gifts !== false && !event.cancelled_at;
    const list = result.get(pair.registryId)!;
    if (!list.some((e) => e.id === event.id)) list.push({ ...event, holds, upcoming });
  }
  return result;
}

/** The events holding each list now. */
export async function holdingEventsForLists(registryIds: string[], now: Date = new Date()): Promise<Map<string, ListEvent[]>> {
  const all = await ownerEventsForLists(registryIds, now);
  return new Map([...all].map(([id, events]) => [id, events.filter((e) => e.holds && e.upcoming)]));
}

/** Holds these lists for the events their owners put them on, where any hide gifts. */
export async function applyEventHolds(registryIds: string[], now: Date = new Date()): Promise<string[]> {
  const ids = [...new Set(registryIds)];
  if (ids.length === 0) return [];
  const [holding, { data: lists }] = await Promise.all([
    holdingEventsForLists(ids, now),
    supabaseAdmin.from("registries").select("id, registry_type, event_type, settings").in("id", ids),
  ]);
  const changed: string[] = [];
  for (const list of lists ?? []) {
    const events = holding.get(list.id as string) ?? [];
    const settings = settingsWithEventHold(list as HoldableList, events.map((e) => e.id), now);
    if (!settings) continue;
    const { error } = await supabaseAdmin.from("registries").update({ settings }).eq("id", list.id);
    if (error) console.error("[holds] Failed to hold a list:", error);
    else changed.push(list.id as string);
  }
  return changed;
}

/** Holds the lists on an event, for an event just made or changed. */
export async function applyEventHoldsForEvent(eventId: string, now: Date = new Date()): Promise<string[]> {
  return applyEventHolds(await listIdsOnEvents([eventId]), now);
}

/** Every list on these events, however it got there. */
async function listIdsOnEvents(eventIds: string[]): Promise<string[]> {
  if (eventIds.length === 0) return [];
  const [{ data: links }, { data: wishlists }, { data: guests }] = await Promise.all([
    supabaseAdmin.from("event_registries").select("registry_id").in("event_id", eventIds),
    supabaseAdmin
      .from("event_guests")
      .select("wishlist_registry_id")
      .in("event_id", eventIds)
      .not("wishlist_registry_id", "is", null),
    supabaseAdmin.from("event_guests").select("id").in("event_id", eventIds),
  ]);
  const guestIds = (guests ?? []).map((g) => g.id as string);
  const { data: more } = guestIds.length
    ? await supabaseAdmin.from("event_guest_lists").select("registry_id").in("guest_id", guestIds)
    : { data: [] };
  return [
    ...new Set([
      ...(links ?? []).map((l) => l.registry_id as string),
      ...(wishlists ?? []).map((w) => w.wishlist_registry_id as string),
      ...(more ?? []).map((m) => m.registry_id as string),
    ]),
  ];
}

/** A held list with no event holding it any more. */
interface EndedHold {
  id: string;
  settings: unknown;
  hold: EventHold;
  /** The last event the hold covers that's over. Null when the list came off its events some other way. */
  endedEventId: string | null;
}

/** The held lists that no event holds now. */
async function endedHolds(now: Date): Promise<EndedHold[]> {
  const { data: lists, error } = await supabaseAdmin
    .from("registries")
    .select("id, settings")
    .not("settings->event_hold", "is", null);
  if (error) throw new Error(`Couldn't read held lists: ${error.message}`);
  const heldLists = (lists ?? []).filter((l) => readReservationPrivacy(l.settings).event_hold);
  const eventsOf = await ownerEventsForLists(heldLists.map((l) => l.id as string), now);
  const ended: EndedHold[] = [];
  for (const list of heldLists) {
    const events = eventsOf.get(list.id as string) ?? [];
    if (events.some((e) => e.holds && e.upcoming)) continue;
    const hold = readReservationPrivacy(list.settings).event_hold!;
    // The last event the hold covers is over: the hold ends at its day after.
    // An event from before the hold doesn't count, so a list taken off its
    // events by mistake still waits its day.
    const covered = new Set(hold.events ?? []);
    // The id breaks a tie between two events on one day, so runs at the same
    // time pick the same one.
    const [last] = events
      .filter((e) => e.holds && covered.has(e.id))
      .sort((a, b) => b.event_date!.localeCompare(a.event_date!) || a.id.localeCompare(b.id));
    ended.push({ id: list.id as string, settings: list.settings, hold, endedEventId: last?.id ?? null });
  }
  return ended;
}

/**
 * The hourly job. It holds lists on events coming up that hide gifts. It
 * reveals the gifts of events that are over and emails the lists' owners
 * (revealGiftsAfterEvents). Then it ends holds whose events are over, or that
 * have been off every such event for a day.
 *
 * The reveal comes before the holds end, because a list that goes back to
 * showing everything would no longer count as hidden, and its owner would get
 * no email. When a reveal fails, the hold stays and the next run tries again.
 * Runs at the same time are safe: each tries every reveal before it ends a
 * hold, and only the run that logs a reveal sends its email.
 */
export async function processEventHolds(
  now: Date = new Date(),
): Promise<{ held: number; released: number; reveals: { revealed: number; emailed: number } }> {
  // Events whose day after hasn't come, everywhere on earth: today or later in UTC, and yesterday's.
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { data: events } = await supabaseAdmin
    .from("events")
    .select("id")
    .or(`event_date.gte.${yesterday},event_date.is.null`)
    .is("cancelled_at", null)
    .neq("hide_gifts", false);
  const held = await applyEventHolds(await listIdsOnEvents((events ?? []).map((e) => e.id as string)), now);

  const opening = new Map<string, OpeningList>();
  const toRelease = new Set<string>();
  for (const { id, settings, hold, endedEventId } of await endedHolds(now)) {
    if (!endedEventId) continue;
    toRelease.add(id);
    if (showsEverythingAfterHold(settings)) opening.set(id, { eventId: endedEventId, since: hold.since });
  }
  let reveals = { revealed: 0, emailed: 0 };
  try {
    const { failed, ...counts } = await revealGiftsAfterEvents(now, opening);
    reveals = counts;
    for (const id of failed) toRelease.delete(id);
  } catch (err) {
    console.error("[holds] Failed to reveal gifts:", err);
    toRelease.clear();
  }

  // Read the lists again: the emails take a while, and an owner may have
  // changed their settings meanwhile.
  let released = 0;
  for (const { id, settings: current, hold, endedEventId } of await endedHolds(now)) {
    let settings: Record<string, unknown> | null;
    if (endedEventId ? toRelease.has(id) : hold.idle_since && now.getTime() - Date.parse(hold.idle_since) >= RELEASE_WAIT_MS) {
      settings = settingsAfterEventHold(current, now);
      released++;
    } else if (endedEventId) {
      continue;
    } else {
      settings = settingsWaitingToRelease(current, now);
    }
    if (!settings) continue;
    const { error } = await supabaseAdmin.from("registries").update({ settings }).eq("id", id);
    if (error) console.error("[holds] Failed to end a hold:", error);
  }
  return { held: held.length, released, reveals };
}

/**
 * The events holding a list, as its owner's settings show them, with each
 * one's other hosts. None for a registry, which no event holds (eventCanHide).
 */
export async function holdEventsFor(registryId: string, ownerId: string, now: Date = new Date()): Promise<(HoldEvent & { id: string; hostIds: string[] })[]> {
  const [holding, { data: list }] = await Promise.all([
    holdingEventsForLists([registryId], now),
    supabaseAdmin.from("registries").select("registry_type, event_type, settings").eq("id", registryId).maybeSingle(),
  ]);
  const events = holding.get(registryId) ?? [];
  if (events.length === 0 || !list || !eventCanHide(list as HoldableList)) return [];
  const { data: cohosts } = await supabaseAdmin
    .from("event_hosts")
    .select("event_id, user_id")
    .in(
      "event_id",
      events.map((e) => e.id),
    );
  const hostIdsOf = new Map<string, string[]>();
  for (const event of events) hostIdsOf.set(event.id, [event.owner_id]);
  for (const host of cohosts ?? []) hostIdsOf.get(host.event_id as string)?.push(host.user_id as string);
  const everyone = [...new Set([...hostIdsOf.values()].flat())].filter((id) => id !== ownerId);
  const { data: profiles } = everyone.length
    ? await supabaseAdmin.from("profiles").select("id, full_name").in("id", everyone)
    : { data: [] };
  const nameOf = new Map((profiles ?? []).map((p) => [p.id as string, displayName(p as { full_name: string | null })]));
  return events.map((event) => {
    const hostIds = [...new Set(hostIdsOf.get(event.id) ?? [])].filter((id) => id !== ownerId);
    return {
      id: event.id,
      title: event.title,
      event_date: event.event_date,
      hostIds,
      hosts: hostIds.map((id) => nameOf.get(id)).filter((n): n is string => Boolean(n)),
    };
  });
}
