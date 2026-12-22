// Run with: node --test src/lib/rsvp-questions.test.ts
// Node runs TypeScript directly since version 23.6.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  answerLabel,
  answerLines,
  answerCounts,
  answerRows,
  cleanQuestions,
  choiceCounts,
  asksDiet,
  defaultQuestions,
  missingAnswers,
  movePersonAnswers,
  questionsForParty,
  newQuestion,
  readAnswers,
  storedAnswers,
  storedQuestions,
  type RsvpQuestion,
} from "./rsvp-questions.ts";
import {
  changeAudienceCounts,
  changeRecipients,
  changeSummary,
  changedParts,
  dateIn,
  isTomorrowFor,
  messageRecipients,
} from "./event-updates.ts";

// The meal and plus-ones presets, and dietary needs as a short answer, as events made before choose-any had it.
const OLD_DIET = { id: "diet", kind: "diet", label: "Allergies or dietary needs", required: false, options: [] };
const wedding: RsvpQuestion[] = [...defaultQuestions(["meal", "plus_ones"]), ...storedQuestions([OLD_DIET])];

test("a wedding asks for a meal and plus-ones' names, and diet is optional", () => {
  assert.deepEqual(
    wedding.map((q) => [q.id, q.required]),
    [
      ["meal", true],
      ["plus_ones", true],
      ["diet", false],
    ],
  );
  assert.deepEqual(wedding[0].options, ["Chicken", "Fish", "Vegetarian"]);
});

test("questions from the form are trimmed, and broken ones refused", () => {
  const cleaned = cleanQuestions([
    { id: "meal", kind: "meal", label: " Dinner ", required: true, options: ["Beef ", "", "Beef", "Veg"] },
    { id: "qsong", kind: "text", label: "Song request", required: "yes" },
    { id: "qride", type: "one", per: "party", label: "Need a ride?", options: ["Yes", "No"], other: "yes" },
    { id: "qdiet", type: "many", per: "person", label: "Diet", options: ["Vegan", "Nuts"], other: true },
  ]);
  assert.ok("questions" in cleaned);
  assert.deepEqual(cleaned.questions, [
    { id: "meal", kind: "meal", label: "Dinner", required: true, type: "one", per: "person", options: ["Beef", "Veg"], other: false },
    { id: "qsong", kind: "text", label: "Song request", required: false, type: "text", per: "party", options: [], other: false },
    { id: "qride", kind: "text", label: "Need a ride?", required: false, type: "one", per: "party", options: ["Yes", "No"], other: false },
    { id: "qdiet", kind: "meal", label: "Diet", required: false, type: "many", per: "person", options: ["Vegan", "Nuts"], other: true },
  ]);
  assert.ok("error" in cleanQuestions([{ id: "meal", kind: "meal", label: "Dinner", options: ["Only one"] }]));
  assert.ok("error" in cleanQuestions([{ id: "q", type: "many", label: "Pick", options: ["Only one", ""] }]));
  assert.ok("error" in cleanQuestions([{ id: "a", kind: "text", label: "" }]));
  assert.ok("error" in cleanQuestions([{ id: "Bad id!", kind: "text", label: "Hi" }]));
  assert.ok("error" in cleanQuestions([{ id: "a", kind: "text", label: "Hi" }, { id: "a", kind: "diet", label: "Diet" }]));
  assert.ok("error" in cleanQuestions([{ id: "a", kind: "shoe_size", label: "Hi" }]));
});

test("a question about food needs is one whatever it's called, and a meal choice isn't", () => {
  const [meal, diet] = defaultQuestions(["meal", "diet"]);
  assert.deepEqual([meal, diet].map(asksDiet), [false, true]);
  assert.ok(asksDiet(storedQuestions([OLD_DIET])[0]));
  assert.ok(asksDiet({ ...newQuestion("text", "q1"), label: "Any allergies?" }));
  assert.ok(!asksDiet({ ...newQuestion("text", "q1"), label: "Song request" }));
});

test("older app builds read every question as a kind they know", () => {
  // A meal is one choice for each person, and anything else a text field.
  assert.deepEqual(
    defaultQuestions(["meal", "diet", "plus_ones"]).map((q) => q.kind),
    ["meal", "meal", "plus_ones"],
  );
  const [ride, song, diet] = storedQuestions([
    { id: "ride", type: "one", per: "party", label: "Ride?", options: ["Yes", "No"] },
    { id: "song", type: "text", per: "person", label: "Song" },
    OLD_DIET,
  ]);
  assert.equal(ride.kind, "text");
  assert.equal(song.kind, "text");
  assert.deepEqual([diet.kind, diet.type, diet.per], ["diet", "text", "party"]);
  // A blank question of the host's own starts with two choices to fill in.
  assert.deepEqual(newQuestion("many", "q1").options, ["", ""]);
});

