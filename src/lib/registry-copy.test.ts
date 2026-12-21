// Run with: node --test src/lib/registry-copy.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { copyFor, giftProfileNameFor, honoreeDisplayName, LIST_OWNER, meansSelf, midSentence, namesItsOwner, ownersListName } from "./registry-copy.ts";

test("every kind of list says the same thing about an item its owner bought", () => {
  assert.equal(
    copyFor({ registryType: "personal", eventType: "birthday" }).coverItemFlavor("Alex"),
    "Alex already ordered this one, so there's no need to buy at a store.",
  );
  assert.equal(
    copyFor({ registryType: "baby" }).coverItemFlavor("Remi & Max"),
    "Remi & Max already ordered this one for baby, so there's no need to buy at a store.",
  );
  for (const input of [
    { registryType: "baby" as const },
    { registryType: "personal" as const },
    { registryType: "personal" as const, eventType: "wedding" as const },
  ]) {
    assert.equal(copyFor(input).coverItemAction, "Gift it by covering the cost directly to them.");
  }
});

test("every wishlist uses the same field names, whatever its occasion", () => {
  const plain = copyFor({ registryType: "personal" });
  for (const eventType of ["birthday", "christmas", "housewarming", "graduation", "other"] as const) {
    const copy = copyFor({ registryType: "personal", eventType });
    assert.deepEqual({ ...copy, titlePlaceholder: "" }, { ...plain, titlePlaceholder: "" }, eventType);
  }
  assert.equal(copyFor({ registryType: "personal", eventType: "wedding" }).eventDateLabel, "Wedding date");
});

test("honoreeDisplayName uses the list's names, then the fallback", () => {
  assert.equal(honoreeDisplayName({ honoree_names: " Alex ", parent_names: null }), "Alex");
  assert.equal(honoreeDisplayName({ honoree_names: "", parent_names: "Remi & Max" }), "Remi & Max");
  assert.equal(honoreeDisplayName({ honoree_names: null, parent_names: null }), LIST_OWNER);
  assert.equal(honoreeDisplayName({ honoree_names: "  ", parent_names: null }, "Dorothy"), "Dorothy");
});

test("a gift profile on a list for someone else never goes under the owner's name", () => {
  const list = { honoree_names: null, parent_names: null, registry_type: "personal" };
  assert.equal(giftProfileNameFor(list, "Dorothy"), "Dorothy");
  assert.equal(giftProfileNameFor(list, null), "this list's owner");
  const forToto = { ...list, settings: { for_child: true } };
  assert.equal(giftProfileNameFor(forToto, "Dorothy"), "the person this list is for");
  assert.equal(giftProfileNameFor({ ...forToto, honoree_names: "Toto" }, "Dorothy"), "Toto");
});

test("midSentence lowercases only the fallback", () => {
  assert.equal(midSentence(LIST_OWNER), "the list's owner");
  assert.equal(midSentence("Alex"), "Alex");
});

test("a wishlist's field asks who it's for", () => {
  assert.equal(copyFor({ registryType: "personal" }).honoreeLabel, "Who it's for");
  assert.equal(copyFor({ registryType: "personal", eventType: "birthday" }).honoreeLabel, "Who it's for");
  assert.equal(copyFor({ registryType: "personal", eventType: "wedding" }).honoreeLabel, "Couple");
  assert.equal(copyFor({ registryType: "baby" }).honoreeLabel, "Parent names");
});

test("only a wishlist the owner keeps for themselves starts with the owner's name", () => {
  assert.equal(namesItsOwner({ registry_type: "personal", event_type: null, settings: null }), true);
  assert.equal(namesItsOwner({ registry_type: "personal", event_type: "christmas", settings: { for_child: false } }), true);
  assert.equal(namesItsOwner({ registry_type: "personal", event_type: "wedding" }), false);
  assert.equal(namesItsOwner({ registry_type: "baby" }), false);
  assert.equal(namesItsOwner({ registry_type: "personal", settings: { for_child: true } }), false);
  assert.equal(namesItsOwner(null), false);
});

test("meansSelf catches words for the person typing, not names", () => {
  for (const typed of ["me", "Me!", " ME ", "myself", "Just me", "my wishlist", "I", "Me, myself & I"]) {
    assert.equal(meansSelf(typed), true, typed);
  }
  for (const typed of ["", "Mei", "Melanie", "Alex & me", "Maya", "Jamie"]) {
    assert.equal(meansSelf(typed), false, typed);
  }
});

test("a wishlist starts with the first word of the owner's account name", () => {
  assert.equal(ownersListName("Maya Lin"), "Maya");
  assert.equal(ownersListName("  Maya   Rose Lin "), "Maya");
  assert.equal(ownersListName("Maya"), "Maya");
  assert.equal(ownersListName("   "), null);
  assert.equal(ownersListName(null), null);
});
