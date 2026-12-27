// What's been bought from the owner's own registry at a store. Amazon shows
// guests how many of each item have been bought ("1 of 2 Purchased"), and the
// browser extension reads those counts, so Regibee's guests don't buy the same
// thing again. Only Amazon baby registries for now.
//
// The site and the extension share this file, so it imports nothing.

/** How often a list's page may ask the extension to read the store again. */
export const STORE_PURCHASES_EVERY_MS = 60 * 60 * 1000;
/** A small page on Amazon, opened in a background tab to read the registry from. */
export const AMAZON_READ_PAGE = "https://www.amazon.com/robots.txt";
/** More than any real registry holds. */
export const MAX_STORE_PURCHASES = 1000;

const MAX_BOUGHT = 99;

/** One item on the store's registry, and how many of it have been bought. */
export interface StorePurchase {
  /** Amazon's id for the item on the registry (`coliid` in its link). */
  itemId: string;
  /** The product's ASIN. */
  productId: string;
  bought: number;
}

/** POST /api/extension/purchases */
export interface StorePurchasesRequest {
  registryId: string;
  storeRegistryId: string;
  items: StorePurchase[];
}

/** Says only that the counts were saved. The list may hide them from whoever sent them. */
export interface StorePurchasesResponse {
  saved: true;
}

export function isAmazonRegistryId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Z0-9]{8,20}$/.test(value);
}

/** The registry, item and product an Amazon registry link names, or null for any other link. */
export function amazonRegistryLink(
  raw: string | null | undefined,
): { registryId: string; itemId: string; productId: string | null } | null {
  let url: URL;
  try {
    url = new URL((raw ?? "").trim());
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (host !== "amazon.com" && !host.endsWith(".amazon.com")) return null;
  const params = new Map([...url.searchParams].map(([key, value]) => [key.toLowerCase(), value.toUpperCase()]));
  const registryId = params.get("colid");
  const itemId = params.get("coliid");
  if (!isAmazonRegistryId(registryId) || !itemId) return null;
  const productId = url.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?=\/|$)/i)?.[1]?.toUpperCase() ?? null;
  return { registryId, itemId, productId };
}

/** The Amazon registries these links are from. */
export function amazonRegistryIds(urls: (string | null | undefined)[]): string[] {
  return [...new Set(urls.flatMap((url) => amazonRegistryLink(url)?.registryId ?? []))];
}

/** One count from a request, or null when it isn't usable. */
export function parseStorePurchase(raw: unknown): StorePurchase | null {
  if (!raw || typeof raw !== "object") return null;
  const { itemId, productId, bought } = raw as Record<string, unknown>;
  if (typeof itemId !== "string" || !/^[A-Z0-9]{5,30}$/.test(itemId)) return null;
  if (typeof productId !== "string" || !/^[A-Z0-9]{10}$/.test(productId)) return null;
  if (typeof bought !== "number" || !Number.isInteger(bought) || bought < 0) return null;
  return { itemId, productId, bought: Math.min(bought, MAX_BOUGHT) };
}

/**
 * Which list items the counts are for. An item matches only when its own link
 * is from that registry, so a friend's registry can't change this list. It
 * matches by Amazon's id for the item, then by product, for an item the owner
 * took off the registry and added again.
 *
 * An item that's no longer on the registry isn't here, so it keeps its last
 * count: owners take things off once they arrive.
 */
export function matchStorePurchases(
  listItems: { id: string; external_url: string | null }[],
  storeRegistryId: string,
  purchases: StorePurchase[],
): { itemId: string; bought: number }[] {
  const byItem = new Map(purchases.map((p) => [p.itemId, p]));
  const byProduct = new Map(purchases.map((p) => [p.productId, p]));
  return listItems.flatMap((item) => {
    const link = amazonRegistryLink(item.external_url);
    if (link?.registryId !== storeRegistryId) return [];
    const match = byItem.get(link.itemId) ?? (link.productId ? byProduct.get(link.productId) : undefined);
    return match ? [{ itemId: item.id, bought: match.bought }] : [];
  });
}

/**
 * The registries to read again on this visit: those never read, or last read
 * over an hour ago. `readAt` holds when each was last read. A registry that
 * was never read counts only on a baby list: wedding registries and Amazon
 * lists have the same kind of link, and the extension can't read those.
 */
export function storeReadsDue(
  storeRegistryIds: string[],
  readAt: Map<string, string>,
  isBabyList: boolean,
  now: number = Date.now(),
): string[] {
  return storeRegistryIds.filter((id) => {
    const at = readAt.get(id);
    return at ? now - Date.parse(at) >= STORE_PURCHASES_EVERY_MS : isBabyList;
  });
}
