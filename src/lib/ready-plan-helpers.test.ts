// Giving a part of a ready-made plan to one person (withHelpers), for every
// kind of plan.

import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanPlanFields, cleanPlanRow, emptyPlan, guestKey, hostKey, planChanges, planOnDay, planRows, suppliedBy, type EventPlan } from "./event-planning.ts";
import { HELPER_NAME_LENGTH, HELPER_PARTS, SEATING, helperParts, helpersOf, partOfSupply, partOfTime, partOfTodo, withHelper, withReadyPlan, type HelperPart, type ReadyChoices, type ReadyPlanKind } from "./ready-plan.ts";
import { READY_PLANS, planFromStarter } from "./ready-plans.ts";

const TODAY = "2027-01-04";
const START = { expected: 0, minutes: null, scene: null };
const MARIA = guestKey("5b0c7f0e-3a51-4e0b-9d55-0f3f0f4f9a10");
const ANA = hostKey("0d8f7c1c-52a5-4b33-8f0e-2f7a4d1f3b77");
// Any kind's plan, by its choices as every kind has them.
const [shower, birthday, kids] = READY_PLANS;
const newId = () => crypto.randomUUID();

/** Puts the plan for `choices` on `plan`, the way the Planning tab does. */
const use = (kind: ReadyPlanKind, plan: EventPlan, choices: ReadyChoices): EventPlan =>
  withReadyPlan(plan, kind.plan(choices), planFromStarter(plan.starter), { newId, today: TODAY, starter: kind.store(choices) });
const byKey = <T extends { key: string | null }>(rows: T[], key: string): T => {
  const found = rows.find((row) => row.key === key);
  assert.ok(found, key);
  return found;
};
const has = (rows: { key: string | null }[], key: string) => rows.some((row) => row.key === key);
/** A kind's usual choices with other values for some of its fields, by their label. */
function choose(kind: ReadyPlanKind, values: Record<string, string>): ReadyChoices {
  let choices = kind.start(START);
  for (const [label, value] of Object.entries(values)) {
    const field = kind.fields(choices).find((f) => f.label === label);
    assert.ok(field && field.look !== "number" && field.look !== "hours", label);
    choices = { ...choices, ...field.set(value) };
  }
  return choices;
}
/** Every value of every choice, one at a time, and the whole of each kind's activities. */
function* someOfEach(): Generator<{ kind: ReadyPlanKind; choices: ReadyChoices }> {
  for (const kind of READY_PLANS) {
    const usual = kind.start(START);
    yield { kind, choices: usual };
    yield { kind, choices: { ...usual, activities: kind.activitiesFor(usual).map((a) => a.id), favors: true } };
    // From the usual choices, and once more from each other place, since the place changes most.
    const pick = (from: ReadyChoices) => kind.fields(from).flatMap((field) => (field.look === "number" || field.look === "hours" ? [] : field.options.map((option) => ({ label: field.label, next: { ...from, ...field.set(option.value) } }))));
    for (const { label, next } of pick(usual)) {
      yield { kind, choices: next };
      if (/where|place|how much/i.test(label)) for (const second of pick(next)) yield { kind, choices: second.next };
    }
  }
}

/** What stays with the hosts, so nobody is offered it as a part. A new to-do or time goes here or in a part. */
const HOSTS_TODOS =
  /^todo\.(partner|wishes|date|place\.\w+|theme|guests|budget|no-gifts|registry|diet|allergies|invite|rain|toast|replies|helpers|count|confirm|video|playlist|tidy|gift-log|thanks|thanks-helpers|posting|neighbors|decoy|rides|shop|want\..+)$/;
const HOSTS_TIMES = /^time\.(breathe|arrive|surprise|food|group-photo|cake|gifts|mingle|goodbye|play|activity\..+)$/;

test("every row of every plan is in a part, or stays with the hosts", () => {
  for (const { kind, choices } of someOfEach()) {
    const plan = kind.plan(choices);
    for (const { key } of plan.todos) assert.ok(Boolean(partOfTodo(key)) !== HOSTS_TODOS.test(key), key);
    for (const { key } of plan.schedule) assert.ok(Boolean(partOfTime(key)) !== HOSTS_TIMES.test(key), key);
    for (const supply of plan.supplies) assert.ok(partOfSupply(supply) || ["food.restaurant", "food.venue"].includes(supply.key), supply.key);
  }
});

