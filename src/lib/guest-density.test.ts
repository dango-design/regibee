import assert from "node:assert/strict";
import { test } from "node:test";
import { firstAndMore, parseCompactGuests } from "./guest-density.ts";

test("only a saved 1 means compact", () => {
  assert.equal(parseCompactGuests("1"), true);
  assert.equal(parseCompactGuests(null), false);
  assert.equal(parseCompactGuests(undefined), false);
  assert.equal(parseCompactGuests("true"), false);
});

test("a compact row shows the first and counts the rest", () => {
  assert.deepEqual(firstAndMore([]), { first: null, more: 0 });
  assert.deepEqual(firstAndMore(["Family"]), { first: "Family", more: 0 });
  assert.deepEqual(firstAndMore(["Family", "Kids table", "Work"]), { first: "Family", more: 2 });
});
