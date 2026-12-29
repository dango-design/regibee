// Whether a product is already on a list: by its link, or by its barcode
// number when it's from another store.
//
// The website, the extension and the phone app all use this. Relative imports
// only, so the app and Node's test runner can load it.

import { cleanProductLink } from "./clean-link.ts";
import { normalizeGtin } from "./gtin.ts";
import { detectStore, storeItemKey } from "./retailers.ts";

/**
 * How two links are found to be the same item. At a store we know, it's the
 * product ID, so a registry link and a plain link match. Anywhere else it's
 * the address without its #fragment or its tracking (src/lib/clean-link.ts).
 */
export function itemMatchKey(raw: string | null | undefined): string | null {
  return exactMatchKey(raw && cleanProductLink(raw));
}

/**
 * itemMatchKey with the tracking still in it. Extensions from before links
 * were cleaned work out this one, so what the server answers them has both.
 */
export function exactMatchKey(raw: string | null | undefined): string | null {
  const key = storeItemKey(raw);
  if (key) return key;
  if (!raw) return null;
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return `url:${url.hostname.toLowerCase().replace(/^www\./, "")}${url.pathname.replace(/\/+$/, "")}${url.search}`;
  } catch {
    return null;
  }
}

/** Enough of an item to tell whether it's the same product. */
export interface MatchableItem {
  id: string;
  title: string;
  external_url: string | null;
  /** The product's barcode number (src/lib/gtin.ts). Missing from older servers' answers. */
  gtin?: string | null;
}

/** The item already on the list. */
export interface SameItem {
  id: string;
  title: string;
  /** "link" when it's the same page, "barcode" when it's the same product from another page. */
  by: "link" | "barcode";
  /** Where the one on the list is from: "Target", or "shop.example". Null when it has no link. */
  store: string | null;
}

function storeName(link: string | null): string | null {
  if (!link) return null;
  const store = detectStore(link);
  if (store) return store.name;
  try {
    return new URL(link).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/**
 * The item on the list that's the same product, or null. The same link comes
 * first. Without one, the same barcode number means the same product, down to
 * its color and size, whichever store it's from.
 */
export function findSameItem(
  items: MatchableItem[],
  product: { url?: string | null; gtin?: string | null },
): SameItem | null {
  const found = (item: MatchableItem, by: SameItem["by"]): SameItem => ({
    id: item.id,
    title: item.title,
    by,
    store: storeName(item.external_url),
  });
  const key = itemMatchKey(product.url);
  const linked = key ? items.find((item) => itemMatchKey(item.external_url) === key) : undefined;
  if (linked) return found(linked, "link");
  const gtin = normalizeGtin(product.gtin);
  const same = gtin ? items.find((item) => normalizeGtin(item.gtin) === gtin) : undefined;
  return same ? found(same, "barcode") : null;
}

/** What the add forms say about it. */
export function sameItemMessage(same: Pick<SameItem, "title" | "by" | "store">): string {
  return same.by === "barcode" && same.store
    ? `“${same.title}” from ${same.store} is the same product, and it's already on this list.`
    : `“${same.title}” is already on this list.`;
}