test("choice questions take the choices, and a write-in only when allowed", () => {
  const [ride, diet] = storedQuestions([
    { id: "ride", type: "one", per: "party", label: "Ride?", options: ["Yes", "No"], required: true },
    { id: "diet", type: "many", per: "person", label: "Diet", options: ["Vegan", "Nut allergy"], other: true },
  ]);
  assert.deepEqual(readAnswers([ride], { ride: "Yes" }, 1), { answers: { ride: "Yes" } });
  assert.match(String((readAnswers([ride], { ride: "Maybe" }, 1) as { error: string }).error), /Choose one/);
  assert.match(String((readAnswers([ride], {}, 1) as { error: string }).error), /Choose "Ride\?"/);

  // Each person picks any, with one answer of their own.
  assert.deepEqual(readAnswers([diet], { diet: [["Vegan", "No shellfish"], []] }, 2), {
    answers: { diet: [["Vegan", "No shellfish"], []] },
  });
  assert.match(String((readAnswers([diet], { diet: [["Soy", "Shellfish"]] }, 1) as { error: string }).error), /Choose from/);
  // Nobody answered: nothing saved.
  assert.deepEqual(readAnswers([diet], { diet: [[], []] }, 2), { answers: {} });
  // An older app build sends one pick for each person as a string.
  assert.deepEqual(readAnswers([diet], { diet: ["Vegan", "Nut allergy"] }, 2), {
    answers: { diet: [["Vegan"], ["Nut allergy"]] },
  });
  assert.deepEqual(answerLines([diet], { diet: [["Vegan", "No shellfish"], ["Nut allergy"]] }, "Alex", ["Alex", "Sam"]), [
    { label: "Diet", value: "Alex: Vegan, No shellfish; Sam: Nut allergy" },
  ]);
  assert.deepEqual(storedAnswers({ diet: [["Vegan", 2], "Nut allergy", 3] }), { diet: [["Vegan"], ["Nut allergy"], []] });
});

test("a short answer for each person takes one answer each", () => {
  const [song] = storedQuestions([{ id: "song", type: "text", per: "person", label: "Song", required: true }]);
  assert.deepEqual(readAnswers([song], { song: [" Waterloo ", "Dancing Queen"] }, 2), {
    answers: { song: ["Waterloo", "Dancing Queen"] },
  });
  assert.match(String((readAnswers([song], { song: ["Waterloo"] }, 2) as { error: string }).error), /for each person/);
  // An older app build's single answer is the first person's.
  assert.deepEqual(readAnswers([song], { song: "Waterloo" }, 1), { answers: { song: ["Waterloo"] } });
});

test("each person coming picks a meal, and each plus-one gets a name", () => {
  const ok = readAnswers(wedding, { meal: ["Fish", "Chicken"], plus_ones: [" Sam "], diet: "" }, 2);
  assert.deepEqual(ok, { answers: { meal: ["Fish", "Chicken"], plus_ones: ["Sam"] } });

  assert.match(String((readAnswers(wedding, { meal: ["Fish"], plus_ones: ["Sam"] }, 2) as { error: string }).error), /each person/);
  assert.match(String((readAnswers(wedding, { meal: ["Fish", "Lobster"], plus_ones: ["Sam"] }, 2) as { error: string }).error), /Choose one/);
  assert.match(String((readAnswers(wedding, { meal: ["Fish", "Fish"], plus_ones: [""] }, 2) as { error: string }).error), /name/);
  // Alone, nobody's asked for a plus-one's name.
  assert.deepEqual(readAnswers(wedding, { meal: ["Fish"] }, 1), { answers: { meal: ["Fish"] } });
});

test("answers read naturally, naming each person's meal", () => {
  const answers = { meal: ["Fish", "Chicken"], plus_ones: ["Sam"], diet: "No nuts" };
  assert.deepEqual(answerLines(wedding, answers, "Alex"), [
    { label: "Meal choice", value: "Alex: Fish, Sam: Chicken" },
    { label: "Who's coming with you?", value: "Sam" },
    { label: "Allergies or dietary needs", value: "No nuts" },
  ]);
  assert.deepEqual(storedAnswers({ meal: ["Fish", 3], diet: "x", junk: { a: 1 } }), { meal: ["Fish"], diet: "x" });
  assert.equal(answerLabel("Meal choice"), "Meal choice:");
  assert.equal(answerLabel("Who's coming with you? "), "Who's coming with you?");
});

