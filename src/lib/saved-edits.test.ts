import assert from "node:assert/strict";
import { test } from "node:test";
import { addSavedEdits, pendingEdits, withSavedEdits } from "./saved-edits.ts";

const page = { title: "Max turns 30", capacity: null as number | null, groups: ["yes"] };

test("a saved value shows until the page catches up", () => {
  const edits = addSavedEdits({}, page, { capacity: 12 });
  assert.deepEqual(withSavedEdits(page, edits), { ...page, capacity: 12 });
  // The refreshed page has it too.
  assert.deepEqual(withSavedEdits({ ...page, capacity: 12 }, edits), { ...page, capacity: 12 });
});

test("a newer value from the page wins, such as another host's", () => {
  const edits = addSavedEdits({}, page, { title: "Max turns 31" });
  assert.equal(withSavedEdits({ ...page, title: "Max turns thirty" }, edits).title, "Max turns thirty");
});

test("two saves in a row show the second one", () => {
  const edits = addSavedEdits(addSavedEdits({}, page, { capacity: 12 }), page, { capacity: 20 });
  assert.equal(withSavedEdits(page, edits).capacity, 20);
});

test("lists are compared by what's in them", () => {
  const edits = addSavedEdits({}, page, { groups: ["yes", "maybe"] });
  assert.deepEqual(withSavedEdits({ ...page, groups: ["yes"] }, edits).groups, ["yes", "maybe"]);
});

test("once the page caught up, the edit is gone for good", () => {
  const edits = addSavedEdits({}, page, { capacity: 12, title: "Max turns 31" });
  assert.equal(pendingEdits(page, edits), edits);
  const left = pendingEdits({ ...page, capacity: 12 }, edits);
  assert.deepEqual(Object.keys(left), ["title"]);
  // Another host takes the limit off again.
  assert.equal(withSavedEdits({ ...page, capacity: null }, left).capacity, null);
});
