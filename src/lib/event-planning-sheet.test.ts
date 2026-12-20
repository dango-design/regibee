import assert from "node:assert/strict";
import { test } from "node:test";
import { daySheet, daySheetText, type DaySheetInput } from "./event-planning-sheet.ts";
import { cleanPlanRow, emptyPlan, guestKey, hostKey, newActivity, newSupply, newTime, newTodo, planOnDay, type EventPlan, type Supply, type Todo } from "./event-planning.ts";
import { withReadyPlan } from "./ready-plan.ts";
import { showerPlan, startingChoices, storeChoices } from "./shower-plan.ts";

const DAY = "2027-05-01";
const ANA = hostKey("ana");
const GAIL = guestKey("gail");
const NAMES: Record<string, string> = { [ANA]: "Ana Host", [GAIL]: "Gail Guest" };

const supply = (id: string, label: string, more: Partial<Supply> = {}): Supply => ({ ...newSupply("Food", label, id), ...more });
const todo = (id: string, label: string, more: Partial<Todo> = {}): Todo => ({ ...newTodo(label, id), ...more });

function sheetOf(change: Partial<EventPlan>, more: Partial<DaySheetInput> = {}) {
  return daySheet({
    plan: { ...emptyPlan(), ...change },
    title: "Baby shower",
    when: "Saturday, May 1, 2027 · 2 PM",
    eventDate: DAY,
    endTime: null,
    eventPlace: { name: "Glinda's house", address: "1 Yellow Brick Rd\nSan Jose, CA 95131" },
    signupRows: [],
    nameOf: (key) => NAMES[key] ?? key,
    ...more,
  });
}

test("the times are in order, each with who runs it by name", () => {
  const sheet = sheetOf({ schedule: [{ ...newTime("15:30", "Cake", "b"), who: GAIL }, newTime("09:00", "Set up", "a")] });
  assert.deepEqual(sheet.times, [
    { id: "a", time: "9:00 AM", label: "Set up", until: null, plays: [], who: null, where: null },
    { id: "b", time: "3:30 PM", label: "Cake", until: null, plays: [], who: "Gail Guest", where: null },
  ]);
});

test("a time names its games when its own words don't", () => {
  const activities = [newActivity("Bingo", "bingo"), newActivity("Trivia", "trivia")];
  const sheet = sheetOf({
    activities,
    schedule: [{ ...newTime("15:00", "Games", "a"), activityIds: ["bingo", "trivia"] }, { ...newTime("16:00", "More bingo", "b"), activityIds: ["bingo"] }],
  });
  assert.deepEqual(sheet.times.map((row) => row.plays), [["Bingo", "Trivia"], []]);
  assert.match(daySheetText(sheet), /3:00 PM: Games: Bingo, Trivia\n4:00 PM: More bingo$/m);
});

test("each person has what they bring, and what they do that day", () => {
  const sheet = sheetOf({
    supplies: [supply("cake", "Cake", { who: GAIL, got: true }), supply("cups", "Cups", { who: ANA, quantity: 20 }), supply("bowl", "Bowl", { who: ANA, quantity: 1 })],
    todos: [
      todo("photos", "Take photos", { who: [GAIL, "Jo"] }),
      todo("greet", "Greet everyone", { who: [ANA], due: DAY }),
      todo("invite", "Send the invitations", { who: [ANA], due: "2027-04-01" }),
      todo("thanks", "Send the thank-yous", { who: [ANA], due: "2027-05-08" }),
      todo("music", "Make a playlist", { who: [ANA], status: "done" }),
    ],
  });
  assert.deepEqual(sheet.people, [
    { name: "Ana Host", brings: ["Cups (20)", "Bowl"], does: ["Greet everyone"] },
    { name: "Gail Guest", brings: ["Cake"], does: ["Take photos"] },
    { name: "Jo", brings: [], does: ["Take photos"] },
  ]);
});

