// Run with: node --test src/lib/family-rsvp.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { legacyEntries, planFamilyRsvp, type FamilyMember } from "./family-rsvp.ts";
import type { RsvpQuestion } from "./rsvp-questions.ts";

const meal: RsvpQuestion = { id: "meal", kind: "meal", label: "Meal", required: true, type: "one", per: "person", options: ["Fish", "Veg"], other: false };
const song: RsvpQuestion = { id: "song", kind: "text", label: "Song", required: false, type: "text", per: "party", options: [], other: false };

const maria: FamilyMember = { id: "maria", name: "Maria Garcia", email: "m@example.com", rsvp_status: "pending" };
const sofia: FamilyMember = { id: "sofia", name: "Sofia Garcia", email: null, rsvp_status: "pending", is_kid: true };
const henry: FamilyMember = { id: "henry", name: "Maria's guest", unnamed: true, email: null, rsvp_status: "yes", added_by_guest: true };

const base = { questions: [meal, song], eventLimit: 1, askKids: true, noParty: false };

test("each person gets their own answer, the question asked once goes to everyone coming", () => {
  const plan = planFamilyRsvp({
    ...base,
    owner: maria,
    family: [maria, sofia],
    entries: [
      { id: "maria", status: "yes", answers: { meal: ["Fish"] } },
      { id: "sofia", status: "maybe", answers: { meal: ["Veg"] } },
    ],
    answers: { song: "Dancing Queen" },
  });
  assert.ok(!("error" in plan));
  assert.deepEqual(
    plan.people.map((p) => [p.id, p.status, p.answers]),
    [
      ["maria", "yes", { song: "Dancing Queen", meal: ["Fish"] }],
      ["sofia", "maybe", { song: "Dancing Queen", meal: ["Veg"] }],
    ],
  );
  // The host's kid stays a kid.
  assert.equal(plan.people[1].kid, true);
  assert.deepEqual(plan.removeIds, []);
});

test("a required question names the person who skipped it", () => {
  const plan = planFamilyRsvp({
    ...base,
    owner: maria,
    family: [maria, sofia],
    entries: [
      { id: "maria", status: "yes", answers: { meal: ["Fish"] } },
      { id: "sofia", status: "yes" },
    ],
    answers: {},
  });
  assert.match((plan as { error: string }).error, /Sofia Garcia/);
});

test("the person whose link it is must answer; others left out stay as they are", () => {
  const plan = planFamilyRsvp({ ...base, owner: maria, family: [maria, sofia], entries: [{ id: "sofia", status: "no" }], answers: {} });
  assert.deepEqual(plan, { error: "Choose your answer." });
  const ok = planFamilyRsvp({ ...base, owner: maria, family: [maria, sofia], entries: [{ id: "maria", status: "no" }], answers: {} });
  assert.ok(!("error" in ok));
  assert.equal(ok.people.length, 1);
});

test("a guest on their own can add people up to the limit, named or not", () => {
  const solo = { ...maria };
  const plan = planFamilyRsvp({
    ...base,
    eventLimit: 3,
    owner: solo,
    family: [solo],
    entries: [
      { id: "maria", status: "yes", answers: { meal: ["Fish"] } },
      { name: "Henry Lu", email: "Henry@Example.com", status: "yes", answers: { meal: ["Veg"] } },
      { name: "", kid: true, status: "yes", answers: { meal: ["Veg"] } },
    ],
    answers: {},
  });
  assert.ok(!("error" in plan));
  assert.deepEqual(
    plan.people.slice(1).map((p) => [p.id, p.name, p.unnamed, p.kid, p.email]),
    [
      [null, "Henry Lu", false, false, "henry@example.com"],
      [null, "Maria's guest", true, true, undefined],
    ],
  );
  const tooMany = planFamilyRsvp({
    ...base,
    eventLimit: 2,
    owner: solo,
    family: [solo],
    entries: [{ id: "maria", status: "yes" }, { status: "yes" }, { status: "yes" }],
    answers: {},
  });
  assert.deepEqual(tooMany, { error: "You can add 1 more person." });
});

test("people the family added can be renamed or taken off; the host's people can't", () => {
  const plan = planFamilyRsvp({
    ...base,
    questions: [],
    owner: maria,
    family: [maria, sofia, henry],
    entries: [
      { id: "maria", status: "yes" },
      { id: "sofia", name: "Renamed", status: "yes" },
    ],
    answers: {},
  });
  assert.ok(!("error" in plan));
  assert.equal(plan.people[1].name, "Sofia Garcia");
  assert.deepEqual(plan.removeIds, ["henry"]);
  const renamed = planFamilyRsvp({
    ...base,
    questions: [],
    owner: maria,
    family: [maria, henry],
    entries: [{ id: "maria", status: "yes" }, { id: "henry", name: "Henry Lu", status: "yes" }],
    answers: {},
  });
  assert.ok(!("error" in renamed));
  assert.deepEqual([renamed.people[1].name, renamed.people[1].unnamed], ["Henry Lu", false]);
});

test("an older app build's family answer becomes an answer for each person", () => {
  const entries = legacyEntries({
    owner: maria,
    family: [maria, sofia],
    status: "yes",
    going: ["maria"],
    partySize: 2,
    kidsCount: 0,
    answers: { meal: ["Fish", "Veg"] },
    questions: [meal],
  });
  assert.deepEqual(entries, [
    { id: "maria", status: "yes", answers: { meal: ["Fish"] } },
    { id: "sofia", status: "no", answers: undefined },
    { name: "", kid: false, status: "yes", answers: { meal: ["Veg"] } },
  ]);
});

test("an older app build's count keeps the people already added", () => {
  const entries = legacyEntries({ owner: maria, family: [maria, henry], status: "maybe", partySize: 2, questions: [] });
  assert.deepEqual(entries, [
    { id: "maria", status: "maybe", answers: {} },
    { id: "henry", name: "", kid: false, status: "maybe", answers: {} },
  ]);
  const no = legacyEntries({ owner: maria, family: [maria, henry], status: "no", partySize: 0, questions: [] });
  assert.deepEqual(no, [
    { id: "maria", status: "no", answers: undefined },
    { id: "henry", status: "no" },
  ]);
});

test("someone new on the event link answers as themselves, with the id \"\"", () => {
  const me: FamilyMember = { id: "", name: "Ben", email: null, rsvp_status: "pending", added_by_guest: true };
  const plan = planFamilyRsvp({
    ...base,
    questions: [],
    eventLimit: 2,
    owner: me,
    family: [me],
    entries: [{ id: "", status: "yes" }, { name: "Cy", status: "maybe" }],
    answers: {},
  });
  assert.ok(!("error" in plan));
  assert.deepEqual(
    plan.people.map((p) => [p.id, p.name, p.status]),
    [
      ["", "Ben", "yes"],
      [null, "Cy", "maybe"],
    ],
  );
});
