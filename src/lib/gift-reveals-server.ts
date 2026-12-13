import { supabaseAdmin } from "@/lib/supabase-admin";
import { notifyGiftsRevealed } from "@/lib/email";
import { hidesReservations } from "@/lib/gifts";
import { addDays, nextReveal, REVEAL_HOUR_UTC, revealedThroughForItem, revealMomentFor } from "@/lib/reveal";
import { getEventsForReveal, otherHidingLists } from "@/lib/events-server";
import { listsForItems } from "@/lib/list-items";

// The reveal. When a list hides what's been reserved from its owner
// and is linked to an event, its owner sees the gifts reserved before the
// event from the day after it (src/lib/reveal.ts). The database shows them
// as soon as the moment passes (gifts_revealed_through in
// 20261211075739_gift_check_ins.sql). This job logs each reveal in
// gift_reveals, which keeps it in place if the event is later moved or
// unlinked, and sends the owner one "your gifts are revealed" email. A
// cancelled event reveals nothing.
//
// processEventHolds (src/lib/event-holds-server.ts) calls it every hour, just
// before it ends the holds of events that are over. It has to come first: a
// list that goes back to showing everything no longer counts as hidden.

/** How far back the job looks, so a missed day or two still gets its reveal. */
const LOOKBACK_DAYS = 14;

/** A list whose event hold is about to end, and that then shows its owner everything. */
export interface OpeningList {
  /** The last event that held it. Its reveal is the one that sends the email. */
  eventId: string;
  /** When the hold started. The owner could already see gifts reserved before it. */
  since: string;
}

interface RevealedList {
  id: string;
  title: string;
  owner_id: string;
}

/** The lists linked to an event that hide reservations from their owners. */
async function hiddenListsFor(eventId: string): Promise<RevealedList[]> {
  const [links, wishlists, more] = await Promise.all([
    supabaseAdmin.from("event_registries").select("registry_id").eq("event_id", eventId),
    supabaseAdmin
      .from("event_guests")
      .select("wishlist_registry_id")
      .eq("event_id", eventId)
      .not("wishlist_registry_id", "is", null),
    // Guests' other lists (event_guest_lists).
    supabaseAdmin
      .from("event_guest_lists")
      .select("registry_id, event_guests!inner(event_id)")
      .eq("event_guests.event_id", eventId),
  ]);
  const linksError = links.error ?? wishlists.error ?? more.error;
  if (linksError) throw new Error(`Couldn't read an event's lists: ${linksError.message}`);
  const ids = [
    ...new Set([
      ...(links.data || []).map((l) => l.registry_id as string),
      ...(wishlists.data || []).map((w) => w.wishlist_registry_id as string),
      ...(more.data || []).map((m) => m.registry_id as string),
    ]),
  ];
  if (ids.length === 0) return [];
  const { data, error } = await supabaseAdmin.from("registries").select("id, title, owner_id, settings").in("id", ids);
  if (error) throw new Error(`Couldn't read an event's lists: ${error.message}`);
  return (data || [])
    .filter((r) => hidesReservations(r.settings))
    .map((r) => ({ id: r.id as string, title: r.title as string, owner_id: r.owner_id as string }));
}

/**
 * Gifts on a list, not cancelled, reserved before a moment, that the owner
 * now sees: not ones reserved through another event's invitation that hasn't
 * revealed its gifts yet (isGiftRevealed in src/lib/gifts.ts), and not ones
 * from the list's own link on an item another hiding list keeps back
 * (revealedThroughForItem). `since` leaves out gifts the owner could already
 * see.
 */
async function giftsBefore(
  { id: registryId, owner_id: ownerId }: RevealedList,
  before: string,
  now: Date,
  since?: string,
): Promise<number> {
  const after = since ?? new Date(0).toISOString();
  const [{ data: items }, { data: funds }] = await Promise.all([
    supabaseAdmin
      .from("purchases")
      .select("id, event_guest_id, registry_item_id, registry_items!registry_item_id!inner(registry_id)")
      .eq("registry_items.registry_id", registryId)
      .neq("status", "cancelled")
      .gte("created_at", after)
      .lt("created_at", before),
    supabaseAdmin
      .from("purchases")
      .select("id, event_guest_id, cash_funds!cash_fund_id!inner(registry_id)")
      .eq("cash_funds.registry_id", registryId)
      .neq("status", "cancelled")
      .gte("created_at", after)
      .lt("created_at", before),
  ]);
  const gifts = [...(items ?? []), ...(funds ?? [])] as {
    id: string;
    event_guest_id: string | null;
    registry_item_id?: string | null;
  }[];
  const itemIds = [...new Set(gifts.map((g) => g.registry_item_id).filter((id): id is string => Boolean(id)))];
  const { eventsByItem } = await otherHidingLists(await listsForItems(itemIds), registryId, ownerId);
  const keptBack = (gift: (typeof gifts)[number]) =>
    revealedThroughForItem(before, eventsByItem.get(gift.registry_item_id ?? "") ?? [], now) === null;
  const guestIds = [...new Set(gifts.map((g) => g.event_guest_id).filter((id): id is string => Boolean(id)))];
  if (guestIds.length === 0) return gifts.filter((g) => !keptBack(g)).length;

  // Two reads, not a join: event_guests and events have more than one link.
  const { data: guests } = await supabaseAdmin.from("event_guests").select("id, event_id").in("id", guestIds);
  const eventIds = [...new Set((guests ?? []).map((g) => g.event_id as string))];
  const { data: events } = eventIds.length
    ? await supabaseAdmin.from("events").select("id, event_date").in("id", eventIds)
    : { data: [] };
  const eventOf = new Map((guests ?? []).map((g) => [g.id as string, g.event_id as string]));
  const dateOf = new Map((events ?? []).map((e) => [e.id as string, e.event_date as string | null]));
  return gifts.filter((gift) => {
    const eventId = gift.event_guest_id ? eventOf.get(gift.event_guest_id) : undefined;
    const date = eventId ? dateOf.get(eventId) : null;
    // A gift reserved through an invitation waits only for that event.
    return date ? revealMomentFor(date).getTime() <= now.getTime() : !keptBack(gift);
  }).length;
}

