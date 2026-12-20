import { supabaseAdmin } from "@/lib/supabase-admin";
import { revealedGiftsOnItems } from "@/lib/events-server";
import { isUuid } from "@/lib/extension";
import { giftVisibility, type GiftVisibility } from "@/lib/gifts";
import { leastVisible, type GiftSight } from "@/lib/gift-sight";
import { listsForItems } from "@/lib/list-items";
import { revealMomentFor } from "@/lib/reveal";

// What a list's owner sees of a guest's gift, for the guest's own emails and
// gift dialogs (src/lib/gift-sight.ts). Server only. Everything here returns
// null or nothing when it can't be read, and the guest is then told nothing
// about who sees the gift.

/** One gift, as the owner of these lists sees it now. `listIds` is every list the gift shows on. */
export async function loadGiftSight(opts: {
  listIds: string[];
  /** purchases.event_guest_id: set when the gift came through an event's invitation. */
  eventGuestId: string | null;
  secret: boolean;
  /** An item's gift that may be from a while ago, so it may have been revealed since. */
  given?: { purchaseId: string; itemId: string };
}): Promise<GiftSight | null> {
  const [{ data: lists, error }, eventTitle] = await Promise.all([
    supabaseAdmin.from("registries").select("owner_id, settings").in("id", opts.listIds),
    unrevealedEventTitle(opts.eventGuestId),
  ]);
  if (error || !lists?.length) {
    console.error("[gifts] Failed to read what a list's owner sees:", error);
    return null;
  }
  const visibility = leastVisible(lists.map((l) => giftVisibility(l.settings)));
  if (opts.given && visibility !== "full") {
    const { purchaseId, itemId } = opts.given;
    const revealed = (await revealedGiftsOnItems([itemId], lists[0].owner_id as string)).get(itemId) ?? [];
    if (revealed.some((gift) => gift.id === purchaseId)) return { visibility: "full", eventTitle: null, secret: opts.secret };
  }
  return { visibility, eventTitle, secret: opts.secret };
}

/**
 * A new gift on this list, and on each of its items where the answer differs:
 * an item can also be on another of the owner's lists, which hides more.
 */
export async function loadListSights(opts: {
  list: { id: string; settings: unknown };
  itemIds: string[];
  /** The visitor's row on the guest list of the event they came from. */
  eventGuestId: string | null;
  secret: boolean;
}): Promise<{ list: GiftSight | null; items: Record<string, GiftSight> }> {
  try {
    const [eventTitle, others] = await Promise.all([
      unrevealedEventTitle(opts.eventGuestId),
      otherListLevels(opts.list, opts.itemIds),
    ]);
    const list: GiftSight = { visibility: giftVisibility(opts.list.settings), eventTitle, secret: opts.secret };
    const items: Record<string, GiftSight> = {};
    for (const [itemId, levels] of others) {
      const visibility = leastVisible([list.visibility, ...levels]);
      if (visibility !== list.visibility) items[itemId] = { ...list, visibility };
    }
    return { list, items };
  } catch (err) {
    console.error("[gifts] Failed to read what a list's owner sees:", err);
    return { list: null, items: {} };
  }
}

/** The visitor's own gifts, by item id. `purchases` is the purchase id for each item. */
export async function loadMyGiftSights(purchases: Record<string, string>): Promise<Record<string, GiftSight>> {
  const ids = Object.values(purchases);
  if (ids.length === 0) return {};
  try {
    const [{ data: rows, error }, listsByItem] = await Promise.all([
      supabaseAdmin.from("purchases").select("id, registry_item_id, event_guest_id, hide_giver").in("id", ids),
      listsForItems(Object.keys(purchases)),
    ]);
    if (error) throw error;
    const sights = await Promise.all(
      (rows ?? []).map(async (row) => {
        const itemId = row.registry_item_id as string;
        const sight = await loadGiftSight({
          listIds: listsByItem.get(itemId) ?? [],
          eventGuestId: row.event_guest_id as string | null,
          secret: !!row.hide_giver,
          given: { purchaseId: row.id as string, itemId },
        });
        return [itemId, sight] as const;
      }),
    );
    return Object.fromEntries(sights.filter((entry): entry is [string, GiftSight] => entry[1] !== null));
  } catch (err) {
    console.error("[gifts] Failed to read what a list's owner sees of a guest's gifts:", err);
    return {};
  }
}

/** For each item that's on more of the owner's lists than this one, how much those show. */
async function otherListLevels(list: { id: string; settings: unknown }, itemIds: string[]): Promise<Map<string, GiftVisibility[]>> {
  const result = new Map<string, GiftVisibility[]>();
  // No other list can hide more than this one does.
  if (giftVisibility(list.settings) === "hidden") return result;
  const listsByItem = await listsForItems(itemIds);
  const otherIds = [...new Set([...listsByItem.values()].flat())].filter((id) => id !== list.id);
  if (otherIds.length === 0) return result;
  const { data, error } = await supabaseAdmin.from("registries").select("id, settings").in("id", otherIds);
  if (error) throw error;
  const levels = new Map((data ?? []).map((l) => [l.id as string, giftVisibility(l.settings)]));
  for (const [itemId, ids] of listsByItem) {
    result.set(itemId, ids.flatMap((id) => levels.get(id) ?? []));
  }
  return result;
}

/** The title of a guest's event, if its day after is still to come. Null otherwise. */
async function unrevealedEventTitle(guestId: string | null): Promise<string | null> {
  if (!guestId || !isUuid(guestId)) return null;
  // Two reads, not a join: event_guests and events have more than one link.
  const { data: guest } = await supabaseAdmin.from("event_guests").select("event_id").eq("id", guestId).maybeSingle();
  if (!guest) return null;
  const { data: event } = await supabaseAdmin
    .from("events")
    .select("title, event_date, cancelled_at")
    .eq("id", guest.event_id)
    .maybeSingle();
  if (!event?.event_date || event.cancelled_at) return null;
  return revealMomentFor(event.event_date as string).getTime() > Date.now() ? (event.title as string) : null;
}