test("a guest sees every question that applies, answered or not", () => {
  // Alex skipped the optional diet question, and the host added a song question later.
  const [song] = storedQuestions([{ id: "song", kind: "text", label: "Song request", required: true, options: [] }]);
  const questions = [...wedding, song];
  const answers = { meal: ["Fish", "Chicken"], plus_ones: ["Sam"] };
  assert.deepEqual(answerRows(questions, answers, 2, "You"), [
    {
      id: "meal",
      label: "Meal choice",
      value: "You: Fish, Sam: Chicken",
      parts: [
        { who: "You", text: "Fish" },
        { who: "Sam", text: "Chicken" },
      ],
    },
    { id: "plus_ones", label: "Who's coming with you?", value: "Sam", parts: null },
    { id: "diet", label: "Allergies or dietary needs", value: null, parts: null },
    { id: "song", label: "Song request", value: null, parts: null },
  ]);
  assert.deepEqual(
    missingAnswers(questions, answers, 2).map((q) => q.id),
    ["diet", "song"],
  );
  // Coming alone: no plus-ones question, and one meal is enough.
  assert.deepEqual(
    answerRows(questions, { meal: ["Fish"] }, 1).map((row) => row.id),
    ["meal", "diet", "song"],
  );
  assert.deepEqual(
    missingAnswers(questions, { meal: ["Fish"], diet: " ", song: "Dancing Queen" }, 1).map((q) => q.id),
    ["diet"],
  );
  // A meal missing for one person, or a missing name, still needs answering.
  assert.deepEqual(
    missingAnswers(wedding, { meal: ["Fish", ""], plus_ones: [""], diet: "None" }, 2).map((q) => q.id),
    ["meal", "plus_ones"],
  );
});

test("choice counts add up everyone going, and count people with no answer", () => {
  const [counts] = choiceCounts(wedding, [
    { rsvp_status: "yes", answers: { meal: ["Fish", "Chicken"] } },
    { rsvp_status: "yes", answers: { meal: ["Fish"] } },
    { rsvp_status: "yes", answers: {} },
    { rsvp_status: "maybe", answers: { meal: ["Vegetarian"] } },
  ]);
  assert.deepEqual(counts.counts, [
    { option: "Chicken", count: 1 },
    { option: "Fish", count: 2 },
    { option: "Vegetarian", count: 0 },
  ]);
  assert.equal(counts.unanswered, 1);

  // A party of three where only one picked: two people have no answer.
  const [diet] = choiceCounts(defaultQuestions(["diet"]), [
    { rsvp_status: "yes", party_size: 3, answers: { diet: [["Vegan", "No shellfish"]] } },
  ]);
  assert.deepEqual(diet.counts.find((c) => c.option === "Vegan"), { option: "Vegan", count: 1 });
  assert.deepEqual(diet.others, ["No shellfish"]);
  assert.equal(diet.unanswered, 2);
});

test("messages and change emails go to the right guests", () => {
  const guests = [
    { id: "Yes", name: "Yes", email: "y@example.com", rsvp_status: "yes", invited_at: null },
    { id: "Maybe", name: "Maybe", email: "m@example.com", rsvp_status: "maybe", invited_at: null },
    { id: "Invited", name: "Invited", email: "i@example.com", rsvp_status: "pending", invited_at: "2026-11-01T00:00:00Z" },
    { id: "Not sent", name: "Not sent", email: "n@example.com", rsvp_status: "pending", invited_at: null },
    { id: "No", name: "No", email: "no@example.com", rsvp_status: "no", invited_at: "2026-11-01T00:00:00Z" },
    { id: "No email", name: "No email", email: null, rsvp_status: "yes", invited_at: null },
  ];
  assert.deepEqual(messageRecipients(guests, "going").map((g) => g.name), ["Yes"]);
  assert.deepEqual(messageRecipients(guests, "going_maybe").map((g) => g.name), ["Yes", "Maybe"]);
  assert.deepEqual(messageRecipients(guests, "not_declined").map((g) => g.name), ["Yes", "Maybe", "Invited", "Not sent"]);
  assert.deepEqual(changeRecipients(guests).map((g) => g.name), ["Yes", "Maybe", "Invited"]);
});

