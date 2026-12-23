import assert from "node:assert/strict";
import { test } from "node:test";
import { handOut, helperLine, helperText, planHelpers, type Helper, type HelperInput } from "./event-planning-helper.ts";
import { copyPlan } from "./event-planning-copy.ts";
import { cleanPlanFields, emptyPlan, guestKey, hostKey, newActivity, newSupply, newTime, newTodo, planChanges, planFields, planFromSaved, planOnDay, planRows, type EventPlan, type PersonKey, type Supply, type Todo } from "./event-planning.ts";
import { HELPER_PARTS, withHelper, withReadyPlan, type ReadyChoices } from "./ready-plan.ts";
import { READY_PLANS } from "./ready-plans.ts";

const DAY = "2027-05-01";
const TODAY = "2027-03-01";
const ME = hostKey("0d8f7c1c-52a5-4b33-8f0e-2f7a4d1f3b77");
const MARIA = guestKey("5b0c7f0e-3a51-4e0b-9d55-0f3f0f4f9a10");
const EVENT = { title: "Baby shower", when: "Saturday, May 1, 2027 · 2 PM" };
const newId = () => crypto.randomUUID();

const supply = (id: string, label: string, more: Partial<Supply> = {}): Supply => ({ ...newSupply("Food", label, id), ...more });
const todo = (id: string, label: string, more: Partial<Todo> = {}): Todo => ({ ...newTodo(label, id), ...more });
const inputOf = (change: Partial<EventPlan>, more: Partial<HelperInput> = {}): HelperInput => ({
  plan: { ...emptyPlan(), ...change },
  eventDate: DAY,
  startTime: "14:00",
  endTime: "17:00",
  eventPlace: { name: "Glinda's house", address: "1 Yellow Brick Rd\nSan Jose, CA 95131" },
  ...more,
});
const helpers = (input: HelperInput) => planHelpers(input, { me: ME, hosts: [ME] });
const only = (input: HelperInput): Helper => {
  const all = helpers(input);
  assert.equal(all.length, 1);
  return all[0];
};
const textOf = (input: HelperInput) => helperText(only(input), input, EVENT);
/** The plan of a kind, with these parts given out, on the day. */
function planWith(kind: (typeof READY_PLANS)[number], parts: Record<string, PersonKey>, change: Partial<ReadyChoices> & Record<string, unknown> = {}): EventPlan {
  let choices: ReadyChoices = { ...kind.start({ expected: 20, minutes: null, scene: null }), ...change };
  for (const { id } of HELPER_PARTS) if (parts[id]) choices = withHelper(choices, id, parts[id]);
  return planOnDay(withReadyPlan(emptyPlan(), kind.plan(choices), null, { newId, today: TODAY, starter: kind.store(choices) }), DAY, "14:00");
}

test("a helper's text has what's left to do and get, and their times", () => {
  const input = inputOf({
    todos: [
      todo("chairs", "Take the chairs back", { who: [MARIA], due: "2027-05-03", supplyIds: ["chairs"] }),
      todo("order", "Order the cake", { who: [MARIA, ME], due: "2027-04-17", supplyIds: ["cake"] }),
      todo("greet", "Greet everyone", { who: [MARIA], due: DAY }),
      todo("photos", "Bring a camera", { who: [MARIA] }),
      todo("menu", "Pick the menu", { who: [MARIA], due: "2027-04-01", status: "done" }),
      todo("invite", "Send the invitations", { who: [ME], due: "2027-04-01" }),
    ],
    supplies: [
      supply("cake", "Cake"),
      supply("plates", "Plates", { who: MARIA, quantity: 40 }),
      supply("cups", "Cups", { who: MARIA, got: true }),
      supply("chairs", "Chairs"),
      supply("tables", "Tables", { who: MARIA, source: "place" }),
      supply("ice", "Ice", { who: ME }),
    ],
    activities: [{ ...newActivity("Bingo", "bingo"), who: MARIA }, newActivity("Trivia", "trivia"), { ...newActivity("Guest book", "book"), who: MARIA }],
    schedule: [{ ...newTime("15:00", "Games", "games"), activityIds: ["bingo", "trivia"] }, { ...newTime("16:00", "Cake", "cut"), who: MARIA }, newTime("17:00", "Clean up", "clean")],
  });
  assert.equal(
    textOf(input),
    [
      "Baby shower\nSaturday, May 1, 2027 · 2 PM\nGlinda's house, 1 Yellow Brick Rd, San Jose, CA 95131",
      "TO DO\nBy Apr 17: Order the cake\nOn the day: Greet everyone\nBy May 3: Take the chairs back\nBring a camera",
      "TO GET\nCake · Plates (40)",
      "ON THE DAY\n3:00 PM: Games: Bingo\n4:00 PM: Cake\nGuest book",
    ].join("\n\n"),
  );
  assert.equal(helperLine(only(input)), "4 to do · 2 to get · 3 on the day");
});

