// Links the browser extension swapped on its own.
//
// When a manager opens their registry at a store, the extension gives items
// already on Regibee the store's registry link in place of their plain one
// (PATCH /api/extension/items). The server keeps the link before and after in
// item_link_swaps, so the list's page can show what changed and put an old
// link back (LinkReview).
//
// An old link that was put back stays: the extension's next visit to the store
// leaves that item alone. "Use this registry link" in the extension, on the
// product's own page, still swaps it, since the owner asks for it there.
//
// No imports, so the unit tests (link-swaps.test.ts) and the phone app can
// use it.

/** An item's last swap, as item_link_swaps keeps it. */
export interface LinkSwap {
  item_id: string;
  from_url: string;
  to_url: string;
  reviewed_at: string | null;
}

/** Which link an item has now: the registry link, or the one before it. */
export type LinkSide = "before" | "after";

/** Null when the item has neither, because someone changed its link since. */
export function linkSide(swap: Pick<LinkSwap, "from_url" | "to_url">, link: string | null): LinkSide | null {
  if (link === swap.to_url) return "after";
  if (link === swap.from_url) return "before";
  return null;
}

/** Whether a manager put the old link back after the extension swapped it. */
export function turnedBack(swap: Pick<LinkSwap, "from_url" | "to_url"> | undefined, link: string | null): boolean {
  return Boolean(swap) && linkSide(swap!, link) === "before";
}

/**
 * The swaps to make, out of the ones the store's page allows. An item whose
 * old link was put back is left out when another item has the same product
 * (`key`), since the request is then for that one. On its own it's swapped:
 * the extension's visits to a registry never ask for it (the check route
 * leaves it out), so someone asked for it on the product's page.
 */
export function swapsToMake<T extends { id: string; key: string }>(swaps: T[], putBack: Set<string>): T[] {
  const others = new Set(swaps.filter((swap) => !putBack.has(swap.id)).map((swap) => swap.key));
  return swaps.filter((swap) => !putBack.has(swap.id) || !others.has(swap.key));
}

/** The one store these links are for, or null when there are several. */
function onlyStore(reviews: { storeName: string }[]): string | null {
  const names = new Set(reviews.map((review) => review.storeName));
  return names.size === 1 ? reviews[0].storeName : null;
}

/** The notice's heading, on the website and in the phone app. It stays true after a link is switched back. */
export function linkReviewHeading(reviews: { storeName: string }[]): string {
  const store = onlyStore(reviews);
  const link = store ? `${store} registry link` : "Registry link";
  return reviews.length === 1 ? `${link} added to 1 item` : `${link}s added to ${reviews.length} items`;
}

/** The sentence under the heading. */
export function linkReviewMessage(reviews: { storeName: string }[]): string {
  const store = onlyStore(reviews);
  const where = store ? `your ${store} registry` : "your store registries";
  return `Gifts bought through a registry link count toward ${where}.`;
}