test("a change notice goes to the audience the host picks", () => {
  const guests = [
    { id: "Yes", name: "Yes", email: "y@example.com", rsvp_status: "yes", invited_at: null },
    { id: "Waiting", name: "Waiting", email: "w@example.com", rsvp_status: "waitlist", invited_at: null },
    { id: "Maybe", name: "Maybe", email: "m@example.com", rsvp_status: "maybe", invited_at: null },
    { id: "Invited", name: "Invited", email: "i@example.com", rsvp_status: "pending", invited_at: "2026-11-01T00:00:00Z" },
    { id: "Not sent", name: "Not sent", email: "n@example.com", rsvp_status: "pending", invited_at: null },
    { id: "No", name: "No", email: "no@example.com", rsvp_status: "no", invited_at: "2026-11-01T00:00:00Z" },
    { id: "No email", name: "No email", email: null, rsvp_status: "no", invited_at: null },
  ];
  assert.deepEqual(changeRecipients(guests, "going_maybe").map((g) => g.name), ["Yes", "Waiting", "Maybe"]);
  assert.deepEqual(changeRecipients(guests, "not_declined").map((g) => g.name), ["Yes", "Waiting", "Maybe", "Invited"]);
  assert.deepEqual(changeRecipients(guests, "everyone").map((g) => g.name), ["Yes", "Waiting", "Maybe", "Invited", "No"]);
  assert.deepEqual(changeAudienceCounts(guests), { going_maybe: 3, not_declined: 4, everyone: 5 });
});

test("only a real change to the date, time or place counts", () => {
  const before = {
    event_date: "2026-11-21",
    start_time: "16:00:00",
    end_time: null,
    time_zone: "America/Los_Angeles",
    location_name: "Linda's",
    location_address: "12 Elm St",
  };
  assert.deepEqual(changedParts(before, { ...before, start_time: "16:00", location_name: " Linda's " }), []);
  assert.deepEqual(changedParts(before, { ...before, start_time: "17:00" }), ["time"]);
  assert.deepEqual(changedParts(before, { ...before, event_date: "2026-11-22", location_address: "14 Elm St" }), ["date", "place"]);
  assert.equal(changeSummary(["date", "time", "place"]), "New date, time and place");
  assert.equal(changeSummary(["place"]), "New place");
});

test("tomorrow is worked out in the event's own time zone", () => {
  // 15:00 UTC on Nov 20 is 7 AM on Nov 20 in Los Angeles and midnight on Nov 21 in Tokyo.
  const now = new Date("2026-11-20T15:00:00Z");
  assert.equal(dateIn("America/Los_Angeles", now), "2026-11-20");
  assert.equal(dateIn("Asia/Tokyo", now), "2026-11-21");
  assert.equal(isTomorrowFor({ event_date: "2026-11-21", time_zone: "America/Los_Angeles" }, now), true);
  assert.equal(isTomorrowFor({ event_date: "2026-11-21", time_zone: "Asia/Tokyo" }, now), false);
  assert.equal(isTomorrowFor({ event_date: "2026-11-22", time_zone: "Asia/Tokyo" }, now), true);
  assert.equal(isTomorrowFor({ event_date: null, time_zone: null }, now), false);
});

test("a household's meals name its people, and plus-ones are only the others", () => {
  const named = ["Maria", "Luis"];
  // Two going and nobody else: no plus-ones question.
  assert.deepEqual(readAnswers(wedding, { meal: ["Fish", "Chicken"] }, 2, named), { answers: { meal: ["Fish", "Chicken"] } });
  assert.deepEqual(
    questionsForParty(wedding, 2, named).map((q) => q.id),
    ["meal", "diet"],
  );
  // One more: one name.
  assert.match(String((readAnswers(wedding, { meal: ["Fish", "Fish", "Fish"] }, 3, named) as { error: string }).error), /other person/);
  const answers = { meal: ["Fish", "Chicken", "Fish"], plus_ones: ["Sam"] };
  assert.deepEqual(readAnswers(wedding, answers, 3, named), { answers });
  assert.deepEqual(answerLines(wedding, answers, "The Garcias", named)[0], {
    label: "Meal choice",
    value: "Maria: Fish, Luis: Chicken, Sam: Fish",
  });
  assert.deepEqual(missingAnswers(wedding, { meal: ["Fish", "Chicken"] }, 2, named).map((q) => q.id), ["diet"]);
});

test("each person keeps their answers when someone before them stops coming", () => {
  const [meal] = defaultQuestions(["meal"]);
  const answers = { meal: ["Fish", "Chicken", "Vegetarian"] };
  assert.deepEqual(movePersonAnswers([meal], answers, ["m1", "m2", "p1"], ["m1", "p1"]), { meal: ["Fish", "Vegetarian"] });
  assert.deepEqual(movePersonAnswers([meal], answers, ["m1", "m2", "p1"], ["m2", "p2"]), { meal: ["Chicken", ""] });
});

test("answerCounts counts the RSVPs that answered each question", () => {
  assert.deepEqual(
    answerCounts([
      { meal: ["Fish", ""], song: "Dancing Queen" },
      { meal: ["", ""], diet: [[], ["Vegan"]], song: "  " },
      null,
      { meal: "Chicken" },
    ]),
    { meal: 2, diet: 1, song: 1 },
  );
});
