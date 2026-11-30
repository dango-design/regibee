// Reads the Babylist registry the owner has open, for the popup's import
// screen. The popup runs it in the page with chrome.scripting.executeScript
// only after the owner clicks the toolbar button, under activeTab. The
// extension has no other access to babylist.com.
//
// Babylist's page has no item links in its HTML: it loads the items from its
// own API after the page opens. So this asks the same API, from the page, as
// whoever is signed in there:
//
//   GET /api/v3/registries/<slug>                         → { registry: { id, title } }
//   GET /api/v3/registries/<id>/reg_items?limit=&offset=  → { reg_items: { <item id>: {…} } }
//
// Checked on a real registry on 2026-11-30, signed in as one of its owners.
// Each item has `url`: Babylist's own product page
// (/gp/<slug>/<id>/<id>) for things Babylist sells, or the shop's page for
// things added from another site. Its `offers` hold tracking links to other
// shops, which aren't used. Only items whose `item_type` is "product" are
// read: gift cards, cash funds, favors and links to other registries aren't
// things a guest buys from a link.
//
// Babylist's page doesn't show owners what's been bought for them, but its
// API sends `quantity_purchased`. This never reads it, so nothing here can
// give a gift away.
//
// Chrome copies this function into the page by its source text, so it must
// not use anything from outside its own body: no imports, no shared helpers.
// Types are fine, since they're gone by then.

import type { WishlistPage } from "./elfster-reader";

export async function readBabylistRegistry(): Promise<WishlistPage> {
  const page: WishlistPage = { site: "babylist", isWishlist: false, wishlistId: null, title: null, items: [], wishes: [], received: 0, failed: false };
  // The same pages babylistListSlug (src/lib/wishlist-import.ts) accepts.
  if (location.protocol !== "https:") return page;
  const slug = `${location.hostname}${location.pathname}`.match(
    /^(?:(?:www\.)?babylist\.com\/list|my\.babylist\.com)\/([a-z0-9][a-z0-9-]{0,99})\/?$/i
  )?.[1];
  if (!slug) return page;
  page.isWishlist = true;

  const PAGE_SIZE = 50;
  const MAX_PAGES = 20;
  const clean = (text: unknown) => (typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "");
  const link = (raw: unknown, protocols: string[]) => {
    if (typeof raw !== "string" || !raw.trim() || raw.length > 2000) return null;
    try {
      const url = new URL(raw.trim(), location.origin);
      return protocols.includes(url.protocol) ? url.toString() : null;
    } catch {
      return null;
    }
  };
  const get = async (path: string): Promise<unknown> => {
    const response = await fetch(path, { credentials: "same-origin", headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`Babylist answered ${response.status}.`);
    return response.json();
  };

  type Item = Record<string, unknown>;
  const items: Item[] = [];
  try {
    const answer = (await get(`/api/v3/registries/${encodeURIComponent(slug.toLowerCase())}`)) as { registry?: Item } | null;
    const registry = answer?.registry;
    const id = registry?.id;
    if (typeof id !== "number" && typeof id !== "string") throw new Error("Babylist sent no registry.");
    page.title = clean(registry?.title).slice(0, 300) || null;

    const seen = new Set<string>();
    for (let index = 0; index < MAX_PAGES; index++) {
      const batch = (await get(
        `/api/v3/registries/${encodeURIComponent(String(id))}/reg_items?limit=${PAGE_SIZE}&offset=${index * PAGE_SIZE}`
      )) as { reg_items?: unknown } | null;
      const raw = batch?.reg_items;
      // An object keyed by item id. Take a list too, in case that changes.
      const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? Object.values(raw) : null;
      if (!list) throw new Error("Babylist's answer had no items.");
      let fresh = 0;
      for (const item of list as Item[]) {
        if (!item || typeof item !== "object") continue;
        const key = String(item.id ?? `${items.length}`);
        if (seen.has(key)) continue;
        seen.add(key);
        items.push(item);
        fresh++;
      }
      // A short page is the last one. No new items means the offset was ignored.
      if (list.length < PAGE_SIZE || fresh === 0) break;
    }
  } catch {
    page.failed = true;
    return page;
  }

  for (const item of items) {
    if (item.item_type !== "product") continue;
    // Hidden from guests on Babylist, so not for guests on Regibee either.
    if (item.private === true) continue;
    const title = clean(item.title).slice(0, 300);
    if (!title) continue;
    const wanted = typeof item.quantity === "number" && Number.isInteger(item.quantity) ? item.quantity : 1;
    const price = typeof item.price === "number" && Number.isFinite(item.price) && item.price > 0 ? item.price : null;
    const notes = typeof item.description === "string" ? item.description.trim().slice(0, 1000) : "";
    const id = item.id;
    const wish = {
      url: link(item.url, ["https:", "http:"]),
      title,
      price: price === null ? null : Math.round(price * 100) / 100,
      imageUrl: link(item.img_url, ["https:"]),
      quantity: Math.min(Math.max(wanted, 1), 99),
      notes: notes || null,
      isEssential: item.is_favorite === true,
      wishId: typeof id === "number" || (typeof id === "string" && id.length <= 100) ? String(id) : null,
      received: 0,
      given: 0,
    };
    page.items.push(wish);
    page.wishes.push(wish);
  }
  return page;
}
