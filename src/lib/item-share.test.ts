// Run with: node --test src/lib/item-share.test.ts
// Node runs TypeScript directly since version 23.6.

import { test } from "node:test";
import assert from "node:assert/strict";
import { canShareItems, findSharedItem, itemShareMessage, itemSharePath, sharedItemParam } from "./item-share.ts";

const ID = "5b1f0c2e-8a7d-4c3b-9e21-0f6a4d2b7c19";

test("only a list whose link opens for others has item links", () => {
  assert.equal(canShareItems("private"), false);
  assert.equal(canShareItems("link"), true);
  assert.equal(canShareItems("public"), true);
});

test("an item link is the list's link with the item added", () => {
  assert.equal(itemSharePath("baby-shower-abc123def456", ID), `/r/baby-shower-abc123def456?item=${ID}`);
});

test("the item param takes only an id", () => {
  assert.equal(sharedItemParam(ID), ID);
  assert.equal(sharedItemParam(ID.toUpperCase()), ID);
  assert.equal(sharedItemParam([ID, "other"]), ID);
  assert.equal(sharedItemParam(undefined), null);
  assert.equal(sharedItemParam(""), null);
  assert.equal(sharedItemParam("not-an-id"), null);
  assert.equal(sharedItemParam(`${ID}x`), null);
});

test("the shared item is found on the list, or reported missing", () => {
  const items = [{ id: ID, title: "Stroller" }, { id: "00000000-0000-4000-8000-000000000000", title: "Crib" }];
  assert.deepEqual(findSharedItem(items, ID), items[0]);
  assert.equal(findSharedItem(items, "9c1f0c2e-8a7d-4c3b-9e21-0f6a4d2b7c19"), "missing");
  assert.equal(findSharedItem(items, undefined), null);
  assert.equal(findSharedItem(items, "junk"), null);
});

test("the share text names the item and the list", () => {
  assert.equal(itemShareMessage("Stroller", "Sam's baby registry"), "Stroller, from Sam's baby registry");
});
