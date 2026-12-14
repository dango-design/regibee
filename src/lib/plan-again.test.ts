import { test } from "node:test";
import assert from "node:assert/strict";
import { dateMover, planChoices, readPlanOptions, yearLater } from "./plan-again.ts";

const bare = { guests: 0, coHosts: 0, hasMessage: false, hasPlace: false, hasGifts: false, hasSignups: false, hasExchange: false };

test("offers only what the event has", () => {
  assert.deepEqual(planChoices(bare).map((c) => c.id), ["design", "rsvps"]);
  const all = planChoices({ guests: 12, coHosts: 2, hasMessage: true, hasPlace: true, hasGifts: true, hasSignups: true, hasExchange: true });
  assert.equal(all.length, 9);
  assert.equal(all[0].label, "12 guests");
});

test("a year later, skipping years that have passed", () => {
  assert.equal(yearLater("2026-12-31"), "2027-12-31");
  assert.equal(yearLater("2023-05-01", "2026-12-14"), "2027-05-01");
  assert.equal(yearLater(null), null);
});

test("reads what was sent, and drops parts it doesn't know", () => {
  assert.equal(readPlanOptions(undefined), null);
  assert.deepEqual(readPlanOptions({ date: "2027-01-02", bring: ["design", "nope", "guests"] }), {
    date: "2027-01-02",
    bring: ["guests", "design"],
  });
  assert.deepEqual(readPlanOptions({ date: "" }), { date: null, bring: [] });
  assert.deepEqual(readPlanOptions({ date: "2027-02-30", bring: [] }), { error: "Pick a date." });
});

test("the other dates move as far as the event did", () => {
  const move = dateMover("2026-03-14", "2026-06-20");
  assert.equal(move("2026-03-14"), "2026-06-20");
  assert.equal(move("2026-02-28"), "2026-06-06");
  assert.equal(move(null), null);
  assert.equal(dateMover("2026-03-14", null)("2026-03-01"), null);
});