test("no money or a host's own notes are ever in it", () => {
  const input = inputOf({
    supplies: [supply("cake", "Cake", { who: MARIA, cost: 4321, estimate: 5432, paidBy: ME, note: "Cash, 6543" })],
    todos: [todo("tip", "Tip the driver", { who: [MARIA], due: DAY, note: "About 7654" })],
    venues: [{ id: "v", name: "Hall", address: "2 Main St", link: null, fits: 40, cost: 8765, paidBy: ME, details: "Deposit 9876", comesWith: [] }],
    pickedVenue: "v",
    otherCosts: [{ id: "o", label: "Parking permit", amount: 1234, paidBy: MARIA }],
    notes: [{ id: "n", title: "Budget", body: "2345", onSheet: true, key: null }],
  });
  assert.doesNotMatch(textOf(input) + JSON.stringify(only(input)), /4321|5432|6543|7654|8765|9876|1234|2345|Parking permit|Budget|\$/);
  // Nor a ready-made plan's guesses, whichever part it is. A note a host changed isn't the plan's own words any more.
  for (const kind of READY_PLANS)
    for (const { id } of HELPER_PARTS) {
      const plan = planWith(kind, { [id]: MARIA });
      const edited = { ...plan, supplies: plan.supplies.map((s) => ({ ...s, note: `${s.note ?? ""} Paid 9876`, cost: 9876 })), notes: plan.notes.map((n) => ({ ...n, body: "Deposit 9876" })) };
      assert.doesNotMatch(textOf(inputOf(plan)), /\$|undefined|null/, `${kind.id} ${id}`);
      assert.doesNotMatch(textOf(inputOf(edited)), /9876|\$/, `${kind.id} ${id}`);
    }
});

test("whoever has the food gets the foods to skip, and how much to order", () => {
  const [shower] = READY_PLANS;
  const easy = shower.fields(shower.start({ expected: 20, minutes: null, scene: null })).find((field) => field.label === "How much do you want to do?")!;
  assert.ok(easy.look !== "number" && easy.look !== "hours");
  const plan = planWith(shower, { food: MARIA, games: "Jo" }, easy.set("easy"));
  const [maria, jo] = [MARIA, "Jo"].map((key) => {
    const input = inputOf(plan);
    return helperText(helpers(input).find((helper) => helper.key === key)!, input, EVENT);
  });
  assert.match(maria, /FOOD TO SKIP IN PREGNANCY\nSkip raw-milk cheese/);
  assert.match(maria, /Food to order: .*For 20: 40 /);
  // That line is for a host: someone planning a surprise can't ask.
  assert.doesNotMatch(maria, /Ask the guest of honor/);
  assert.doesNotMatch(jo, /PREGNANCY/);
  // It goes with the note.
  const without = inputOf({ ...plan, notes: plan.notes.filter((note) => note.key !== "note.food-safety") });
  assert.doesNotMatch(helperText(helpers(without).find((helper) => helper.key === MARIA)!, without, EVENT), /PREGNANCY/);
});

