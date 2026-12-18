// Run with: node --test src/lib/event-gifts.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { giftNoteUse, giftsTabLabel, offersExchangeOnGiftsTab } from "./event-gifts.ts";
import { isRegistry } from "./occasions.ts";

const registry = { isRegistry: true };
const wishlist = { isRegistry: false };

test("the tab is called Registry only when every linked list is one", () => {
  assert.equal(giftsTabLabel([registry]), "Registry");
  assert.equal(giftsTabLabel([registry, registry]), "Registry");
  assert.equal(giftsTabLabel([registry, wishlist]), "Gifts");
  assert.equal(giftsTabLabel([wishlist]), "Gifts");
  assert.equal(giftsTabLabel([]), "Gifts");
  // An older server doesn't say what kind a list is.
  assert.equal(giftsTabLabel([{}]), "Gifts");
});

test("baby, wedding and new home lists are registries", () => {
  assert.equal(isRegistry("baby", null), true);
  assert.equal(isRegistry("personal", "wedding"), true);
  assert.equal(isRegistry("personal", "housewarming"), true);
  assert.equal(isRegistry("personal", "birthday"), false);
});

test("the note says where guests see it", () => {
  const use = (eventType: string, lists: { isRegistry?: boolean }[], everyoneGives = false) =>
    giftNoteUse({ eventType, lists, everyoneGives });
  assert.equal(use("baby_shower", [registry]), "Guests see this on the invitation, above the registry, and in invitation emails.");
  assert.equal(use("birthday", [wishlist, registry]), "Guests see this on the invitation, above the gift lists, and in invitation emails.");
  assert.equal(use("birthday", []), "Guests see this on the invitation and in invitation emails.");
  // At a potluck with no list, the email leaves gifts out unless the host adds them.
  assert.equal(use("potluck", []), "Guests see this on the invitation.");
  assert.equal(use("christmas", [], true), "Guests see this on the invitation, above everyone's wishlists.");
});

test("the Gifts tab offers an exchange only where it suits, before a list is linked or asked for", () => {
  const offers = (eventType: string, lists = 0, listRequests = 0, hasExchange = false) =>
    offersExchangeOnGiftsTab({ eventType, lists, listRequests, hasExchange });
  assert.equal(offers("christmas"), true);
  assert.equal(offers("christmas", 1), false);
  assert.equal(offers("christmas", 0, 1), false);
  assert.equal(offers("christmas", 0, 0, true), false);
  assert.equal(offers("baby_shower"), false);
  assert.equal(offers("wedding"), false);
});
