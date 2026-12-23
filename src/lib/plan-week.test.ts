import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyPlan, newTodo, type Todo } from "./event-planning.ts";
import { PLAN_WEEK_LIMIT, planCountdown, planMonday, planWeek, planWeekSubject } from "./plan-week.ts";

const MONDAY = "2027-03-01";
const PARTY = "2027-03-27";

function todo(label: string, due: string | null, overrides: Partial<Todo> = {}): Todo {
  return { ...newTodo(label, label), due, ...overrides };
}

function week(todos: Todo[], overrides: Partial<Parameters<typeof planWeek>[0]> = {}) {
  return planWeek({
    plan: { ...emptyPlan(), todos },
    facts: null,
    people: { "host:a": "Alex Kim", "host:m": "Maria Lopez", "guest:g": "Glinda Good" },
    hosts: ["a", "m"],
    me: "a",
    signupRows: [],
    eventDate: PARTY,
    monday: MONDAY,
    ...overrides,
  });
}

test("goes on Mondays before the party, by the event's own time zone", () => {
  const at = new Date("2027-03-01T15:00:00Z");
  assert.equal(planMonday({ event_date: PARTY, time_zone: "America/Los_Angeles" }, at), MONDAY);
  assert.equal(planMonday({ event_date: PARTY, time_zone: null }, at), MONDAY);
  // It's already Tuesday in Tokyo, whose Monday started on Sunday's run.
  assert.equal(planMonday({ event_date: PARTY, time_zone: "Asia/Tokyo" }, at), null);
  assert.equal(planMonday({ event_date: PARTY, time_zone: "Asia/Tokyo" }, new Date("2027-02-28T15:00:00Z")), MONDAY);
  assert.equal(planMonday({ event_date: PARTY, time_zone: "America/New_York" }, new Date("2027-03-02T15:00:00Z")), null);
});

test("doesn't go on the party's own day, after it, or with no date", () => {
  const at = new Date("2027-03-01T15:00:00Z");
  assert.equal(planMonday({ event_date: MONDAY, time_zone: null }, at), null);
  assert.equal(planMonday({ event_date: "2027-02-20", time_zone: null }, at), null);
  assert.equal(planMonday({ event_date: null, time_zone: null }, at), null);
});

test("lists what's past due or due by Sunday, and nothing later or done", () => {
  const found = week([
    todo("Late", "2027-02-20", { who: ["host:a"] }),
    todo("Today", MONDAY, { who: ["host:a"] }),
    todo("Sunday", "2027-03-07", { who: ["host:a"] }),
    todo("Next Monday", "2027-03-08", { who: ["host:a"] }),
    todo("Done", MONDAY, { who: ["host:a"], status: "done" }),
    todo("No date", null, { who: ["host:a"] }),
  ]);
  assert.deepEqual(found?.groups, [
    {
      who: "You",
      todos: [
        { id: "Late", label: "Late", when: "Past due, Feb 20", late: true },
        { id: "Today", label: "Today", when: "Today", late: false },
        { id: "Sunday", label: "Sunday", when: "Sunday", late: false },
      ],
    },
  ]);
  assert.equal(found?.count, 3);
  assert.equal(found?.daysToGo, 26);
});

test("says nothing in a week with nothing due", () => {
  assert.equal(week([todo("Later", "2027-03-20")]), null);
  assert.equal(week([]), null);
});

test("a date counted from the party is worked out from it", () => {
  const found = week([todo("Order the cake", null, { timing: { daysBefore: 21, since: "2027-01-01" }, who: ["host:m"] })]);
  assert.deepEqual(found?.groups, [
    { who: "Maria", todos: [{ id: "Order the cake", label: "Order the cake", when: "Saturday", late: false }] },
  ]);
});

test("puts the reader's own first, and what nobody has last", () => {
  const todos = [
    todo("Nobody's", MONDAY),
    todo("Maria's", MONDAY, { who: ["host:m"] }),
    todo("Both", MONDAY, { who: ["host:m", "host:a"] }),
    todo("Glinda's and Aunt Em's", MONDAY, { who: ["guest:g", "Aunt Em"] }),
    todo("Mine", MONDAY, { who: ["host:a"] }),
  ];
  assert.deepEqual(week(todos)?.groups.map((g) => g.who), ["You", "You and Maria", "Maria", "Glinda and Aunt Em", "Nobody yet"]);
  // Maria's copy of the same week.
  assert.deepEqual(week(todos, { me: "m" })?.groups.map((g) => g.who), ["You", "You and Alex", "Glinda and Aunt Em", "Alex", "Nobody yet"]);
});

test("a to-do guests were asked to do says who signed up", () => {
  const asked = todo("Bring chairs", MONDAY, { askGuests: true, signupItemId: "row" });
  assert.equal(week([asked], { signupRows: [{ id: "row", names: ["Glinda", "Boq"] }] })?.groups[0].who, "Glinda and Boq");
  assert.equal(week([asked], { signupRows: [{ id: "row", names: [] }] })?.groups[0].who, "Nobody has signed up yet");
});

test("with one host, what nobody has is theirs and needs no heading", () => {
  const found = week([todo("Nobody's", MONDAY), todo("Mine", MONDAY, { who: ["host:a"] })], { hosts: ["a"] });
  assert.deepEqual(found?.groups.map((g) => [g.who, g.todos.length]), [[null, 2]]);
  const withHelper = week([todo("Nobody's", MONDAY), todo("Aunt Em's", MONDAY, { who: ["Aunt Em"] })], { hosts: ["a"] });
  assert.deepEqual(withHelper?.groups.map((g) => g.who), ["You", "Aunt Em"]);
});

test("a long week lists the first ones and counts the rest", () => {
  const found = week(Array.from({ length: PLAN_WEEK_LIMIT + 4 }, (_, i) => todo(`To-do ${i}`, MONDAY)));
  assert.equal(found?.groups.flatMap((g) => g.todos).length, PLAN_WEEK_LIMIT);
  assert.equal(found?.more, 4);
  assert.equal(found?.count, PLAN_WEEK_LIMIT + 4);
});

test("leaves out what the event has already done", () => {
  const facts = { date: true, place: true, guests: true, invited: true, gifts: true, diet: true };
  const sent = todo("Send the invitations", MONDAY, { key: "todo.invite" });
  assert.equal(week([sent], { facts })?.count ?? 0, 0);
  assert.equal(week([sent], { facts: { ...facts, invited: false } })?.count, 1);
});

test("the subject and the countdown", () => {
  assert.equal(planWeekSubject("Sam's Baby Shower", { count: 1 }), "This week for Sam's Baby Shower: 1 to-do");
  assert.equal(planWeekSubject("Sam's Baby Shower", { count: 3 }), "This week for Sam's Baby Shower: 3 to-dos");
  assert.equal(planCountdown(1), "It's tomorrow");
  assert.equal(planCountdown(26), "26 days to go");
});
