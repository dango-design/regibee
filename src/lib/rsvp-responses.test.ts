// Run with: node --test src/lib/rsvp-responses.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { presetQuestion, newQuestion, type RsvpQuestion } from "./rsvp-questions.ts";
import { answeredText, groupShare, guestResponses, questionResponses, responderName } from "./rsvp-responses.ts";

const meal = presetQuestion("meal", "meal", true); // choose one, each person: Chicken, Fish, Vegetarian
const diet = presetQuestion("diet", "diet"); // choose any, each person, with Other
const song: RsvpQuestion = { ...newQuestion("text", "song"), label: "Favorite song" }; // short answer, once
const names = presetQuestion("plus_ones", "names");

const guests = [
  { id: "a", name: "Ana", rsvp_status: "yes", party_size: 1, answers: { meal: ["Fish"], song: "Dancing Queen" } },
  {
    id: "b",
    name: "Ben",
    rsvp_status: "yes",
    party_size: 2,
    party: [{ name: "Cy" }],
    answers: { meal: ["Chicken", "Fish"], diet: [["Vegan"], ["no shellfish"]], song: "dancing queen" },
  },
  {
    id: "c",
    name: "Maria & Luis Garcia",
    rsvp_status: "maybe",
    party_size: 2,
    members: [
      { id: "m1", name: "Maria", going: true },
      { id: "m2", name: "Luis", going: true },
    ],
    answers: { meal: ["Vegetarian", ""] },
  },
  { id: "d", name: "Dee", rsvp_status: "no", party_size: 1, answers: { meal: ["Fish"] } },
];

test("counts each choice and says who picked it, among guests going", () => {
  const [mealResponses] = questionResponses([meal], guests);
  assert.deepEqual(
    mealResponses.groups.map((g) => [g.answer, g.people.map(responderName)]),
    [
      ["Chicken", ["Ben"]],
      ["Fish", ["Ana", "Cy (Ben)"]],
      ["Vegetarian", []],
    ],
  );
  assert.equal(mealResponses.asked, 3);
  assert.equal(mealResponses.answered, 3);
  assert.equal(answeredText(mealResponses), "3 of 3 people answered");
});

test("counts maybes too when asked, and lists people without an answer", () => {
  const [mealResponses] = questionResponses([meal], guests, "yes_maybe");
  assert.deepEqual(mealResponses.groups.find((g) => g.answer === "Vegetarian")?.people.map(responderName), [
    "Maria (Maria & Luis Garcia)",
  ]);
  assert.deepEqual(mealResponses.unanswered.map(responderName), ["Luis (Maria & Luis Garcia)"]);
  assert.equal(answeredText(mealResponses), "4 of 5 people answered");
});

test("puts guests' own answers after the choices", () => {
  const [dietResponses] = questionResponses([diet], guests);
  const own = dietResponses.groups.filter((g) => g.own);
  assert.deepEqual(own.map((g) => g.answer), ["no shellfish"]);
  assert.equal(dietResponses.groups.at(-1)?.answer, "no shellfish");
  assert.deepEqual(dietResponses.unanswered.map(responderName), ["Ana"]);
});

test("groups short answers that match except for case, and counts RSVPs for a question asked once", () => {
  const [songResponses] = questionResponses([song], guests);
  assert.deepEqual(
    songResponses.groups.map((g) => [g.answer, g.people.length]),
    [["Dancing Queen", 2]],
  );
  assert.equal(answeredText(songResponses), "2 of 2 RSVPs answered");
  assert.equal(groupShare(songResponses.groups[0], songResponses), 100);
});

test("leaves out the plus-ones' names question", () => {
  assert.deepEqual(
    questionResponses([names, meal], guests).map((r) => r.question.id),
    ["meal"],
  );
});

test("names plus-ones from the names question on an RSVP from before parties were saved", () => {
  const old = [{ id: "e", name: "Eve", rsvp_status: "yes", party_size: 2, answers: { names: ["Finn"], meal: ["Fish", "Fish"] } }];
  const [mealResponses] = questionResponses([names, meal], old);
  assert.deepEqual(mealResponses.groups.find((g) => g.answer === "Fish")?.people.map(responderName), ["Eve", "Finn (Eve)"]);
});

test("lists each guest's answers to every question", () => {
  const rows = guestResponses([meal, diet, song], guests);
  assert.deepEqual(
    rows.map((r) => r.guestName),
    ["Ana", "Ben"],
  );
  assert.deepEqual(rows[1].cells.meal, [
    { person: "Ben", value: "Chicken" },
    { person: "Cy", value: "Fish" },
  ]);
  assert.deepEqual(rows[0].cells.meal, [{ person: null, value: "Fish" }]);
  assert.deepEqual(rows[0].cells.diet, [{ person: null, value: "" }]);
  assert.equal(rows[0].missing, 1);
  assert.equal(rows[1].missing, 0);
});