test("whoever gets a supply brings it, before and after they tick it, but whoever takes it back doesn't", () => {
  const chairs = supply("chairs", "Chairs");
  for (const status of ["todo", "done"] as const) {
    const sheet = sheetOf({
      supplies: [{ ...chairs, got: status === "done" }],
      todos: [
        todo("get", "Borrow the chairs", { who: [ANA], due: "2027-04-28", status, supplyIds: ["chairs"] }),
        todo("return", "Take the chairs back", { who: [GAIL], due: "2027-05-02", supplyIds: ["chairs"] }),
      ],
    });
    assert.deepEqual(sheet.people, [{ name: "Ana Host", brings: ["Chairs"], does: [] }]);
    assert.equal(sheet.leftOut, 0);
  }
});

test("guests who signed up are on it, with the sign-up sheet's words", () => {
  const sheet = sheetOf(
    {
      supplies: [supply("canopy", "Canopy", { quantity: 2, askGuests: true, signupItemId: "row-1" })],
      todos: [todo("setup", "Set up", { needed: 3, askGuests: true, signupItemId: "row-2" })],
    },
    {
      signupRows: [
        { id: "row-1", label: "Canopy", needed: 2, names: ["Oz"] },
        { id: "row-2", label: "Set up", needed: 3, names: ["Oz", "Taylor"] },
      ],
    },
  );
  assert.deepEqual(sheet.people, [
    { name: "Oz", brings: ["Canopy"], does: ["Set up"] },
    { name: "Taylor", brings: [], does: ["Set up"] },
  ]);
});

test("supplies nobody has are counted, not listed", () => {
  const sheet = sheetOf({
    supplies: [supply("a", "Ice"), supply("b", "Plates", { got: true }), supply("c", "Tables", { source: "place" }), supply("d", "Cake", { who: ANA })],
  });
  assert.equal(sheet.leftOut, 1);
  assert.deepEqual(sheet.people.map((p) => p.brings), [["Cake"]]);
});

test("nothing about money or a host's own notes gets on the sheet", () => {
  const sheet = sheetOf({
    supplies: [supply("cake", "Cake", { who: GAIL, cost: 4321, estimate: 5432, paidBy: ANA, note: "Cash, 6543" })],
    todos: [todo("tip", "Tip the driver", { who: [ANA], due: DAY, note: "About 7654" })],
    schedule: [newTime("14:00", "Guests arrive", "t")],
    venues: [{ id: "v", name: "Hall", address: "2 Main St", link: null, fits: 40, cost: 8765, paidBy: ANA, details: "Deposit 9876", comesWith: [] }],
    pickedVenue: "v",
    otherCosts: [{ id: "o", label: "Parking permit", amount: 1234, paidBy: ANA }],
    notes: [{ id: "n", title: "Budget", body: "2345", onSheet: false, key: null }],
  });
  const all = JSON.stringify(sheet) + daySheetText(sheet);
  assert.doesNotMatch(all, /4321|5432|6543|7654|8765|9876|1234|2345|Parking permit|Budget|\$/);
});

test("only the notes a host picked are on it, and the pick is saved", () => {
  const notes = [
    { id: "n1", title: "Parking", body: "Street only", onSheet: true, key: null },
    { id: "n2", title: "Surprise", body: "Don't say", onSheet: false, key: null },
  ];
  assert.deepEqual(sheetOf({ notes }).notes, [{ id: "n1", title: "Parking", body: "Street only" }]);
  assert.equal(cleanPlanRow("note", notes[0])?.onSheet, true);
  // A note from before there was a sheet isn't on it.
  assert.equal(cleanPlanRow("note", { title: "Old", body: "" })?.onSheet, false);
});

