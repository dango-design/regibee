// Run with: node --test src/lib/household-split.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { needsSplit, planGroupSplit, planGuestSplit, type LegacyGuest } from "./household-split.ts";
import type { RsvpQuestion } from "./rsvp-questions.ts";

const meal: RsvpQuestion = { id: "q1", kind: "meal", label: "Meal", required: false, type: "one", per: "person", options: ["Fish", "Veg"], other: false };
const song: RsvpQuestion = { id: "q2", kind: "text", label: "Song", required: false, type: "text", per: "party", options: [], other: false };
const names: RsvpQuestion = { id: "q3", kind: "plus_ones", label: "Names", required: false, type: "text", per: "party", options: [], other: false };

function guest(extra: Partial<LegacyGuest>): LegacyGuest {
  return { id: "g1", name: "Guest", email: "g@example.com", rsvp_status: "pending", party_size: 1, kids_count: 0, ...extra };
}

test("a guest on their own with nobody brought needs no split", () => {
  assert.equal(needsSplit(guest({})), false);
  assert.equal(planGuestSplit(guest({}), [], [], 1), null);
  assert.equal(needsSplit(guest({ party_size: 2 })), true);
  assert.equal(needsSplit(guest({ party: [{ name: "Sam" }] })), true);
  assert.equal(needsSplit(guest({ members: [{ id: "m1", name: "A" }, { id: "m2", name: "B" }] })), true);
});

test("a family becomes a row per person, each with their own answer and address", () => {
  const split = planGuestSplit(
    guest({
      name: "Maria & Luis Garcia",
      rsvp_status: "yes",
      party_size: 2,
      kids_count: 1,
      members: [
        { id: "m1", name: "Maria Garcia", going: true },
        { id: "m2", name: "Luis Garcia", going: false },
        { id: "m3", name: "Sofia Garcia", kid: true, going: true },
      ],
      answers: { q1: ["Fish", "Veg"], q2: "Dancing Queen" },
    }),
    [{ id: "e2", member_id: "m2", email: "luis@example.com", email_delivered_at: "2026-12-01T00:00:00Z", email_bounces: 0 }],
    [meal, song],
    1,
  )!;
  assert.equal(split.update.name, "Maria Garcia");
  assert.equal(split.update.household_id, "g1");
  assert.equal(split.update.rsvp_status, "yes");
  assert.deepEqual(split.update.answers, { q1: ["Fish"], q2: "Dancing Queen" });
  assert.equal(split.update.max_party_size, null);
  assert.equal(split.rows.length, 2);
  const [luis, sofia] = split.rows;
  assert.equal(luis.id, "e2");
  assert.equal(luis.email, "luis@example.com");
  assert.equal(luis.email_delivered_at, "2026-12-01T00:00:00Z");
  assert.equal(luis.rsvp_status, "no");
  assert.equal(luis.party_size, 0);
  assert.deepEqual(luis.answers, {});
  assert.equal(luis.wasInvited, true);
  assert.equal(sofia.is_kid, true);
  assert.equal(sofia.kids_count, 1);
  assert.equal(sofia.rsvp_status, "yes");
  assert.deepEqual(sofia.answers, { q1: ["Veg"], q2: "Dancing Queen" });
  assert.deepEqual(split.usedEmailRowIds, ["e2"]);
});

test("people a guest brought become guests in their family, named or not", () => {
  const split = planGuestSplit(
    guest({
      name: "Mimi Ho",
      rsvp_status: "yes",
      party_size: 3,
      kids_count: 1,
      max_party_size: 4,
      party: [{ name: "Henry Lu" }],
      answers: { q1: ["Fish", "Veg", "Fish"], q3: ["Henry Lu"] },
    }),
    [{ id: "p-row", member_id: "p0", email: "henry@example.com" }],
    [meal, names],
    1,
  )!;
  assert.equal(split.update.name, "Mimi Ho");
  assert.deepEqual(split.update.answers, { q1: ["Fish"] });
  assert.equal(split.update.max_party_size, 4);
  const [henry, other] = split.rows;
  assert.equal(henry.name, "Henry Lu");
  assert.equal(henry.email, "henry@example.com");
  assert.equal(henry.added_by_guest, true);
  assert.equal(henry.wasInvited, false);
  assert.deepEqual(henry.answers, { q1: ["Veg"] });
  assert.equal(other.name, "Mimi's guest");
  assert.equal(other.unnamed, true);
  assert.equal(other.is_kid, true);
  assert.deepEqual(other.answers, { q1: ["Fish"] });
});

test("an RSVP from before the people brought were saved keeps the names from the plus-ones question", () => {
  const split = planGuestSplit(
    guest({ name: "Ann", rsvp_status: "yes", party_size: 2, answers: { q1: ["Fish", "Chicken"], q3: ["Sam"] } }),
    [],
    [meal, names],
    1,
  )!;
  assert.deepEqual([split.rows[0].name, split.rows[0].unnamed], ["Sam", false]);
  assert.deepEqual(split.rows[0].answers, { q1: ["Chicken"] });
});

test("kids an older RSVP counted are the last people it brought, not the partner", () => {
  const split = planGuestSplit(
    guest({ name: "Tom Reyes", rsvp_status: "yes", party_size: 4, kids_count: 2, answers: { q3: ["Ana"] } }),
    [],
    [names],
    1,
  )!;
  assert.equal(split.update.is_kid, false);
  assert.deepEqual(
    split.rows.map((r) => [r.name, r.is_kid, r.kids_count]),
    [
      ["Ana", false, 0],
      ["Tom's guest", true, 1],
      ["Tom's guest", true, 1],
    ],
  );
});

test("an older RSVP's count without names becomes unnamed guests", () => {
  const split = planGuestSplit(guest({ name: "Theresa Ngo", rsvp_status: "yes", party_size: 2 }), [], [], 1)!;
  assert.equal(split.rows.length, 1);
  assert.equal(split.rows[0].name, "Theresa's guest");
  assert.equal(split.rows[0].rsvp_status, "yes");
});

test("a family that hasn't answered stays pending, and a no makes everyone no", () => {
  const members = [{ id: "m1", name: "A" }, { id: "m2", name: "B" }];
  const pending = planGuestSplit(guest({ members }), [], [], 1)!;
  assert.equal(pending.update.rsvp_status, "pending");
  assert.equal(pending.rows[0].rsvp_status, "pending");
  assert.equal(pending.rows[0].party_size, 1);
  const no = planGuestSplit(guest({ members, rsvp_status: "no", party_size: 0 }), [], [], 1)!;
  assert.equal(no.rows[0].rsvp_status, "no");
  assert.equal(no.update.party_size, 0);
});

test("a request to join keeps the answer it asked with for everyone", () => {
  const split = planGuestSplit(guest({ rsvp_status: "requested", requested_status: "maybe", party_size: 2 }), [], [], 1)!;
  assert.equal(split.rows[0].rsvp_status, "requested");
  assert.equal(split.rows[0].requested_status, "maybe");
});

test("a group's family becomes a row per person", () => {
  const split = planGroupSplit(
    { id: "gm1", name: "Maria & Luis", email: "fam@example.com", members: [{ id: "m1", name: "Maria" }, { id: "m2", name: "Luis", kid: true }] },
    [{ member_id: "m2", email: "luis@example.com" }],
  )!;
  assert.deepEqual(split.update, { name: "Maria", is_kid: false, household_id: "gm1", members: null });
  assert.deepEqual(split.rows, [{ name: "Luis", is_kid: true, email: "luis@example.com" }]);
  assert.equal(planGroupSplit({ id: "x", name: "Solo", email: null }, []), null);
});
