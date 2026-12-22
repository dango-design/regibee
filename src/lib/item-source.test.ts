import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_CHECKLIST } from "./checklist-data.ts";
import { CHECKLIST_PICKS, pickTitle } from "./checklist-picks.ts";
import { itemOrigin } from "./item-source.ts";

const seat = DEFAULT_CHECKLIST.flatMap((c) => c.items).find((i) => i.key === "infant-car-seat")!;
const pick = CHECKLIST_PICKS["infant-car-seat"].picks[0];

test("every pick counts as a pick for its own entry", () => {
  for (const [entry, { picks }] of Object.entries(CHECKLIST_PICKS)) {
    for (const p of picks) {
      assert.deepEqual(itemOrigin({ title: pickTitle(p), url: p.url, entry }), { source: "checklist_pick", checklist_entry: entry });
    }
  }
});

test("a pick still counts when the store adds to its link", () => {
  assert.equal(itemOrigin({ title: "Seat", url: `${pick.url}?registryId=abc`, entry: seat.key }).source, "checklist_pick");
});

test("an entry added as it is, or with the owner's own product", () => {
  assert.equal(itemOrigin({ title: seat.name, url: "", entry: seat.key }).source, "checklist_placeholder");
  assert.equal(itemOrigin({ title: "Nuna Pipa", url: null, entry: seat.key }).source, "checklist_other");
  assert.equal(itemOrigin({ title: "Nuna Pipa", url: "https://shop.example/pipa", entry: seat.key }).source, "checklist_other");
});

test("items that aren't from the checklist never name an entry", () => {
  // The owner pasted a pick's link themselves, away from the checklist.
  assert.deepEqual(itemOrigin({ title: "Seat", url: pick.url, entry: undefined }), { source: "link", checklist_entry: null });
  assert.deepEqual(itemOrigin({ title: "Socks", url: "", entry: null }), { source: "typed", checklist_entry: null });
  assert.deepEqual(itemOrigin({ title: "Socks", url: "", entry: "none" }), { source: "typed", checklist_entry: null });
  // Only keys on the checklist are ever sent.
  assert.deepEqual(itemOrigin({ title: "Socks", url: "", entry: "something private" }), { source: "typed", checklist_entry: null });
});