test("the place is the invitation's, and the picked one until it has one", () => {
  const venue = { id: "v", name: "Hall", address: "2 Main St", link: null, fits: null, cost: null, paidBy: null, details: "", comesWith: [] };
  const picked = { venues: [venue], pickedVenue: "v" };
  assert.deepEqual(sheetOf(picked).place, { name: "Glinda's house", address: ["1 Yellow Brick Rd", "San Jose, CA 95131"] });
  assert.deepEqual(sheetOf(picked, { eventPlace: { name: null, address: null } }).place, { name: "Hall", address: ["2 Main St"] });
  assert.deepEqual(sheetOf({}, { eventPlace: { name: null, address: "5 Oak St" } }).place, { name: "5 Oak St", address: [] });
  assert.equal(sheetOf({}, { eventPlace: { name: null, address: null } }).place, null);
});

test("before the party has a date, only a ready-made plan's to-dos for the day are on it", () => {
  const on = (daysBefore: number) => ({ who: [ANA], timing: { daysBefore, since: "2027-01-01" } });
  const sheet = sheetOf({ todos: [todo("a", "Send the invitations", on(35)), todo("b", "Open the gate", on(0))] }, { eventDate: null, when: null });
  assert.deepEqual(sheet.people, [{ name: "Ana Host", brings: [], does: ["Open the gate"] }]);
});

test("the text has every part, and no address to click", () => {
  const sheet = sheetOf({
    schedule: [newTime("13:00", "Set up", "a"), { ...newTime("15:30", "Cake", "b"), who: GAIL }],
    supplies: [supply("cake", "Cake", { who: GAIL })],
    todos: [todo("photos", "Take photos", { who: [GAIL] })],
    notes: [{ id: "n1", title: "Parking", body: "Street only", onSheet: true, key: null }],
  });
  assert.equal(
    daySheetText(sheet),
    [
      "Baby shower\nSaturday, May 1, 2027 · 2 PM\nGlinda's house\n1 Yellow Brick Rd, San Jose, CA 95131",
      "SCHEDULE\n1:00 PM: Set up\n3:30 PM: Cake (Gail Guest)",
      "WHO DOES WHAT",
      "Gail Guest\nBrings: Cake\nTo do: Take photos",
      "Parking\nStreet only",
    ].join("\n\n"),
  );
  assert.doesNotMatch(daySheetText(sheet), /https?:/);
});

test("a ready-made shower's sheet has its whole day, and a note a host picked stays when the plan changes", () => {
  let n = 0;
  const made = { newId: () => `id-${(n += 1)}`, today: "2027-01-01" };
  const choices = startingChoices({ expected: 20, minutes: 180, scene: null });
  const first = withReadyPlan(emptyPlan(), showerPlan(choices), null, { ...made, starter: storeChoices(choices) });
  const sheet = sheetOf(planOnDay(first, DAY, "14:00"));
  assert.equal(sheet.times.length, first.schedule.length);
  assert.ok(sheet.times.some((row) => row.time === "2:00 PM"));
  assert.deepEqual(sheet.notes, []);

  const gifts = first.notes.find((note) => note.key === "note.gifts");
  assert.ok(gifts);
  const picked = { ...first, notes: first.notes.map((note) => ({ ...note, onSheet: note === gifts })) };
  const next = { ...choices, gifts: "none" as const };
  const changed = withReadyPlan(picked, showerPlan(next), showerPlan(choices), { ...made, starter: storeChoices(next) });
  assert.deepEqual(changed.notes.filter((note) => note.onSheet).map((note) => note.key), ["note.gifts"]);
});

test("something that stays out says until when", () => {
  const schedule = [{ ...newTime("14:00", "Photo corner", "a"), until: "end" }, { ...newTime("14:00", "Cards", "b"), until: "16:00" }, newTime("15:00", "Cake", "c")];
  const sheet = sheetOf({ schedule }, { endTime: "17:00" });
  assert.deepEqual(sheet.times.map((row) => row.until), ["until 5:00 PM", "until 4:00 PM", null]);
  assert.match(daySheetText(sheet), /2:00 PM: Photo corner, until 5:00 PM\n/);
  assert.equal(sheetOf({ schedule }).times[0].until, "all party");
});
