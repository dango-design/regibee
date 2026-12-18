// The search, filters and sort a guest has on someone else's list. The
// website's guest page (src/components/public-registry-grid.tsx) and the
// phone app's list screen (mobile/src/app/r/[slug].tsx) both use this, so
// they offer the same choices and show the same items for each.

import { detectStore, STORES, type StoreId, type StoreInfo } from "./retailers.ts";

/** What a filter or sort needs to know about an item. */
export interface FilterableItem {
  title: string;
  notes: string | null;
  external_url: string | null;
  price: number | null;
  is_essential: boolean;
}

export type StoreFilter = StoreId | "any";
export type PriceFilter = "any" | "25" | "50" | "100" | "250";
export type ListSort = "default" | "most-wanted" | "price-asc" | "price-desc";

export interface ListFilters {
  search: string;
  store: StoreFilter;
  price: PriceFilter;
  sort: ListSort;
}

/** Every item, in the list's own order. */
export const NO_FILTERS: ListFilters = { search: "", store: "any", price: "any", sort: "default" };

export const PRICE_FILTERS: { value: PriceFilter; label: string; max: number }[] = [
  { value: "any", label: "Any price", max: Infinity },
  { value: "25", label: "Under $25", max: 25 },
  { value: "50", label: "Under $50", max: 50 },
  { value: "100", label: "Under $100", max: 100 },
  { value: "250", label: "Under $250", max: 250 },
];

export const LIST_SORTS: { value: ListSort; label: string }[] = [
  { value: "default", label: "Default order" },
  { value: "most-wanted", label: "Most wanted first" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
];

export const NO_MATCHES = "No items match your filters.";
export const CLEAR_FILTERS = "Clear filters";

/** The store filter's choices. Empty unless the items come from at least two stores Regibee knows. */
export function storeFilters(items: readonly Pick<FilterableItem, "external_url">[]): { value: StoreFilter; label: string }[] {
  const found = new Set(items.map((item) => detectStore(item.external_url)?.id));
  const stores: StoreInfo[] = STORES.filter((store) => found.has(store.id));
  if (stores.length < 2) return [];
  return [{ value: "any", label: "Any store" }, ...stores.map((store) => ({ value: store.id, label: store.name }))];
}

/** Compares two prices, lowest first, with an item that has no price last either way. */
function comparePrices(a: number | null, b: number | null, direction: 1 | -1): number {
  if (a === null || b === null) return (a === null ? 1 : 0) - (b === null ? 1 : 0);
  return (a - b) * direction;
}

/**
 * The items that match, in the chosen order. Ties keep the order they came
 * in, which is the list's own. An item with no price matches only "Any price".
 */
export function filterListItems<T extends FilterableItem>(items: readonly T[], filters: ListFilters): T[] {
  const query = filters.search.trim().toLowerCase();
  const max = PRICE_FILTERS.find((choice) => choice.value === filters.price)?.max ?? Infinity;
  const matching = items.filter((item) => {
    if (query && !`${item.title} ${item.notes ?? ""}`.toLowerCase().includes(query)) return false;
    if (max !== Infinity && (item.price ?? Infinity) > max) return false;
    return filters.store === "any" || detectStore(item.external_url)?.id === filters.store;
  });
  switch (filters.sort) {
    case "most-wanted":
      return matching.sort((a, b) => Number(b.is_essential) - Number(a.is_essential));
    case "price-asc":
      return matching.sort((a, b) => comparePrices(a.price, b.price, 1));
    case "price-desc":
      return matching.sort((a, b) => comparePrices(a.price, b.price, -1));
    default:
      return matching;
  }
}
