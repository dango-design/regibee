// Run with: node --test src/lib/guest-order.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { moveFamilyInOrder, moveInFamily, orderGuests, withLocalOrder } from "./guest-order.ts";

type Row = { id: string; household_id?: string | null; household_position?: number | null };
const ids = (rows: Row[]) => rows.map((row) => row.id);

// Ann alone, the Garcias (Maria, Luis, Sofia), Bo alone.
const guests: Row[] = [
  { id: "ann" },
  { id: "maria", household_id: "garcia", household_position: 0 },
  { id: "luis", household_id: "garcia", household_position: 1 },
  { id: "bo" },
  { id: "sofia", household_id: "garcia", household_position: 2 },
];

test("orderGuests keeps the list's order with nothing saved, each family together", () => {
  assert.deepEqual(ids(orderGuests(guests, null)), ["ann", "maria", "luis", "sofia", "bo"]);
});

test("orderGuests follows the saved order and puts new guests last", () => {
  assert.deepEqual(ids(orderGuests(guests, ["bo", "maria", "luis", "sofia"])), ["bo", "maria", "luis", "sofia", "ann"]);
});

test("orderGuests keeps a family's own order, whatever the saved order says", () => {
  assert.deepEqual(ids(orderGuests(guests, ["sofia", "ann", "luis", "maria", "bo"])), ["maria", "luis", "sofia", "ann", "bo"]);
});

test("moveFamilyInOrder moves a whole family before another guest", () => {
  const list = orderGuests(guests, null);
  assert.deepEqual(moveFamilyInOrder(list, "luis", { before: "ann" }), ["maria", "luis", "sofia", "ann", "bo"]);
});

test("moveFamilyInOrder moves a guest after a family, landing after its last person", () => {
  const list = orderGuests(guests, null);
  assert.deepEqual(moveFamilyInOrder(list, "ann", { after: "maria" }), ["maria", "luis", "sofia", "ann", "bo"]);
});

test("moveFamilyInOrder moves to the end", () => {
  const list = orderGuests(guests, null);
  assert.deepEqual(moveFamilyInOrder(list, "maria", { end: true }), ["ann", "bo", "maria", "luis", "sofia"]);
});

test("moveFamilyInOrder changes nothing for a target in the same family or not on the list", () => {
  const list = orderGuests(guests, null);
  const same = ["ann", "maria", "luis", "sofia", "bo"];
  assert.deepEqual(moveFamilyInOrder(list, "maria", { before: "sofia" }), same);
  assert.deepEqual(moveFamilyInOrder(list, "ann", { before: "gone" }), same);
  assert.deepEqual(moveFamilyInOrder(list, "gone", { before: "ann" }), same);
});

test("moveInFamily moves one person inside their family", () => {
  assert.deepEqual(moveInFamily(guests, "sofia", { before: "maria" }), ["sofia", "maria", "luis"]);
  assert.deepEqual(moveInFamily(guests, "maria", { after: "luis" }), ["luis", "maria", "sofia"]);
  assert.deepEqual(moveInFamily(guests, "maria", { end: true }), ["luis", "sofia", "maria"]);
});

test("moveInFamily refuses a target outside the family", () => {
  assert.equal(moveInFamily(guests, "maria", { before: "ann" }), null);
  assert.equal(moveInFamily(guests, "maria", { before: "maria" }), null);
  assert.equal(moveInFamily(guests, "gone", { before: "maria" }), null);
});

test("withLocalOrder shows a move before the server sends the new list", () => {
  const shown = withLocalOrder(guests, ["bo", "ann"], { luis: 0, maria: 1, sofia: 2 });
  assert.deepEqual(ids(shown), ["bo", "ann", "luis", "maria", "sofia"]);
  assert.deepEqual(ids(withLocalOrder(guests, null, null)), ids(guests));
});