test("a surprise says to keep it a secret", () => {
  const change = { todos: [todo("a", "Order the cake", { who: [MARIA] })] };
  assert.doesNotMatch(textOf(inputOf(change)), /secret/);
  assert.match(textOf(inputOf({ ...change, starter: { kind: "birthday", planner: "surprise" } })), /It's a surprise, so please keep it a secret\./);
});

test("with no date or start time yet, it says how long before the party and no clock times", () => {
  const plan = planWith(READY_PLANS[0], { setup: MARIA });
  const input = inputOf(planOnDay(plan, null, null), { eventDate: null, startTime: null, endTime: null, eventPlace: { name: null, address: null } });
  const text = textOf(input);
  assert.match(text, /^Baby shower/);
  assert.match(text, /days before: |weeks before: /);
  assert.match(text, /ON THE DAY\nSet up/);
  assert.doesNotMatch(text, /\d:\d\d [AP]M/);
});

test("ticking things off isn't a change, and a new date, amount, place or job is", () => {
  const change: Partial<EventPlan> = {
    todos: [todo("a", "Order the cake", { who: [MARIA], due: "2027-04-17", supplyIds: ["cake"] }), todo("b", "Send the invitations", { who: [ME] })],
    supplies: [supply("cake", "Cake", { quantity: 2 }), supply("ice", "Ice")],
    schedule: [{ ...newTime("16:00", "Cake", "t"), who: MARIA }],
  };
  const sent = (now: Partial<EventPlan>, more: Partial<HelperInput> = {}) =>
    only(inputOf({ ...change, handedOut: { [MARIA]: handOut(inputOf(change), MARIA, TODAY) }, ...now }, more)).sent;
  const same = { on: TODAY, changed: false };
  const changed = { on: TODAY, changed: true };
  assert.deepEqual(sent({}), same);
  assert.deepEqual(sent({ todos: change.todos!.map((t) => ({ ...t, status: "done" })), supplies: change.supplies!.map((s) => ({ ...s, got: true, cost: 40 })) }), same);
  // Someone else's things, and new ids for the same ones.
  assert.deepEqual(sent({ todos: [...change.todos!, todo("c", "Make a playlist", { who: [ME] })] }), same);
  assert.deepEqual(sent({ todos: change.todos!.map((t) => ({ ...t, due: "2027-04-18" })) }), changed);
  assert.deepEqual(sent({ supplies: change.supplies!.map((s) => ({ ...s, quantity: 3 })) }), changed);
  assert.deepEqual(sent({ supplies: change.supplies!.map((s) => (s.id === "ice" ? { ...s, who: MARIA } : s)) }), changed);
  assert.deepEqual(sent({ schedule: [{ ...newTime("16:30", "Cake", "t"), who: MARIA }] }), changed);
  assert.deepEqual(sent({}, { eventDate: "2027-05-02" }), changed);
  assert.deepEqual(sent({}, { eventPlace: { name: "The park", address: null } }), changed);
  assert.equal(only(inputOf(change)).sent, null);
});

test("everyone but the viewer is listed, and someone whose part went to another person still is", () => {
  const change = { todos: [todo("a", "Order the cake", { who: ["Jo", ME] })] };
  assert.deepEqual(helpers(inputOf(change)).map((helper) => helper.key), ["Jo"]);
  assert.deepEqual(helpers(inputOf({ todos: [todo("a", "Order the cake", { who: [ME] })] })), []);
  const input = inputOf({ ...change, handedOut: { [MARIA]: { on: TODAY, mark: "x" } } });
  const maria = helpers(input).find((helper) => helper.key === MARIA)!;
  assert.deepEqual(maria.sent, { on: TODAY, changed: true });
  assert.equal(helperLine(maria), "Nothing now");
  assert.match(helperText(maria, input, EVENT), /There's nothing on your list now\.$/);
  // Once they've been told, it isn't a change any more.
  const told = { ...input, plan: { ...input.plan, handedOut: { [MARIA]: handOut(input, MARIA, TODAY) } } };
  assert.equal(helpers(told).find((helper) => helper.key === MARIA)!.sent!.changed, false);
  const done = inputOf({ todos: [todo("a", "Order the cake", { who: ["Jo"], status: "done" })] });
  assert.equal(helperLine(only(done)), "All done");
  assert.match(textOf(done), /Everything on your list is done/);
});

test("who was sent their part is saved, only for people on the event", () => {
  const plan = { ...emptyPlan(), handedOut: { [MARIA]: { on: TODAY, mark: "abc" }, Jo: { on: TODAY, mark: "def" } } };
  assert.deepEqual(planChanges(emptyPlan(), plan), [{ type: "set", fields: { handedOut: plan.handedOut } }]);
  assert.deepEqual(planFromSaved(planFields(plan), planRows(plan)).handedOut, plan.handedOut);
  assert.deepEqual(cleanPlanFields({ handedOut: plan.handedOut }, { person: (key) => key !== MARIA }).handedOut, { Jo: { on: TODAY, mark: "def" } });
  assert.deepEqual(cleanPlanFields({ handedOut: { Jo: { on: "soon", mark: 7 }, "": { on: TODAY }, Al: { on: TODAY, extra: 1 } } }).handedOut, { Al: { on: TODAY, mark: "" } });
  assert.deepEqual(cleanPlanFields({ handedOut: null }).handedOut, {});
  // A plan from before this has no column for it.
  assert.deepEqual(planFromSaved({ theme: null }, []).handedOut, {});
});

test("someone taken off the event loses their part, and a copied event keeps only the people on it", () => {
  const plan = planWith(READY_PLANS[0], { food: MARIA, games: "Jo", setup: ME });
  const starter = cleanPlanFields({ starter: plan.starter }, { person: (key) => key === ME }).starter!;
  assert.deepEqual(starter.helpers, ["games:Jo", `setup:${ME}`]);
  const theirs = guestKey("7d0c7f0e-3a51-4e0b-9d55-0f3f0f4f9a11");
  const copy = copyPlan(
    { ...plan, handedOut: { [MARIA]: { on: TODAY, mark: "abc" } } },
    { newId, move: (date) => date, today: TODAY, person: (key) => (key === MARIA ? theirs : key === ME ? null : key), signupItems: new Map(), keepPlace: true },
  );
  assert.deepEqual(copy.starter!.helpers, [`food:${theirs}`, "games:Jo"]);
  assert.deepEqual(copy.handedOut, {});
  assert.deepEqual(copy.todos.find((t) => t.key === "todo.cake")!.who, [theirs]);
});
