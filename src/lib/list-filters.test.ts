// Run with: node --test src/lib/list-filters.test.ts
//
// The search, filters and sort on someone else's list (src/lib/list-filters.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { filterListItems, NO_FILTERS, storeFilters, type FilterableItem, type ListFilters } from "./list-filters.ts";

function item(title: string, over: Partial<FilterableItem> = {}): FilterableItem {
  return { title, notes: null, external_url: null, price: null, is_essential: false, ...over };
}

const crib = item("Crib", { price: 240, external_url: "https://www.target.com/p/crib/-/A-1" });
const books = item("Board books", { price: 25, notes: "Any with foxes", external_url: "https://www.amazon.com/dp/B000000001" });
const duck = item("Bath duck", { price: 6, is_essential: true });
const quilt = item("Quilt");
const scooter = item("Scooter", { price: 25, is_essential: true, external_url: "https://www.target.com/p/scooter/-/A-2" });
const items = [crib, books, duck, quilt, scooter];

const titles = (filters: Partial<ListFilters>) => filterListItems(items, { ...NO_FILTERS, ...filters }).map((i) => i.title);

test("with nothing chosen, every item shows in the list's order", () => {
  assert.deepEqual(titles({}), ["Crib", "Board books", "Bath duck", "Quilt", "Scooter"]);
});

test("search looks in the name and the note, whatever the case", () => {
  assert.deepEqual(titles({ search: " FOX " }), ["Board books"]);
  assert.deepEqual(titles({ search: "crib" }), ["Crib"]);
});

test("a price filter keeps items at or under it, and drops ones with no price", () => {
  assert.deepEqual(titles({ price: "25" }), ["Board books", "Bath duck", "Scooter"]);
  assert.deepEqual(titles({ price: "250" }), ["Crib", "Board books", "Bath duck", "Scooter"]);
});

test("a store filter keeps that store's items", () => {
  assert.deepEqual(titles({ store: "target" }), ["Crib", "Scooter"]);
  assert.deepEqual(titles({ store: "target", price: "50" }), ["Scooter"]);
});

test("sorts keep ties in the list's order, and put items with no price last", () => {
  assert.deepEqual(titles({ sort: "most-wanted" }), ["Bath duck", "Scooter", "Crib", "Board books", "Quilt"]);
  assert.deepEqual(titles({ sort: "price-asc" }), ["Bath duck", "Board books", "Scooter", "Crib", "Quilt"]);
  assert.deepEqual(titles({ sort: "price-desc" }), ["Crib", "Board books", "Scooter", "Bath duck", "Quilt"]);
});

test("sorting leaves the list it was given alone", () => {
  const before = [...items];
  filterListItems(items, { ...NO_FILTERS, sort: "price-asc" });
  assert.deepEqual(items, before);
});

test("the store filter is offered only for items from two known stores or more", () => {
  assert.deepEqual(storeFilters([crib, scooter, duck]), []);
  assert.deepEqual(
    storeFilters(items).map((choice) => choice.value),
    ["any", "amazon", "target"],
  );
});