test("a plan with every part given out saves as it is, and each part's supplies are down to its person", () => {
  for (const { kind, choices } of someOfEach()) {
    const given = HELPER_PARTS.reduce((next, { id }) => withHelper(next, id, `Helper ${id}`), choices);
    const ready = kind.plan(given);
    const plan = use(kind, emptyPlan(), given);
    const name = JSON.stringify(given);
    for (const { kind: row, data } of planRows(planOnDay(plan, "2027-03-06", "14:00"))) assert.deepEqual(cleanPlanRow(row, data), data, name);
    assert.deepEqual(cleanPlanFields({ starter: plan.starter }).starter, plan.starter);
    assert.deepEqual(kind.store(kind.read(plan.starter)!), plan.starter);
    const keys = ready.todos.map((todo) => todo.key);
    assert.equal(new Set(keys).size, keys.length, `${name}: two to-dos share a key`);
    for (const supply of plan.supplies) {
      const part = partOfSupply({ key: supply.key!, group: supply.group });
      // Whoever sets up an easy shower picks up its ice, and whoever books a hall asks about its chairs.
      if (supply.askGuests || !part || supply.key === "food.ice" || (supply.group === SEATING && has(plan.todos, "todo.place.hall"))) continue;
      assert.deepEqual(suppliedBy(supply, plan.todos.filter((todo) => todo.timing!.daysBefore >= 0)), [`Helper ${part}`], `${name}: ${supply.key}`);
    }
    // What's left to buy is on a to-do whenever it was before.
    const onTodos = (todos: { supplies: string[] }[]) => new Set(todos.flatMap((todo) => todo.supplies));
    const now = onTodos(ready.todos);
    for (const key of onTodos(kind.plan(choices).todos)) assert.ok(now.has(key), `${name}: ${key} is on no to-do`);
    // Giving everything back is the plan it was.
    assert.deepEqual(use(kind, plan, choices).todos.map((todo) => todo.key).sort(), use(kind, emptyPlan(), choices).todos.map((todo) => todo.key).sort(), name);
  }
});

test("a part goes to a host, a guest or a typed name, and one person can have several", () => {
  let choices = withHelper(shower.start(START), "food", MARIA);
  choices = withHelper(choices, "games", ` ${"Aunt Rosa".padEnd(80, "a")} `);
  choices = withHelper(choices, "decor", MARIA);
  assert.deepEqual([...helpersOf(choices.helpers)], [["food", MARIA], ["decor", MARIA], ["games", "Aunt Rosa".padEnd(HELPER_NAME_LENGTH, "a")]]);
  // Saved in the 60 letters each choice gets.
  assert.deepEqual(cleanPlanFields({ starter: shower.store(choices) }).starter!.helpers, choices.helpers);
  assert.deepEqual([...helpersOf(withHelper(choices, "food", null).helpers).keys()], ["decor", "games"]);
  assert.deepEqual([...helpersOf(["cooking:Jo", "food:", "food", 7])], []);
  assert.equal("helpers" in shower.store(withHelper(shower.start(START), "food", null)), false);
});

test("the person is on the part's to-dos, activities and times, and on nothing else", () => {
  const plan = use(kids, emptyPlan(), withHelper(kids.start(START), "games", "Jo"));
  assert.ok(plan.activities.length > 0);
  for (const activity of plan.activities) assert.equal(activity.who, "Jo");
  for (const todo of plan.todos) assert.deepEqual(todo.who, partOfTodo(todo.key!) === "games" ? ["Jo"] : [], todo.key!);
  for (const row of plan.schedule) assert.equal(row.who, null, row.key!);
});

