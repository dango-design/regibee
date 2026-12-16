// Run with: node --test src/lib/payment-links.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { fundPayAmount, groupGiftPayback, paybackMethods } from "./payment-links.ts";

test("a gift fund's Pay buttons fill in only an amount the fund can take", () => {
  assert.equal(fundPayAmount(50, null), 50);
  assert.equal(fundPayAmount(50, 50), 50);
  assert.equal(fundPayAmount(50.01, 50), null);
  for (const amount of [null, NaN, 0, 0.5, -5]) assert.equal(fundPayAmount(amount, null), null, String(amount));
});

test("a payback note that's only a handle becomes a payment method", () => {
  assert.deepEqual(paybackMethods("Venmo @uncle-oz"), { venmo: "@uncle-oz" });
  assert.deepEqual(paybackMethods(" venmo: @uncle-oz "), { venmo: "@uncle-oz" });
  assert.deepEqual(paybackMethods("https://venmo.com/u/uncle-oz"), { venmo: "https://venmo.com/u/uncle-oz" });
  assert.deepEqual(paybackMethods("PayPal oz@example.com"), { paypal: "oz@example.com" });
  assert.deepEqual(paybackMethods("paypal.me/uncleoz"), { paypal: "paypal.me/uncleoz" });
  assert.deepEqual(paybackMethods("Zelle oz@example.com"), { zelle: "oz@example.com" });
  assert.deepEqual(paybackMethods("Zelle (555) 010-0199"), { zelle: "(555) 010-0199" });
});

test("any other payback note stays as it was written", () => {
  for (const note of [
    null,
    "",
    "Cash",
    "@uncle-oz",
    "Venmo",
    "Venmo please",
    "Venmo @oz",
    "Venmo @uncle-oz or Zelle oz@example.com",
    "PayPal friends and family",
    "Zelle me",
    "https://example.com/venmo.com/uncle-oz",
  ]) {
    assert.equal(paybackMethods(note), null, String(note));
  }
});

test("only someone who chipped in and hasn't paid gets the pay card", () => {
  const view = { paybackNote: "Venmo @uncle-oz", status: "open" as const, item: { onList: true } };
  const myPledge = { token: "p", name: "Ann", amount: 40, paid: false };
  const pledger = { role: "pledger" as const, myPledge };
  assert.deepEqual(groupGiftPayback(view, pledger), { venmo: "@uncle-oz" });
  assert.deepEqual(groupGiftPayback({ ...view, status: "bought" }, pledger), { venmo: "@uncle-oz" });
  assert.equal(groupGiftPayback(view, { role: "visitor", myPledge: null }), null);
  assert.equal(groupGiftPayback(view, { role: "organizer", myPledge }), null);
  assert.equal(groupGiftPayback(view, { role: "pledger", myPledge: { ...myPledge, paid: true } }), null);
  assert.equal(groupGiftPayback({ ...view, status: "ended" }, pledger), null);
  // The page says to check with the organizer before paying.
  assert.equal(groupGiftPayback({ ...view, item: { onList: false } }, pledger), null);
});
