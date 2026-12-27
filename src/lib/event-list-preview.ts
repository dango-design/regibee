// The preview of a list on an event's invitation: how many items still need a
// giver, and a few of them to picture. getEventRegistries
// (src/lib/events-server.ts) loads the items and calls this.
//
// This file only imports files with no imports, so the unit tests can run it.

import { itemAsRevealed, withStoreBought, type StoreBought } from "./gifts.ts";
import { withElfsterGifts } from "./wishlist-import.ts";

export interface PreviewItem {
  id: string;
  title: string;
  image_url: string | null;
  price: number | null;
  quantity_needed: number;
  quantity_fulfilled: number;
  is_essential: boolean;
  is_parent_purchased: boolean | null;
}

/**
 * How many of a list's items still need a giver, and up to `limit` of them
 * for the preview. `elfsterGiven` is how many of each item have been given on
 * Elfster. Pass it only to someone who doesn't manage the list: Elfster never
 * shows owners what's been bought for them, so neither do we.
 *
 * `hiddenIds` are the items whose gifts the person looking mustn't see: they
 * own the list and hide what's been reserved (itemsHiddenFromOwner in
 * src/lib/list-items.ts). Those count only the gifts in `revealed`, the ones
 * already revealed to the owner (revealedGiftsOnItems in
 * src/lib/events-server.ts), as on the list's own page, so the preview doesn't
 * give the surprise away.
 *
 * `storeBought` is what was bought from the owner's store registry. It counts
 * for everyone but an owner whose gifts are hidden.
 */
export function listPreview(
  items: PreviewItem[],
  limit: number,
  elfsterGiven: Map<string, number> = new Map(),
  hiddenIds: Set<string> = new Set(),
  revealed: Map<string, { status: string; quantity?: number | null }[]> = new Map(),
  storeBought: Map<string, StoreBought> = new Map(),
): { itemsLeft: number; items: { id: string; title: string; image_url: string | null; price: number | null }[] } {
  const open = items
    .map((item) =>
      hiddenIds.has(item.id)
        ? itemAsRevealed(item, revealed.get(item.id) ?? [])
        : withStoreBought(withElfsterGifts(item, elfsterGiven), storeBought.get(item.id)),
    )
    .filter((item) => item.quantity_fulfilled < item.quantity_needed)
    // Most wanted first, then in list order.
    .sort((a, b) => Number(b.is_essential) - Number(a.is_essential));
  return {
    itemsLeft: open.length,
    // Items with a picture first: the preview is a row of pictures.
    items: [...open]
      .sort((a, b) => Number(Boolean(b.image_url)) - Number(Boolean(a.image_url)))
      .slice(0, limit)
      .map((item) => ({ id: item.id, title: item.title, image_url: item.image_url, price: item.price })),
  };
}
