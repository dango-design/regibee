import assert from "node:assert/strict";
import { test } from "node:test";
import { listPreview } from "./list-preview.ts";

const item = (i: number) => ({
  id: `item-${i}`,
  title: `Item ${i}`,
  price: 10,
  image_url: null,
  category_id: i < 3 ? "a" : "b",
  is_essential: false,
  // What the managers' page has and the preview must not carry.
  quantity_fulfilled: 1,
  notes: "Ask Glinda",
});
const list = {
  title: "Dorothy's Wishlist",
  kind: "Wishlist",
  isBaby: false,
  eventDate: "2027-01-01",
  fulfilledItems: 0,
  categories: ["a", "b", "c"].map((id, sort_order) => ({ id, name: id, sort_order, registry_id: "r" })),
};

test("the preview says nothing about gifts or notes", () => {
  const preview = listPreview({ ...list, items: [item(1)] });
  assert.deepEqual(Object.keys(preview.items[0]).sort(), ["category_id", "gift_art", "id", "image_url", "is_essential", "price", "title"]);
  assert.equal(JSON.stringify(preview).includes("Glinda"), false);
});

test("it has the first items, their categories and the whole count", () => {
  const preview = listPreview({ ...list, items: Array.from({ length: 40 }, (_, i) => item(i)) });
  assert.equal(preview.items.length, 12);
  assert.equal(preview.totalItems, 40);
  assert.deepEqual(preview.categories.map((c) => c.id), ["a", "b"]);
});

test("only a baby registry has a date", () => {
  assert.equal(listPreview({ ...list, items: [] }).eventDate, null);
  assert.equal(listPreview({ ...list, isBaby: true, items: [] }).eventDate, "2027-01-01");
});
