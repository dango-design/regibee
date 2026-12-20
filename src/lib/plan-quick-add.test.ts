import { test } from "node:test";
import assert from "node:assert/strict";
import { dueChoices, dueLabel, listLines, nextTime, notYet, readActivity, readClock, readDate, readSupply, readTime, readTodo } from "./plan-quick-add.ts";

// A Saturday, with the party on Sunday, January 17.
const today = "2026-12-19";
const eventDate = "2027-01-17";
const people = [
  { key: "host:g", name: "Glinda Upland" },
  { key: "host:d", name: "Dorothy Gale" },
];
const todo = (text: string) => readTodo(text, { today, eventDate, people });

test("a to-do's date is read from the end of the line", () => {
  assert.deepEqual(todo("Order the cake friday"), { label: "Order the cake", due: "2026-12-25", who: [] });
  assert.deepEqual(todo("Order the cake by Jan 5"), { label: "Order the cake", due: "2027-01-05", who: [] });
  assert.deepEqual(todo("Order the cake, tomorrow"), { label: "Order the cake", due: "2026-12-20", who: [] });
  assert.deepEqual(todo("Iron the tablecloth the day before"), { label: "Iron the tablecloth", due: "2027-01-16", who: [] });
  assert.deepEqual(todo("Call the hall on 1/4"), { label: "Call the hall", due: "2027-01-04", who: [] });
});

test("words that only look like a date stay in the name", () => {
  assert.equal(todo("Buy Friday decorations").due, null);
  assert.equal(todo("Friday").label, "Friday");
  assert.equal(todo("Ask May").due, null);
  assert.equal(todo("Buy satin").label, "Buy satin");
  assert.deepEqual(todo("Enjoy the sun"), { label: "Enjoy the sun", due: null, who: [] });
  assert.equal(todo("Call on Feb 30").due, null);
});

test("@ gives a to-do to a person, and an unknown name stays as typed", () => {
  assert.deepEqual(todo("Order the cake @dorothy friday"), { label: "Order the cake", due: "2026-12-25", who: ["host:d"] });
  assert.deepEqual(todo("Set up @glinda @DorothyGale").who, ["host:g", "host:d"]);
  assert.deepEqual(todo("Email @toto"), { label: "Email @toto", due: null, who: [] });
});

test("dates named by day, week and month", () => {
  assert.equal(readDate("saturday", today, null), today);
  assert.equal(readDate("this weekend", today, null), today);
  assert.equal(readDate("this weekend", "2026-12-20", null), "2026-12-20");
  assert.equal(readDate("next week", today, null), "2026-12-21");
  assert.equal(readDate("next week", "2026-12-21", null), "2026-12-28");
  assert.equal(readDate("next week", "2026-12-20", null), "2026-12-21");
  assert.equal(readDate("dec 1", today, null), "2027-12-01");
  assert.equal(readDate("the day before", today, null), null);
});

test("the dates offered are each listed once, and none is after the party", () => {
  assert.deepEqual(
    dueChoices(today, eventDate).map((c) => c.label),
    ["Today", "Tomorrow", "Next week", "A week before", "The day before"],
  );
  assert.deepEqual(
    dueChoices(today, "2026-12-20").map((c) => c.label),
    ["Today", "Tomorrow"],
  );
  assert.equal(dueChoices("2026-12-16", null).length, 4);
});

test("a date near today goes by its name", () => {
  assert.equal(dueLabel(today, today), "Today");
  assert.equal(dueLabel("2026-12-20", today), "Tomorrow");
  assert.equal(dueLabel("2026-12-23", today), "Wednesday");
  assert.equal(dueLabel("2026-12-26", today), "Dec 26");
  assert.equal(dueLabel("2026-12-10", today), "Dec 10");
});

test("a supply's count and price are read from the line", () => {
  assert.deepEqual(readSupply("12 plates"), { label: "Plates", quantity: 12, cost: null });
  assert.deepEqual(readSupply("plates x 12"), { label: "Plates", quantity: 12, cost: null });
  assert.deepEqual(readSupply("2x folding tables $24.50"), { label: "Folding tables", quantity: 2, cost: 24.5 });
  assert.deepEqual(readSupply("Cake $85"), { label: "Cake", quantity: null, cost: 85 });
  assert.deepEqual(readSupply("Xbox"), { label: "Xbox", quantity: null, cost: null });
  assert.deepEqual(readSupply("$20"), { label: "$20", quantity: null, cost: null });
});

test("a time with no AM or PM is the one nearer the party", () => {
  assert.equal(readClock("3:30", "14:00"), "15:30");
  assert.equal(readClock("11", "14:00"), "11:00");
  assert.equal(readClock("12", "14:00"), "12:00");
  assert.equal(readClock("9", "10:00"), "09:00");
  assert.equal(readClock("9am", "19:00"), "09:00");
  assert.equal(readClock("12am", "19:00"), "00:00");
  assert.equal(readClock("25", null), null);
  assert.equal(readClock("3:75", null), null);
});

test("a schedule line has its time first, or last after at", () => {
  assert.deepEqual(readTime("3:30 cake", "14:00"), { label: "Cake", time: "15:30" });
  assert.deepEqual(readTime("3pm - cake", "14:00"), { label: "Cake", time: "15:00" });
  assert.deepEqual(readTime("Cake at 3", "14:00"), { label: "Cake", time: "15:00" });
  assert.deepEqual(readTime("3 games", "14:00"), { label: "3 games", time: null });
  assert.equal(nextTime(["15:00", "14:00"], "14:00"), "15:30");
  assert.equal(nextTime([], "11:00"), "11:00");
});

test("an activity's length is read off the end", () => {
  assert.deepEqual(readActivity("trivia 20 min"), { label: "Trivia", minutes: 20 });
  assert.deepEqual(readActivity("Karaoke, 1 hour"), { label: "Karaoke", minutes: 60 });
  assert.deepEqual(readActivity("2 truths and a lie"), { label: "2 truths and a lie", minutes: null });
  assert.deepEqual(readActivity("Minute to win it 10"), { label: "Minute to win it 10", minutes: null });
});

test("a pasted list loses its bullets and boxes", () => {
  assert.deepEqual(listLines("- Cake\n* Ice\n\n1. Cups\n[ ] Plates\n- [x] Napkins\n12 chairs"), ["Cake", "Ice", "Cups", "Plates", "Napkins", "12 chairs"]);
});

test("what's on the list already isn't offered", () => {
  assert.deepEqual(notYet([{ label: "Cake" }, { label: "Food" }], [{ label: " cake" }]), [{ label: "Food" }]);
});