async function ownerContact(ownerId: string): Promise<{ email: string; name: string } | null> {
  const [{ data: auth }, { data: profile }] = await Promise.all([
    supabaseAdmin.auth.admin.getUserById(ownerId),
    supabaseAdmin.from("profiles").select("full_name").eq("id", ownerId).maybeSingle(),
  ]);
  const email = auth.user?.email;
  if (!email || auth.user?.is_anonymous) return null;
  const name = (profile?.full_name as string | null)?.trim().split(/\s+/)[0] || "there";
  return { email, name };
}

/** An event whose day after has come. */
interface PastEvent {
  id: string;
  title: string;
  event_date: string;
}

/**
 * Reveals the hidden gifts of events whose day-after has come, and emails
 * each list's owner once, however many of its events are revealed together.
 * A cancelled event reveals nothing, as in gifts_revealed_through.
 * `opening` is the lists whose holds are about to end and that then show
 * everything, by id. Returns how many reveals were logged and emails sent,
 * and the ids of lists to try again: their reveals couldn't be saved, or
 * their events changed during the run. Throws when it can't read the events
 * or their lists.
 */
export async function revealGiftsAfterEvents(
  now: Date = new Date(),
  opening: Map<string, OpeningList> = new Map(),
): Promise<{ revealed: number; emailed: number; failed: string[] }> {
  // An event on day D reveals at 12:00 UTC on D + 1. So every event before
  // this date has revealed: the date it is at UTC-12, the last place on
  // earth to reach a new day.
  const lastPlaceToday = new Date(now.getTime() - REVEAL_HOUR_UTC * 60 * 60 * 1000).toISOString().slice(0, 10);
  const oldest = addDays(lastPlaceToday, -LOOKBACK_DAYS);
  const isDue = (date: string) => date < lastPlaceToday && date >= oldest;
  const { data, error } = await supabaseAdmin
    .from("events")
    .select("id, title, event_date")
    .is("cancelled_at", null)
    .lt("event_date", lastPlaceToday)
    .gte("event_date", oldest)
    // Last event first. The id breaks a tie between two events on one day, so
    // runs at the same time pick the same one.
    .order("event_date", { ascending: false })
    .order("id");
  if (error) throw new Error(`Couldn't read events to reveal: ${error.message}`);

  // Each list with its events, last one first.
  const lists = new Map<string, { list: RevealedList; events: PastEvent[] }>();
  for (const event of (data ?? []) as PastEvent[]) {
    for (const list of await hiddenListsFor(event.id)) {
      const entry = lists.get(list.id);
      if (entry) entry.events.push(event);
      else lists.set(list.id, { list, events: [event] });
    }
  }

  let revealed = 0;
  let emailed = 0;
  const failed: string[] = [];
  for (const { list, events } of lists.values()) {
    // A gift from the list's own link waits for the last event the list is
    // on, so another event still coming keeps the reveal for later. That
    // doesn't go for a list about to show everything: its owner sees those
    // gifts as soon as the hold ends.
    const opens = opening.get(list.id);
    const current = await getEventsForReveal(list.id);
    if (!opens && nextReveal(current, now)) continue;
    // An event moved, cancelled or linked since this run read them all leaves
    // the list to the next run. Otherwise this run could email about one event
    // and the next run about the other.
    const over = current.filter((event) => event.event_date && isDue(event.event_date)).map((event) => event.id);
    if (over.length !== events.length || events.some((event) => !over.includes(event.id))) {
      failed.push(list.id);
      continue;
    }
    // Claim the reveals first, all at once: ones an earlier run logged don't
    // come back, so they get no second email.
    const { data: claimed, error: claimError } = await supabaseAdmin
      .from("gift_reveals")
      .upsert(
        events.map((event) => ({
          event_id: event.id,
          registry_id: list.id,
          revealed_at: revealMomentFor(event.event_date).toISOString(),
        })),
        { onConflict: "event_id,registry_id", ignoreDuplicates: true },
      )
      .select("id, event_id");
    if (claimError) {
      console.error("[reveal] Failed to log a list's reveals:", claimError);
      failed.push(list.id);
      continue;
    }
    revealed += claimed?.length ?? 0;

    // One email for all of them, for the last event, or the last one that
    // held a list about to show everything.
    const last = opens ? events.find((event) => event.id === opens.eventId) : events[0];
    const claim = last && claimed?.find((row) => row.event_id === last.id);
    if (!last || !claim) continue;

    // A failure here skips this list's email, not the lists after it.
    const revealedAt = revealMomentFor(last.event_date).toISOString();
    const count = await giftsBefore(list, revealedAt, now, opens?.since).catch((error) => {
      console.error("[reveal] Failed to count a list's gifts:", error);
      return 0;
    });
    if (count === 0) continue;
    const owner = await ownerContact(list.owner_id);
    if (!owner) continue;
    const sent = await notifyGiftsRevealed({
      toEmail: owner.email,
      ownerName: owner.name,
      registryId: list.id,
      registryTitle: list.title,
      eventTitle: last.title,
      giftCount: count,
      showsEverything: Boolean(opens),
    });
    if (sent) {
      emailed++;
      await supabaseAdmin.from("gift_reveals").update({ emailed_at: new Date().toISOString() }).eq("id", claim.id);
    }
  }
  return { revealed, emailed, failed };
}
