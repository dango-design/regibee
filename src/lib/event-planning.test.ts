import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cleanPlanFields,
  cleanPlanRow,
  costLines,
  dueDate,
  emptyPlan,
  guestKey,
  headcount,
  hostKey,
  goesWithActivity,
  isAnythingPlanned,
  lengthLabel,
  likelyTotal,
  newActivity,
  newSupply,
  newTime,
  newTodo,
  planChanges,
  planFromSaved,
  planOnDay,
  planPeople,
  planRows,
  quoteTotal,
  runsTime,
  shortName,
  signupAsk,
  sortTodos,
  splitCosts,
  suppliedBy,
  suppliesAt,
  supplyGroups,
  supplyNeedsSomeone,
  timesFor,
  timingLabel,
  todoNeedsSomeone,
  todosByWhen,
  venueFit,
  withActivity,
  withoutActivity,
  type EventPlan,
  dayRows,
  untilLabel,
  timeForActivity,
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
    estimate: null,
    // Nobody paid for something with no cost.
    paidBy: null,
    note: null,
    askGuests: false,
    signupItemId: null,
    key: null,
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

test("anything a host saved counts as planned, and a row made by hiding the tab doesn't", () => {
  // The columns of an event_plans row with only its defaults.
  const untouched = { theme: {}, pickedVenue: null, pickedQuote: null, quotePaidBy: null, splitBetween: null, groups: [], starter: null };
  const planned = (fields: object, rows: Parameters<typeof planFromSaved>[1] = []) => isAnythingPlanned(planFromSaved({ ...untouched, ...fields }, rows));
  assert.equal(isAnythingPlanned(emptyPlan()), false);
  assert.equal(planned({}), false);
  // A theme that was cleared again.
  assert.equal(planned({ theme: { name: "", colors: [], note: "" } }), false);

  assert.equal(planned({}, planRows(plan({ supplies: [newSupply("Seating", "Chairs", A)] }))), true);
  assert.equal(planned({}, [{ id: A, kind: "picture", data: { src: "https://example.com/a.jpg" } }]), true);
  assert.equal(planned({ theme: { name: "Garden" } }), true);
  assert.equal(planned({ theme: { colors: ["#aabbcc"] } }), true);
  assert.equal(planned({ theme: { note: "Lots of green" } }), true);
  assert.equal(planned({ groups: ["Seating"] }), true);
  assert.equal(planned({ quotePaidBy: HOST }), true);
  assert.equal(planned({ splitBetween: [HOST] }), true);
  assert.equal(planned({ starter: { kind: "baby_shower", people: 20 } }), true);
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
  // One guest brings all the cups, or a chair for everyone. The name says how many.
  assert.deepEqual(signupAsk("supply", { label: "Cups", quantity: 400 }), { label: "Cups (400)", needed: 1 });
  assert.deepEqual(signupAsk("supply", { label: "Chairs", quantity: 8, perGuest: true }), { label: "Chairs (8)", needed: 1 });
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

test("a due date counts back from the party", () => {
  assert.equal(dueDate({ daysBefore: 35, since: "2027-01-01" }, "2027-06-05"), "2027-05-01");
  assert.equal(dueDate({ daysBefore: -3, since: "2027-01-01" }, "2027-06-05"), "2027-06-08");
});

test("a party that's soon squeezes the dates in, in order, none before the plan was made", () => {
  for (const left of [0, 1, 3, 10, 20, 55]) {
    const since = "2027-03-01";
    const party = new Date(Date.UTC(2027, 2, 1 + left)).toISOString().slice(0, 10);
    const dates = [56, 49, 35, 21, 14, 7, 2, 1, 0].map((daysBefore) => dueDate({ daysBefore, since }, party));
    assert.deepEqual(dates, [...dates].sort(), `${left} days`);
    assert.ok(dates[0] >= since && dates.at(-1) === party, `${left} days: ${dates}`);
  }
  // With time for it, the last week stays as it is.
  assert.equal(dueDate({ daysBefore: 2, since: "2027-03-01" }, "2027-03-21"), "2027-03-19");
});

test("dates and times move with the party, and one a host set doesn't", () => {
  const one = plan({
    todos: [{ ...newTodo("Order the cake", A), timing: { daysBefore: 14, since: "2027-01-01" } }, { ...newTodo("Call Em", B), due: "2027-02-02" }],
    schedule: [{ ...newTime("00:00", "Cake", C), fromStart: 90 }, newTime("12:00", "Set up", B)],
  });
  const shown = (date: string | null, start: string | null) => {
    const on = planOnDay(one, date, start);
    return [...on.todos.map((t) => t.due), ...on.schedule.map((r) => r.time)];
  };
  assert.deepEqual(shown("2027-05-15", "13:00"), ["2027-05-01", "2027-02-02", "14:30", "12:00"]);
  assert.deepEqual(shown("2027-05-22", "15:00"), ["2027-05-08", "2027-02-02", "16:30", "12:00"]);
  assert.deepEqual(shown(null, null), [null, "2027-02-02", "15:30", "12:00"]);
});

test("a date with no party yet says how long before it is", () => {
  assert.deepEqual([42, 24, 21, 20, 7, 1, 0, -1, -14].map(timingLabel), ["6 weeks before", "3 weeks before", "3 weeks before", "20 days before", "7 days before", "1 day before", "On the day", "1 day after", "14 days after"]);
});

test("to-dos sit under when they're due", () => {
  const todo = (id: string, due: string | null, status: "todo" | "done" = "todo") => ({ ...newTodo(id, id), due, status });
  const groups = todosByWhen(
    [todo("later", "2027-02-20"), todo("none", null), todo("late", "2027-01-31"), todo("today", "2027-02-01"), todo("next", "2027-02-08"), todo("after", "2027-03-02"), todo("done", "2027-01-01", "done")],
    "2027-02-01",
    "2027-03-01",
  );
  assert.deepEqual(groups.map((g) => [g.id, ...g.todos.map((t) => t.id)]), [["late", "late"], ["week", "today"], ["next", "next"], ["later", "later"], ["after", "after"], ["none", "none"], ["done", "done"]]);
});

test("a guess at a cost counts until there's a real one, and is never split", () => {
  const supplies = [
    { ...newSupply("Food", "Cake", A), source: "buy" as const, estimate: 50, cost: 85, paidBy: "Dorothy" },
    { ...newSupply("Food", "Fruit", B), source: "buy" as const, estimate: 20 },
    { ...newSupply("Seating", "Chairs", C), source: "borrow" as const, estimate: 60 },
  ];
  assert.equal(likelyTotal(plan({ supplies })), 105);
  assert.equal(costLines(plan({ supplies })).length, 1);
});

test("a supply nobody brings is down to whoever has an open to-do for it", () => {
  const chairs = newSupply("Seating", "Chairs", A);
  const book = { ...newTodo("Book the rentals", B), supplyIds: [A], who: ["Glinda"] };
  assert.deepEqual(suppliedBy(chairs, [book]), ["Glinda"]);
  assert.deepEqual(suppliedBy({ ...chairs, who: "Dorothy" }, [book]), ["Dorothy"]);
  assert.deepEqual(suppliedBy(chairs, [{ ...book, status: "done" }]), []);
  assert.equal(supplyNeedsSomeone(chairs, [], undefined), true);
  assert.equal(supplyNeedsSomeone(chairs, [book], undefined), false);
  assert.equal(supplyNeedsSomeone({ ...chairs, source: "place" }, [], undefined), false);
});

test("something guests are asked for needs someone until enough sign up", () => {
  const row = { id: C, label: "Set up", needed: 2, names: ["Gail"] };
  const asked = { ...newTodo("Set up", B), askGuests: true, signupItemId: C };
  assert.equal(todoNeedsSomeone(asked, row), true);
  assert.equal(todoNeedsSomeone(asked, { ...row, names: ["Gail", "Oz"] }), false);
  assert.equal(todoNeedsSomeone({ ...asked, status: "done" }, row), false);
  assert.equal(supplyNeedsSomeone({ ...newSupply("Shade", "Canopy", A), askGuests: true }, [], row), true);
});

test("hosts and guests go by their first name, and a typed name stays whole", () => {
  assert.equal(shortName(HOST, "Dorothy Gale"), "Dorothy");
  assert.equal(shortName(GUEST, "Oz Diggs"), "Oz");
  assert.equal(shortName("Dorothy, Taylor", "Dorothy, Taylor"), "Dorothy, Taylor");
  assert.equal(shortName("The Smiths", "The Smiths"), "The Smiths");
});

/** Trivia at 3:00 with paper and pens. The pens are for the cards too. */
function withTrivia(): EventPlan {
  return plan({
    supplies: [newSupply("Activities", "Paper", A), newSupply("Activities", "Pens", B)],
    activities: [{ ...newActivity("Trivia", C), who: HOST, supplyIds: [A, B] }, { ...newActivity("Cards", "cards"), supplyIds: [B] }],
    schedule: [{ ...newTime("15:00", "Trivia", "own"), activityIds: [C] }, { ...newTime("16:00", "Games", "shared"), activityIds: [C, "cards"] }],
  });
}

test("a time gets its supplies and its person from its activity", () => {
  const { schedule, ...rest } = withTrivia();
  const [own, shared] = schedule;
  const all = { ...rest, schedule };
  assert.deepEqual(suppliesAt(own, all).map((s) => s.label), ["Paper", "Pens"]);
  // Once each, with one named on the time as well.
  assert.deepEqual(suppliesAt({ ...shared, supplyIds: [B] }, all).map((s) => s.label), ["Paper", "Pens"]);
  assert.equal(runsTime(own, all), HOST);
  assert.equal(runsTime({ ...own, who: GUEST }, all), GUEST);
  // Two activities may each have someone else.
  assert.equal(runsTime(shared, all), null);
  assert.deepEqual(timesFor(C, schedule).map((row) => row.id), ["own", "shared"]);
});

test("a time named after its activity takes the new name, and any other keeps its own", () => {
  const next = withActivity(withTrivia(), C, { label: "Baby trivia" });
  assert.deepEqual(next.schedule.map((row) => row.label), ["Baby trivia", "Games"]);
});

test("removing an activity takes its own time and the supplies only it needs", () => {
  const before = withTrivia();
  assert.deepEqual(goesWithActivity(before, C), { times: ["own"], supplies: [A] });
  const after = withoutActivity(before, C);
  assert.deepEqual(after.supplies.map((s) => s.label), ["Pens"]);
  assert.deepEqual(after.schedule.map((row) => [row.id, row.activityIds]), [["shared", ["cards"]]]);
  // One that's got, or that someone brings, stays.
  const got = { ...before, supplies: before.supplies.map((s) => ({ ...s, got: true })) };
  assert.deepEqual(goesWithActivity(got, C).supplies, []);
});

test("an activity saves and reads back, without links to what's gone", () => {
  const data = cleanPlanRow("activity", { label: " Trivia ", minutes: 0, who: HOST, supplyIds: [A, "nope"], cost: 5 });
  assert.deepEqual(data, { label: "Trivia", about: null, minutes: 0, who: HOST, supplyIds: [A], key: null });
  assert.equal(cleanPlanRow("activity", { label: "" }), null);
  assert.equal(cleanPlanRow("activity", { label: "X", minutes: -5 })!.minutes, null);
  const read = planFromSaved({}, [
    { id: B, kind: "activity", data },
    { id: C, kind: "time", data: { label: "Games", time: "15:00", activityIds: [B, A] } },
  ]);
  assert.deepEqual(read.activities[0].supplyIds, []);
  assert.deepEqual(read.schedule[0].activityIds, [B]);
});

test("everyone with something on the plan is named once", () => {
  const all = { ...withTrivia(), todos: [{ ...newTodo("Book", "t"), who: [HOST, GUEST] }] };
  assert.deepEqual(planPeople(all), [HOST, GUEST]);
});

test("a length reads in words", () => {
  assert.deepEqual([null, 0, 15, 60, 90].map(lengthLabel), [null, "All party", "15 min", "1 hr", "1 hr 30 min"]);
});

// ── Things that stay out ─────────────────────────────────────

const out = (time: string, id: string, until: string | null = "end") => ({ ...newTime(time, id, id), until });

test("something that stays out is one row, and the rows after it count it until it's put away", () => {
  const rows = [newTime("17:00", "clean", "clean"), out("14:00", "photos"), newTime("14:00", "arrive", "arrive"), out("14:00", "wishes", "16:00"), newTime("15:00", "cake", "cake"), newTime("16:10", "gifts", "gifts"), newTime("12:00", "setup", "setup")];
  const day = dayRows(rows, "14:00", "17:00");
  assert.deepEqual(
    day.map((d) => [d.row.id, d.part, d.above, d.below, d.away.map((a) => a.id)]),
    [
      ["setup", "before", 0, 0, []],
      // Guests arriving comes first, then what's put out for them.
      ["arrive", "party", 0, 0, []],
      ["photos", "party", 0, 1, []],
      ["wishes", "party", 1, 2, []],
      ["cake", "party", 2, 2, []],
      // Nothing is on the schedule at 4, so it's put away at the next time.
      ["gifts", "party", 2, 1, ["wishes"]],
      ["clean", "after", 1, 0, ["photos"]],
    ],
  );
});

test("with no end time, or one past midnight, things stay out to the last row", () => {
  for (const [start, end] of [["20:00", null], ["20:00", "01:00"], [null, null]] as const) {
    const day = dayRows([out("20:00", "photos"), newTime("22:00", "cake", "cake"), newTime("23:00", "bye", "bye")], start, end);
    assert.deepEqual(day.map((d) => [d.part, d.above, d.below, d.away.length]), [["party", 0, 1, 0], ["party", 1, 1, 0], ["party", 1, 0, 0]]);
  }
  assert.equal(untilLabel({ until: "end" }, null), "All party");
  assert.equal(untilLabel({ until: "end" }, "17:00"), "Until 5:00 PM");
  assert.equal(untilLabel({ until: "16:30" }, null), "Until 4:30 PM");
  assert.equal(untilLabel({ until: null }, "17:00"), null);
});

test("an activity that runs all party stays out, and its own time follows when that changes", () => {
  const photos = { ...newActivity("Photo corner", "a1"), minutes: 0 };
  assert.deepEqual(timeForActivity(photos, "14:00", "t1"), { ...newTime("14:00", "Photo corner", "t1"), activityIds: ["a1"], until: "end" });
  assert.equal(timeForActivity({ ...photos, minutes: 15 }, "14:00", "t1").until, null);

  const shared = { ...newTime("15:00", "Games", "t2"), activityIds: ["a1"] };
  const plan: EventPlan = { ...emptyPlan(), activities: [photos], schedule: [timeForActivity(photos, "14:00", "t1"), shared] };
  const timed = withActivity(plan, "a1", { minutes: 20 });
  assert.deepEqual(timed.schedule.map((r) => r.until), [null, null]);
  assert.deepEqual(withActivity(timed, "a1", { minutes: 0 }).schedule.map((r) => r.until), ["end", null]);
  // A time a host picked to put it away stays.
  const early = { ...plan, schedule: plan.schedule.map((r) => ({ ...r, until: r.until && "16:00" })) };
  assert.equal(withActivity(early, "a1", { minutes: 0 }).schedule[0].until, "16:00");
});

test("when something is put away is saved, and anything else there is dropped", () => {
  for (const [until, kept] of [["end", "end"], ["16:30", "16:30"], ["25:00", null], ["later", null], [5, null], [undefined, null]] as const)
    assert.equal(cleanPlanRow("time", { time: "14:00", label: "Photo corner", until })?.until, kept, String(until));
});
