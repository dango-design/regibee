import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyPlan, newTodo } from "./event-planning.ts";
import { PLAN_PARTS, dateMover, planAgainEvent, planChoices, readPlanOptions, yearLater } from "./plan-again.ts";

const bare = { guests: 0, coHosts: 0, hasMessage: false, hasPlace: false, hasPlan: false, hasGifts: false, hasSignups: false, hasExchange: false };

test("offers only what the event has", () => {
  assert.deepEqual(planChoices(bare).map((c) => c.id), ["design", "rsvps"]);
  const all = planChoices({ guests: 12, coHosts: 2, hasMessage: true, hasPlace: true, hasPlan: true, hasGifts: true, hasSignups: true, hasExchange: true });
  assert.deepEqual(all.map((c) => c.id), PLAN_PARTS);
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

test("offers the plan only when the Planning tab shows with something on it", () => {
  const data = {
    event: { event_date: "2026-03-14", message: null, location_name: null, location_address: null, gift_note: null },
    guests: [],
    hosts: [],
    viewerId: "me",
    registries: [],
    signupSheet: null,
    exchange: null,
  };
  const plan = { ...emptyPlan(), todos: [newTodo("Order the cake", "t1")] };
  assert.equal(planAgainEvent({ ...data, plan: { plan } }).hasPlan, true);
  assert.equal(planAgainEvent({ ...data, plan: { plan: emptyPlan() } }).hasPlan, false);
  // Hidden, and a page from before plans.
  assert.equal(planAgainEvent({ ...data, plan: null }).hasPlan, false);
  assert.equal(planAgainEvent(data).hasPlan, false);
});