test("asking for help comes off the list once someone who isn't a host has a part", () => {
  const usual = birthday.start(START);
  const asks = (choices: ReadyChoices) => has(birthday.plan(choices).todos, "todo.helpers");
  assert.ok(asks(usual));
  assert.ok(asks(withHelper(usual, "food", ANA)));
  assert.ok(!asks(withHelper(usual, "food", MARIA)));
  // In an easy shower at home it also gets the chairs, so it stays until someone has those.
  const easy = choose(shower, { "How much do you want to do?": "easy" });
  const chairs = (choices: ReadyChoices) => shower.plan(choices).todos.filter((todo) => todo.supplies.includes("seat.chairs")).map((todo) => [todo.key, todo.who ?? []]);
  assert.deepEqual(chairs(withHelper(easy, "food", MARIA)), [["todo.helpers", []]]);
  assert.deepEqual(chairs(withHelper(easy, "setup", MARIA)), [["todo.borrow", [MARIA]]]);
  assert.deepEqual(chairs(withHelper(easy, "setup", ANA)), [["todo.borrow", [ANA]]]);
  assert.ok(has(shower.plan(withHelper(easy, "setup", ANA)).todos, "todo.helpers"));
});

test("an easy shower's one order is split between whoever has its parts", () => {
  const easy = choose(shower, { "How much do you want to do?": "easy" });
  const orders = (choices: ReadyChoices) => shower.plan(choices).todos.filter((todo) => todo.key.startsWith("todo.shop")).map((todo) => [todo.key, todo.who ?? []]);
  assert.deepEqual(orders(easy), [["todo.shop", []]]);
  assert.deepEqual(orders(withHelper(easy, "decor", MARIA)), [["todo.shop", []], ["todo.shop.decor", [MARIA]]]);
  const all = (["decor", "games", "setup"] as HelperPart[]).reduce((next, part) => withHelper(next, part, "Jo"), easy);
  assert.deepEqual(orders(all), [["todo.shop", ["Jo"]]]);
});

test("only the parts a plan has are offered, each with its to-dos", () => {
  const parts = (choices: ReadyChoices) => helperParts(shower.plan(choices)).map((part) => part.id);
  assert.deepEqual(parts(shower.start(START)), ["food", "decor", "games", "setup"]);
  assert.ok(!parts({ ...shower.start(START), activities: [], favors: false }).includes("games"));
  for (const { kind, choices } of someOfEach()) for (const part of helperParts(kind.plan(choices))) assert.ok(part.label);
});

test("giving a part to someone else moves only what the hosts left alone", () => {
  const usual = choose(shower, { "How much do you want to do?": "full" });
  let plan = use(shower, emptyPlan(), withHelper(usual, "food", MARIA));
  const [cake, shopping] = [byKey(plan.todos, "todo.cake"), byKey(plan.todos, "todo.groceries")];
  assert.deepEqual([cake.who, shopping.who], [[MARIA], [MARIA]]);
  plan = { ...plan, todos: plan.todos.map((todo) => (todo.id === cake.id ? { ...todo, who: [ANA] } : todo)) };
  plan = use(shower, plan, withHelper(usual, "food", "Jo"));
  assert.deepEqual([byKey(plan.todos, "todo.cake").who, byKey(plan.todos, "todo.groceries").who], [[ANA], ["Jo"]]);
  plan = use(shower, plan, usual);
  assert.deepEqual([byKey(plan.todos, "todo.cake").who, byKey(plan.todos, "todo.groceries").who], [[ANA], []]);
});

test("a person a host put on a row by hand keeps it when the plan would drop the row", () => {
  const usual = shower.start(START);
  const theirs = (change: (plan: EventPlan) => EventPlan) => use(shower, change(use(shower, emptyPlan(), withHelper(usual, "games", MARIA))), { ...usual, activities: [], favors: false });
  assert.equal(theirs((plan) => plan).activities.length, 0);
  assert.equal(theirs((plan) => ({ ...plan, activities: plan.activities.map((a, i) => (i === 0 ? { ...a, who: ANA } : a)) })).activities.length, 1);
});

test("a plan from before parts, with people put on it by hand, isn't changed by using it again", () => {
  const usual = shower.start(START);
  let plan = use(shower, emptyPlan(), usual);
  plan = { ...plan, todos: plan.todos.map((t) => ({ ...t, who: [ANA] })), supplies: plan.supplies.map((s) => ({ ...s, who: MARIA })), schedule: plan.schedule.map((r) => ({ ...r, who: MARIA })) };
  assert.deepEqual(planChanges(plan, use(shower, plan, usual)), []);
});
