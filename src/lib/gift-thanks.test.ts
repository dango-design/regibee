import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_THANKS_LENGTH, canThankGift, cleanThanks, thanksLine } from "./gift-thanks.ts";

const given = { status: "purchased", buyer_email: "glinda@example.com" };

test("a gift that was given can be thanked", () => {
  assert.equal(canThankGift(given), true);
});

test("a reservation, a cancelled gift and one with no email can't", () => {
  assert.equal(canThankGift({ ...given, status: "reserved" }), false);
  assert.equal(canThankGift({ ...given, status: "cancelled" }), false);
  assert.equal(canThankGift({ ...given, buyer_email: null }), false);
  assert.equal(canThankGift({ ...given, buyer_email: " " }), false);
});

test("a Secret Santa can't be thanked", () => {
  assert.equal(canThankGift({ ...given, hide_giver: true }), false);
});

test("a gift a manager marked can be thanked when it has an email", () => {
  // Pages pass the whole gift, which says whether a manager marked it.
  const marked = { ...given, recorded: true };
  assert.equal(canThankGift(marked), true);
  assert.equal(canThankGift({ ...marked, buyer_email: null }), false);
});

test("no words sends only the heart, and too many are refused", () => {
  assert.deepEqual(cleanThanks("  "), { body: null });
  assert.deepEqual(cleanThanks(undefined), { body: null });
  assert.deepEqual(cleanThanks(" We love it!\n\n\n\nMaya "), { body: "We love it!\n\nMaya" });
  assert.ok("error" in cleanThanks("x".repeat(MAX_THANKS_LENGTH + 1)));
});

test("the line says who sent it", () => {
  assert.equal(thanksLine({ name: "Maya", mine: true }), "You said thanks");
  assert.equal(thanksLine({ name: "Maya", mine: false }), "Maya said thanks");
});
