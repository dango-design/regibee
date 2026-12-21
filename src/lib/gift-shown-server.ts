// Server-only: whether a list's manager can see one gift, as the list's page
// shows it (loadListPage in src/lib/list-page.ts). An action that changes or
// answers a gift checks this first, so an owner who hides what's been reserved
// learns nothing from it.

import { eventRevealsFor, getGiftsRevealedThrough, loadItemReveals, otherHidingLists } from "@/lib/events-server";
import { isGiftRevealed, isItemGiftRevealed, reservationsHiddenFrom } from "@/lib/gifts";
import { itemsHiddenFromOwner } from "@/lib/list-items";
import { revealedThroughForItem } from "@/lib/reveal";

/** The columns of `purchases` this reads. */
export interface ShownGiftRow {
  /** Null for a gift to a gift fund. */
  registry_item_id: string | null;
  created_at: string;
  recorded_by: string | null;
  event_guest_id: string | null;
}

/**
 * `shown` is whether the manager sees the gift on this list's page. `hidden`
 * is whether the gift's item hides who gave what from them, on this list or
 * another one it's on, so they see only the gifts that have been revealed.
 *
 * `lists` is every list the gift's item is on.
 */
export async function giftShownToManager({
  gift,
  registry,
  lists,
  userId,
}: {
  gift: ShownGiftRow;
  registry: { id: string; owner_id: string; settings: unknown };
  lists: string[];
  userId: string;
}): Promise<{ shown: boolean; hidden: boolean }> {
  const itemId = gift.registry_item_id;
  if (!reservationsHiddenFrom(registry, userId, true)) {
    const hiddenElsewhere =
      registry.owner_id === userId && itemId !== null && (await itemsHiddenFromOwner([itemId], userId)).has(itemId);
    if (!hiddenElsewhere) return { shown: true, hidden: false };
    return { shown: isItemGiftRevealed(itemId, gift, await loadItemReveals([itemId], [gift], userId)), hidden: true };
  }
  const [listRevealedThrough, eventReveals, { eventsByItem }] = await Promise.all([
    getGiftsRevealedThrough(registry.id),
    eventRevealsFor([gift]),
    // Another list the item is on can still hide it (src/lib/reveal.ts).
    otherHidingLists(new Map(itemId ? [[itemId, lists]] : []), registry.id, userId),
  ]);
  const revealedThrough = revealedThroughForItem(listRevealedThrough, (itemId && eventsByItem.get(itemId)) || []);
  const shown = isGiftRevealed(gift.created_at, revealedThrough, {
    recorded: Boolean(gift.recorded_by) && gift.recorded_by === registry.owner_id,
    eventRevealAt: gift.event_guest_id ? eventReveals.get(gift.event_guest_id) : null,
  });
  return { shown, hidden: true };
}
