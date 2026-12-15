// Run with: node --test src/lib/guest-details.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { familyDetails, familyRepliedAt, type DetailPerson } from "./guest-details.ts";
import type { RsvpQuestion } from "./rsvp-questions.ts";

const questions = [
  { id: "meal", label: "Meal", type: "one", per: "person", options: ["Fish", "Pasta"], kind: "meal" },
  { id: "parking", label: "Parking", type: "text", per: "party", kind: "text" },
] as unknown as RsvpQuestion[];

const person = (id: string, over: Partial<DetailPerson> = {}): DetailPerson => ({
  id,
  name: id,
  rsvp_status: "yes",
  rsvp_note: null,
  responded_at: "2027-01-05T19:42:00Z",
  ...over,
});

test("an answer the whole family gave once goes to the family, the rest to each person", () => {
  const people = [
    person("Maria", { answers: { meal: ["Pasta"], parking: "One car" }, rsvp_note: "We'll be late" }),
    person("Luis", { answers: { meal: ["Fish"], parking: "One car" } }),
    person("Mateo", { rsvp_status: "no", answers: { meal: ["Fish"] } }),
  ];
  const details = familyDetails(people, questions, { Maria: ["Fruit salad"] });
  assert.deepEqual(details.shared.facts, [
    { label: "Parking", value: "One car" },
    { label: "Signed up for", value: "Fruit salad" },
  ]);
  assert.equal(details.shared.message?.text, "We'll be late");
  assert.equal(details.shared.messageBy, "Maria");
  assert.deepEqual(details.own.get("Maria"), { facts: [{ label: "Meal", value: "Pasta" }], message: null });
  assert.deepEqual(details.own.get("Luis")?.facts, [{ label: "Meal", value: "Fish" }]);
  // Someone who can't go has no answers.
  assert.deepEqual(details.own.get("Mateo")?.facts, []);
});

test("answers the family gave differently stay on each person", () => {
  const people = [
    person("Jin", { answers: { parking: "Yes" }, rsvp_note: "Can't wait" }),
    person("Sue", { answers: { parking: "No" }, rsvp_note: "Might have to work" }),
  ];
  const details = familyDetails(people, questions, { Jin: ["Chips"], Sue: ["Salsa"] });
  assert.deepEqual(details.shared.facts, []);
  assert.equal(details.shared.message, null);
  assert.deepEqual(details.own.get("Jin"), {
    facts: [{ label: "Parking", value: "Yes" }, { label: "Signed up for", value: "Chips" }],
    message: { text: "Can't wait", from: "note" },
  });
});

test("a guest on their own keeps everything", () => {
  const details = familyDetails([person("Priya", { answers: { parking: "No" }, rsvp_note: "Maybe" })], questions, { Priya: ["Cups"] });
  assert.deepEqual(details.shared.facts, []);
  assert.deepEqual(details.own.get("Priya")?.facts.map((f) => f.label), ["Parking", "Signed up for"]);
  assert.equal(details.own.get("Priya")?.message?.text, "Maybe");
});

test("the family's reply date shows once only when everyone replied the same day", () => {
  const day = (iso: string) => iso.slice(0, 10);
  assert.equal(familyRepliedAt([person("a"), person("b")], day), "2027-01-05T19:42:00Z");
  assert.equal(familyRepliedAt([person("a"), person("b", { responded_at: "2027-01-08T10:00:00Z" })], day), null);
  assert.equal(familyRepliedAt([person("a"), person("b", { rsvp_status: "pending", responded_at: null })], day), null);
  assert.equal(familyRepliedAt([person("a")], day), null);
});
