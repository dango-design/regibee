import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cleanPlanFields,
  cleanPlanRow,
  costLines,
  emptyPlan,
  guestKey,
  headcount,
  hostKey,
  newSupply,
  newTodo,
  planChanges,
  planFromSaved,
  planRows,
  quoteTotal,
  signupAsk,
  sortTodos,
  splitCosts,
  supplyGroups,
  venueFit,
  type EventPlan,
} from "./event-planning.ts";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";
const HOST = hostKey("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
const GUEST = guestKey("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");

function plan(change: Partial<EventPlan> = {}): EventPlan {
  return { ...emptyPlan(), ...change };
}

test("nothing to save when the plan is the same", () => {
  const one = plan({ supplies: [newSupply("Seating", "Chairs", A)] });
  assert.deepEqual(planChanges(one, structuredClone(one)), []);
});

test("only the row that changed is saved", () => {
  const before = plan({ supplies: [newSupply("Seating", "Chairs", A), newSupply("Seating", "Tables", B)] });
  const after = { ...before, supplies: [before.supplies[0], { ...before.supplies[1], got: true }] };
  const changes = planChanges(before, after);
  assert.equal(changes.length, 1);
  assert.deepEqual({ type: changes[0].type, id: (changes[0] as { id: string }).id }, { type: "put", id: B });
});

test("a new row, a removed row and a changed field are three changes", () => {
  const before = plan({ supplies: [newSupply("Seating", "Chairs", A)], pickedVenue: null });
  const after = plan({ todos: [newTodo("Book the hall", B)], pickedVenue: C });
  const changes = planChanges(before, after);
  assert.deepEqual(
    changes.map((c) => c.type),
    ["put", "remove", "set"],
  );
  assert.deepEqual(changes[2], { type: "set", fields: { pickedVenue: C } });
});

test("a picture on the board is a row of its own, and the theme's name a field", () => {
  const before = plan();
  const after = plan({ theme: { name: "Woodland", colors: ["#aabbcc"], note: "", pictures: [{ id: A, src: null, caption: "Arch", link: "https://example.com/arch" }] } });
  const changes = planChanges(before, after);
  assert.equal(changes[0].type === "put" && changes[0].kind, "picture");
  assert.deepEqual(changes[1], { type: "set", fields: { theme: { name: "Woodland", colors: ["#aabbcc"], note: "" } } });
});

test("a row with no name can't be saved", () => {
  assert.equal(cleanPlanRow("supply", { label: "  " }), null);
  assert.equal(cleanPlanRow("todo", {}), null);
  assert.equal(cleanPlanRow("time", { label: "Cake", time: "25:00" }), null);
  assert.equal(cleanPlanRow("cost", { label: "Deposit", amount: 0 }), null);
  assert.equal(cleanPlanRow("picture", { caption: "Nothing to show" }), null);
});

test("cleaning keeps what's valid and drops the rest", () => {
  const supply = cleanPlanRow("supply", {
    label: "  Chairs ",
    group: "",
    quantity: 6.4,
    perGuest: true,
    source: "steal",
    cost: -5,
    paidBy: "Dorothy",
    who: "Dorothy",
    extra: "ignored",
  });
  assert.deepEqual(supply, {
    group: "Other",
    label: "Chairs",
    quantity: 6,
    perGuest: true,
    source: null,
    who: "Dorothy",
    got: false,
    cost: null,
    // Nobody paid for something with no cost.
    paidBy: null,
    note: null,
    askGuests: false,
    signupItemId: null,
  });
});

test("something guests are asked for has no host on it", () => {
  assert.equal(cleanPlanRow("supply", { label: "Canopy", askGuests: true, who: "Dorothy" })?.who, null);
  assert.deepEqual(cleanPlanRow("todo", { label: "Set up", askGuests: true, who: ["Dorothy"], needed: 99 })?.who, []);
  assert.equal(cleanPlanRow("todo", { label: "Set up", askGuests: true, needed: 99 })?.needed, 1);
});

test("a host or guest who isn't on the event can't be named, and a typed name can", () => {
  const cleaning = { person: (key: string) => key === HOST };
  assert.deepEqual(cleanPlanRow("todo", { label: "Cake", who: [HOST, GUEST, "Aunt Em"] }, cleaning)?.who, [HOST, "Aunt Em"]);
  assert.equal(cleanPlanRow("cost", { label: "Deposit", amount: 50, paidBy: GUEST }, cleaning)?.paidBy, null);
});

test("links must be web addresses, and a picture one the board may show", () => {
  assert.equal(cleanPlanRow("venue", { name: "Hall", link: "javascript:alert(1)" })?.link, null);
  assert.equal(cleanPlanRow("venue", { name: "Hall", link: "https://example.com/hall" })?.link, "https://example.com/hall");
  const cleaning = { picture: (src: string) => src.startsWith("https://files.example/event/") };
  assert.equal(cleanPlanRow("picture", { src: "https://elsewhere.example/a.jpg", link: "https://example.com" }, cleaning)?.src, null);
  assert.equal(cleanPlanRow("picture", { src: "https://elsewhere.example/a.jpg" }, cleaning), null);
  assert.equal(cleanPlanRow("picture", { src: "https://files.example/event/a.jpg" }, cleaning)?.src, "https://files.example/event/a.jpg");
});

test("only the fields named are cleaned, so a save writes nothing else", () => {
  assert.deepEqual(cleanPlanFields({ pickedVenue: "nope" }), { pickedVenue: null });
  assert.deepEqual(cleanPlanFields({ groups: ["Games", " Games ", "", 4] }), { groups: ["Games"] });
  assert.deepEqual(cleanPlanFields({ theme: { name: "Woodland", colors: ["#AABBCC", "red"], note: 3 } }), {
    theme: { name: "Woodland", colors: ["#AABBCC"], note: "" },
  });
  assert.deepEqual(cleanPlanFields({ splitBetween: null }), { splitBetween: null });
});

test("a saved plan reads back as it was", () => {
  const supply = { ...newSupply("Seating", "Chairs", A), quantity: 6, source: "rent" as const };
  const todo = { ...newTodo("Book the rentals", B), supplyIds: [A], who: [HOST] };
  const saved = plan({
    supplies: [supply],
    todos: [todo],
    venues: [{ id: C, name: "Hall", address: "1 Main St", link: null, fits: 60, cost: 150, paidBy: HOST, details: "", comesWith: [A] }],
    pickedVenue: C,
    groups: ["Seating"],
  });
  const read = planFromSaved({ pickedVenue: C, groups: ["Seating"] }, planRows(saved));
  assert.deepEqual(read, saved);
});

test("reading drops links to rows that are gone", () => {
  const todo = { ...newTodo("Book the rentals", B), supplyIds: [A, C] };
  const read = planFromSaved({ pickedVenue: C, pickedQuote: C }, planRows(plan({ supplies: [newSupply("Seating", "Chairs", A)], todos: [todo] })));
  assert.deepEqual(read.todos[0].supplyIds, [A]);
  assert.equal(read.pickedVenue, null);
  assert.equal(read.pickedQuote, null);
});

test("a row stops asking guests once its sign-up row is gone", () => {
  const rows = planRows(plan({ supplies: [{ ...newSupply("Shade", "Canopy", A), askGuests: true, signupItemId: B }] }));
  assert.equal(planFromSaved({}, rows, { signupItems: new Set([B]) }).supplies[0].askGuests, true);
  const gone = planFromSaved({}, rows, { signupItems: new Set() }).supplies[0];
  assert.deepEqual([gone.askGuests, gone.signupItemId], [false, null]);
  // Asking with no row yet, as when the sheet couldn't take it, reads as not asking.
  const unlinked = planRows(plan({ todos: [{ ...newTodo("Set up", A), askGuests: true }] }));
  assert.equal(planFromSaved({}, unlinked).todos[0].askGuests, false);
});

test("a guest taken off the event comes off the plan", () => {
  const rows = planRows(plan({ todos: [{ ...newTodo("Set up", A), who: [HOST, GUEST] }] }));
  assert.deepEqual(planFromSaved({}, rows, { person: (key) => key === HOST }).todos[0].who, [HOST]);
});

test("a row of a kind this version doesn't know is left out", () => {
  assert.deepEqual(planFromSaved({}, [{ id: A, kind: "seating_chart", data: { label: "x" } }]), emptyPlan());
});

test("what a supply or a to-do asks guests for", () => {
  assert.deepEqual(signupAsk("supply", { label: "Canopy", quantity: 2 }), { label: "Canopy", needed: 2 });
  assert.deepEqual(signupAsk("supply", { label: "Cake", quantity: null }), { label: "Cake", needed: 1 });
  assert.deepEqual(signupAsk("supply", { label: "Cups", quantity: 400 }), { label: "Cups", needed: 50 });
  assert.deepEqual(signupAsk("todo", { label: "Set up", needed: 3 }), { label: "Set up", needed: 3 });
});

test("supplies sit under the saved headings, then any a supply adds", () => {
  assert.deepEqual(supplyGroups({ groups: ["Food", "Games"], supplies: [newSupply("Games", "Prizes", A), newSupply("Music", "Speaker", B)] }), [
    "Food",
    "Games",
    "Music",
  ]);
});

test("open to-dos come first, by priority and then date", () => {
  const todos = [
    { ...newTodo("Done", "d"), status: "done" as const, priority: "high" as const },
    { ...newTodo("Later", "l"), due: "2027-01-10" },
    { ...newTodo("Sooner", "s"), due: "2027-01-05" },
    { ...newTodo("Urgent", "u"), priority: "high" as const },
  ];
  assert.deepEqual(
    sortTodos(todos).map((t) => t.label),
    ["Urgent", "Sooner", "Later", "Done"],
  );
});

test("a place fits the people coming, or is tight if everyone waiting comes too", () => {
  const count = headcount([
    { rsvp_status: "yes", party_size: 2, kids_count: 1 },
    { rsvp_status: "maybe", party_size: 1 },
    { rsvp_status: "no", party_size: 1 },
  ]);
  assert.deepEqual(count, { coming: 2, kids: 1, waiting: 1 });
  assert.equal(venueFit(10, count), "roomy");
  assert.equal(venueFit(2, count), "tight");
  assert.equal(venueFit(1, count), "small");
  assert.equal(venueFit(null, count), null);
});

test("costs: the picked place, the picked rentals, supplies and anything else", () => {
  const chairs = { ...newSupply("Seating", "Chairs", A), quantity: 10, source: "rent" as const, cost: 99 };
  const cake = { ...newSupply("Food", "Cake", B), cost: 85, paidBy: "Dorothy" };
  const quote = { id: "q", name: "Rentals Co", link: null, prices: { [A]: 3 }, delivery: 40 };
  assert.deepEqual(quoteTotal(quote, [chairs]), { total: 70, missing: 0 });
  const full = plan({
    supplies: [chairs, cake],
    venues: [{ id: C, name: "Hall", address: "", link: null, fits: null, cost: 150, paidBy: "Glinda", details: "", comesWith: [] }],
    pickedVenue: C,
    quotes: [quote],
    pickedQuote: "q",
    quotePaidBy: "Glinda",
    otherCosts: [{ id: "o", label: "Permit", amount: 25, paidBy: null }],
  });
  const lines = costLines(full);
  // The chairs are in the rental's line, not counted again at their own cost.
  assert.deepEqual(
    lines.map((l) => [l.label, l.amount]),
    [
      ["Hall", 150],
      ["Rentals from Rentals Co", 70],
      ["Cake", 85],
      ["Permit", 25],
    ],
  );
  const { total, each, shares } = splitCosts(lines, ["Glinda", "Dorothy"]);
  assert.equal(total, 330);
  assert.equal(each, 165);
  assert.deepEqual(shares, [
    { name: "Glinda", paid: 220, balance: 55 },
    { name: "Dorothy", paid: 85, balance: -80 },
  ]);
});
