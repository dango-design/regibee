// Sharing one item from a list: a link to the list's page with the item shown
// first, so someone can send a friend the one gift they could buy.
// Shared with the phone app (@shared/item-share), so it only imports other
// shared files.
//
// An item link is the list's own link with `?item=<id>` added. It opens for
// exactly the people the list's link opens for, so it follows the list's
// sharing setting with no rules of its own:
// - A private list has no link to share, so its items have none either.
// - A link-only or public list's item link opens for anyone who has it,
//   like the list's link does.
// - When the managers get the list a new link, old item links stop working
//   with the old list link (src/lib/list-links.ts).
// The item id says nothing on its own: without the list's slug it opens nothing.

import type { ListVisibility } from "./list-access";

/** The query parameter that names the shared item. */
export const ITEM_SHARE_PARAM = "item";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether a list's items can be shared: only when its link opens for others. */
export function canShareItems(visibility: ListVisibility): boolean {
  return visibility !== "private";
}

/** The path of an item's link: "/r/<slug>?item=<id>". */
export function itemSharePath(slug: string, itemId: string): string {
  return `/r/${slug}?${ITEM_SHARE_PARAM}=${encodeURIComponent(itemId)}`;
}

/** The item id from a page's `?item=`, or null when it's missing or isn't an id. */
export function sharedItemParam(value: unknown): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" && UUID.test(raw) ? raw.toLowerCase() : null;
}

/**
 * What a link's `?item=` points at on the page: the item when it's on the
 * list, "missing" when it names an item that isn't (deleted, or taken off
 * this list), and null when the link names no item.
 */
export function findSharedItem<T extends { id: string }>(items: readonly T[], param: unknown): T | "missing" | null {
  const id = sharedItemParam(param);
  if (!id) return null;
  return items.find((item) => item.id.toLowerCase() === id) ?? "missing";
}

/** The heading over the shared item at the top of the list's page. */
export const SHARED_ITEM_HEADING = "Shared with you";

/** What the page says when the shared item is no longer on the list. */
export const SHARED_ITEM_MISSING = "That item isn't on this list anymore.";

/** The text that goes with an item's link in a share sheet. */
export function itemShareMessage(itemTitle: string, listTitle: string): string {
  return `${itemTitle}, from ${listTitle}`;
}
