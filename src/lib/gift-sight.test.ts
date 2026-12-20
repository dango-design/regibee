// Run with: node --test src/lib/gift-sight.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { giftSightText, leastVisible, type GiftSight } from "./gift-sight.ts";
import { LIST_OWNER } from "./registry-copy.ts";

const sight = (over: Partial<GiftSight>): GiftSight => ({ visibility: "full", eventTitle: null, secret: false, ...over });

test("an owner who sees everything sees who it's from", () => {
  assert.equal(giftSightText("Maya", sight({})), "Maya will see it's from you.");
  assert.equal(giftSightText("Maya", sight({ secret: true })), "Maya will see it's from Secret Santa, not you.");
});

test("a hidden gift is never said to be seen now", () => {
  assert.equal(
    giftSightText(LIST_OWNER, sight({ visibility: "hidden", eventTitle: "Maya's Party" })),
    "It's a surprise for now. The list's owner won't see your gift until the day after Maya's Party.",
  );
  assert.equal(
    giftSightText("Maya", sight({ visibility: "hidden" })),
    "It's a surprise for now. Maya won't see your gift yet.",
  );
  assert.equal(
    giftSightText("Maya", sight({ visibility: "hidden", secret: true })),
    "It's a surprise for now. Maya won't see your gift yet. It will say it's from Secret Santa, not you.",
  );
});

test("a gift of money isn't called a surprise, since the owner sees the payment", () => {
  assert.equal(
    giftSightText("Maya", sight({ visibility: "hidden", eventTitle: "Maya's Party" }), { paid: true }),
    "Maya won't see your gift on Regibee until the day after Maya's Party.",
  );
});

test("an owner who sees what's been gifted doesn't see who gave it", () => {
  assert.equal(
    giftSightText("Maya", sight({ visibility: "gifted", eventTitle: "Maya's Party" })),
    "Maya can see the gift on the list, but not who it's from until the day after Maya's Party.",
  );
  // A Secret Santa's name is never shown, so no day is given for it.
  assert.equal(
    giftSightText("Maya", sight({ visibility: "gifted", eventTitle: "Maya's Party", secret: true })),
    "Maya can see the gift on the list, but not who it's from.",
  );
});

test("leastVisible takes the list that hides the most", () => {
  assert.equal(leastVisible(["full", "gifted", "hidden"]), "hidden");
  assert.equal(leastVisible(["full", "gifted"]), "gifted");
  assert.equal(leastVisible(["full"]), "full");
});
