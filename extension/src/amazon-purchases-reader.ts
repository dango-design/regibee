// Reads how many of each item have been bought from an Amazon baby registry.
//
// The owner's own page doesn't have to say, but the page guests see
// (/baby-reg/<id>) shows "1 of 2 Purchased" on every item. That page starts
// with only what's still needed, and asks /baby-reg/visitor-view-load-more-items
// for the rest, a page at a time. This asks the same way, with no filter, as
// Amazon's own "Clear filters" does.
//
// It runs in a page on amazon.com, either from the content script or through
// chrome.scripting, which copies only this function. So everything it uses is
// inside it. It returns null when anything looks different from what it
// expects: a wrong count would hide a gift someone could still give.

import type { StorePurchase } from "@/lib/store-purchases";

export async function readAmazonPurchases(registryId: string): Promise<StorePurchase[] | null> {
  const MAX_PAGES = 40;
  const TIMEOUT_MS = 15_000;

  const get = async (path: string, body?: URLSearchParams): Promise<Document | null> => {
    const response = await fetch(path, {
      method: body ? "POST" : "GET",
      body,
      credentials: "same-origin",
      headers: body ? { "X-Requested-With": "XMLHttpRequest" } : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok ? new DOMParser().parseFromString(await response.text(), "text/html") : null;
  };

  // What the page sends back to ask for its next items.
  const stateOf = (page: Document): Record<string, unknown> | null => {
    for (const script of page.querySelectorAll("script[data-a-state]")) {
      if (!script.getAttribute("data-a-state")?.includes("gridViewParam")) continue;
      const state: unknown = JSON.parse(script.textContent ?? "");
      return state && typeof state === "object" ? (state as Record<string, unknown>) : null;
    }
    return null;
  };

  try {
    const first = await get(`/baby-reg/${registryId}`);
    let state = first && stateOf(first);
    if (!state || state.registryId !== registryId) return null;
    state = { ...state, filters: "", paginationKey: "", lastItemCategory: "", lastItemExternal: false };

    const items = new Map<string, StorePurchase>();
    const asked = new Set<string>();
    for (let count = 0; count < MAX_PAGES; count++) {
      const body = new URLSearchParams();
      for (const [key, value] of Object.entries(state)) {
        if (value !== null && value !== undefined) body.set(key, String(value));
      }
      const page = await get("/baby-reg/visitor-view-load-more-items", body);
      if (!page) return null;
      for (const card of page.querySelectorAll("[itemid][asin]")) {
        // An item that's all bought has a second label, "0 NEEDED".
        const labels = [...card.querySelectorAll(".br-vv-item-card-header-quantity-need-text")];
        const bought = (labels.length > 0 ? labels : [card])
          .map((label) => label.textContent?.match(/(\d+)\s+of\s+\d+\s+purchased/i))
          .find(Boolean);
        const itemId = card.getAttribute("itemid");
        const productId = card.getAttribute("asin");
        // A card with no count, such as a gift card, says nothing either way.
        if (bought && itemId && productId) items.set(itemId, { itemId, productId, bought: Number(bought[1]) });
      }
      const next = stateOf(page);
      const key = String(next?.paginationKey ?? "");
      if (!key) return items.size > 0 ? [...items.values()] : null;
      // The same page again would never end.
      if (asked.has(key)) return null;
      asked.add(key);
      state = { ...state, ...next, filters: "" };
    }
    return null;
  } catch {
    return null;
  }
}
