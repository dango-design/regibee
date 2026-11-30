// Run with: node --test src/lib/manual-order.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { applyOrder, dropTargetIn, moveInOrder, parseDropTarget } from "./manual-order.ts";

const ids = (things: { id: string }[]) => things.map((thing) => thing.id);
const items = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];

test("applyOrder keeps the order it was given when nothing is saved", () => {
  assert.deepEqual(ids(applyOrder(items, null)), ["a", "b", "c", "d"]);
  assert.deepEqual(ids(applyOrder(items, [])), ["a", "b", "c", "d"]);
});

test("applyOrder follows the saved order", () => {
  assert.deepEqual(ids(applyOrder(items, ["d", "c", "b", "a"])), ["d", "c", "b", "a"]);
});

test("applyOrder puts new items after the saved ones, in the order they came", () => {
  assert.deepEqual(ids(applyOrder(items, ["c", "a"])), ["c", "a", "b", "d"]);
});

test("applyOrder skips ids that match nothing", () => {
  assert.deepEqual(ids(applyOrder(items, ["gone", "b", "a", "c", "d"])), ["b", "a", "c", "d"]);
});

test("moveInOrder puts an id before or after another", () => {
  assert.deepEqual(moveInOrder(["a", "b", "c", "d"], "d", { before: "b" }), ["a", "d", "b", "c"]);
  assert.deepEqual(moveInOrder(["a", "b", "c", "d"], "a", { after: "c" }), ["b", "c", "a", "d"]);
  assert.deepEqual(moveInOrder(["a", "b", "c", "d"], "b", { end: true }), ["a", "c", "d", "b"]);
});

test("moveInOrder leaves the order alone when the target is missing or itself", () => {
  assert.deepEqual(moveInOrder(["a", "b", "c"], "a", { before: "x" }), ["a", "b", "c"]);
  assert.deepEqual(moveInOrder(["a", "b", "c"], "b", { before: "b" }), ["a", "b", "c"]);
  assert.deepEqual(moveInOrder(["a", "b", "c"], "x", { before: "a" }), ["a", "b", "c"]);
});

test("a move inside a group keeps the other groups' places", () => {
  // a, c in one category; b, d in another. Dragging d above b in its own
  // section moves it just before b in the list's order.
  const order = moveInOrder(["a", "b", "c", "d"], "d", dropTargetIn(["d", "b"], "d"));
  assert.deepEqual(order, ["a", "d", "b", "c"]);
  assert.deepEqual(
    order.filter((id) => id === "a" || id === "c"),
    ["a", "c"],
  );
});

test("dropTargetIn names the next one in the group, else the one before", () => {
  assert.deepEqual(dropTargetIn(["x", "y", "z"], "x"), { before: "y" });
  assert.deepEqual(dropTargetIn(["x", "y", "z"], "z"), { after: "y" });
  assert.deepEqual(dropTargetIn(["x"], "x"), { end: true });
});

test("parseDropTarget accepts only the three shapes", () => {
  assert.deepEqual(parseDropTarget({ before: "a" }), { before: "a" });
  assert.deepEqual(parseDropTarget({ after: "a" }), { after: "a" });
  assert.deepEqual(parseDropTarget({ end: true }), { end: true });
  assert.equal(parseDropTarget({ before: 1 }), null);
  assert.equal(parseDropTarget("a"), null);
  assert.equal(parseDropTarget(null), null);
});
