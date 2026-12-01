// Run with: node --test src/lib/store-item-name.test.ts
//
// Taking prices off the names read from store registry pages (src/lib/store-item-name.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { withoutPriceTail } from "./store-item-name.ts";

test("takes off Pottery Barn Kids' sale and suggested prices", () => {
  assert.equal(
    withoutPriceTail("Wheaton Stripe Boppy Pillow Cover, Natural . Sugg. Price $49 . Sale $13.97"),
    "Wheaton Stripe Boppy Pillow Cover, Natural",
  );
});

test("takes off Pottery Barn Kids' plain price", () => {
  assert.equal(
    withoutPriceTail("Heirloom Lion Baby Blanket, Stroller Blanket, Taupe . Price:$85"),
    "Heirloom Lion Baby Blanket, Stroller Blanket, Taupe",
  );
});

test("takes off other ways of writing a price", () => {
  assert.equal(withoutPriceTail("Crib Sheet - Sale $19.99"), "Crib Sheet");
  assert.equal(withoutPriceTail("Crib Sheet | Reg. Price: $29"), "Crib Sheet");
  assert.equal(withoutPriceTail("Crib Sheet Now $1,299.00"), "Crib Sheet");
});

test("leaves names without a price as they are", () => {
  for (const name of [
    "Fisher-Price Baby's Bouncer",
    "Price Pfister Faucet",
    "Sale-Ready Stroller",
    "Boppy Nursing Pillow, Gray",
    "$50 Gift Card",
    "Hatch Restore 3",
  ]) {
    assert.equal(withoutPriceTail(name), name);
  }
});
