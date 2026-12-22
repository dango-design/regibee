import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyPlan,
  newActivity,
  newSupply,
  newTime,
  newTodo,
  planFields,
  planFromSaved,
  planOnDay,
  planRows,
  type EventPlan,
} from "./event-planning.ts";
import { copyPlan, type PlanCopying } from "./event-planning-copy.ts";
import { dateMover } from "./plan-again.ts";

let made = 0;
/** Ids that read well when a test fails, in the shape the plan's cleaner takes. */
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const [CAKE, CHAIRS, HEATER, ORDER, HELP, GAME, START, LATER, BARN, HALL, RENTALS, DEPOSIT, NOTE, YARD, THING, SPOT, LINKED, UPLOADED, ROW_A, ROW_B] =
  Array.from({ length: 20 }, (_, i) => uuid(i + 1));

const copying: PlanCopying = {
  newId: () => uuid(1000 + ++made),
  move: dateMover("2026-05-02", "2027-05-08"),
  today: "2026-12-22",
  person: (key) => (key === "guest:left" || key === "host:left" ? null : key === "guest:old" ? "guest:new" : key),
  signupItems: new Map([[ROW_A, ROW_B]]),
  keepPlace: true,
};

/** A plan with one of everything, all linked together, after its party. */
function finished(): EventPlan {
  return {
    ...emptyPlan(),
    theme: {
      name: "Garden party",
      colors: ["#88aa66"],
      note: "Lots of green",
      pictures: [
        { id: LINKED, src: "https://files.example.com/old-event/a.jpg", caption: "Arch", link: "https://example.com/arch" },
        { id: UPLOADED, src: "https://files.example.com/old-event/b.jpg", caption: "Ours", link: null },
      ],
    },
    supplies: [
      { ...newSupply("Food", "Cake", CAKE), key: "food.cake", who: "guest:old", got: true, cost: 45, estimate: 40, paidBy: "host:me", note: "Lemon" },
      { ...newSupply("Tables", "Chairs", CHAIRS), quantity: 20, source: "place", got: true },
      { ...newSupply("Tables", "Heater", HEATER), source: "rent", got: true, askGuests: true, signupItemId: ROW_A },
    ],
    todos: [
      { ...newTodo("Order the cake", ORDER), who: ["host:me", "guest:left", "Aunt Em"], due: "2026-04-18", status: "done", supplyIds: [CAKE] },
      { ...newTodo("Set up", HELP), timing: { daysBefore: 42, since: "2026-01-05" }, status: "doing", askGuests: true, needed: 3, signupItemId: uuid(900), key: "todo.setup" },
    ],
    activities: [{ ...newActivity("Ring toss", GAME), minutes: 20, who: "host:left", supplyIds: [CHAIRS] }],
    schedule: [
      { ...newTime("14:00", "Doors open", START), fromStart: 0, who: "host:me", areaId: YARD },
      { ...newTime("15:00", "Ring toss", LATER), activityIds: [GAME], supplyIds: [CAKE] },
    ],
    venues: [
      { id: BARN, name: "The barn", address: "1 Farm Road", link: null, fits: 60, cost: 300, paidBy: "host:me", details: "", comesWith: [CHAIRS] },
      { id: HALL, name: "The hall", address: "", link: null, fits: 80, cost: 500, paidBy: null, details: "", comesWith: [] },
    ],
    pickedVenue: BARN,
    quotes: [{ id: RENTALS, name: "Party rentals", link: null, prices: { [HEATER]: 35 }, delivery: 20 }],
    pickedQuote: RENTALS,
    quotePaidBy: "host:me",
    otherCosts: [{ id: DEPOSIT, label: "Photographer", amount: 200, paidBy: "host:me" }],
    notes: [{ id: NOTE, title: "Parking", body: "On the grass", onSheet: true, key: null }],
    areas: [{ id: YARD, name: "Yard", kind: "out", x: 0, y: 0, w: 20, h: 20 }],
    things: [
      {
        id: THING,
        supplyId: CHAIRS,
        label: "",
        count: null,
        stops: [
          { at: null, x: 4, y: 4, turn: 0, set: "row", away: false },
          { at: LATER, x: 9, y: 9, turn: 90, set: "table", away: false },
        ],
      },
      { id: SPOT, supplyId: null, label: "Gift table", count: null, stops: [{ at: null, x: 2, y: 2, turn: 0, set: null, away: false }] },
    ],
    groups: ["Food", "Tables"],
    splitBetween: ["host:me", "host:left"],
    starter: { kind: "shower", theme: "garden" },
  };
}

test("every row gets a new id, and nothing points at the old plan", () => {
  const old = finished();
  const copy = copyPlan(old, copying);
  const ids = planRows(copy).map((row) => row.id);
  assert.equal(new Set(ids).size, ids.length);
  const text = JSON.stringify(copy);
  for (const row of planRows(old)) assert.ok(!text.includes(row.id), `${row.kind} ${row.id} is still named`);
  // What's saved reads back the same, so no link was left pointing at nothing.
  const read = planFromSaved(planFields(copy), planRows(copy), { signupItems: new Set([ROW_B]) });
  assert.deepEqual(read, copy);
});

test("the links between rows are kept", () => {
  const copy = copyPlan(finished(), copying);
  const [cake, chairs, heater] = copy.supplies;
  const [doors, toss] = copy.schedule;
  assert.deepEqual(copy.todos[0].supplyIds, [cake.id]);
  assert.deepEqual(copy.activities[0].supplyIds, [chairs.id]);
  assert.deepEqual([toss.activityIds, toss.supplyIds], [[copy.activities[0].id], [cake.id]]);
  assert.equal(doors.areaId, copy.areas[0].id);
  assert.deepEqual(copy.venues[0].comesWith, [chairs.id]);
  assert.equal(copy.pickedVenue, copy.venues[0].id);
  assert.deepEqual(copy.quotes[0].prices, { [heater.id]: 35 });
  assert.equal(copy.pickedQuote, copy.quotes[0].id);
  assert.equal(copy.things[0].supplyId, chairs.id);
  assert.deepEqual(copy.things[0].stops.map((stop) => stop.at), [null, toss.id]);
});

test("to-dos start over and move with the party", () => {
  const [order, setUp] = copyPlan(finished(), copying).todos;
  assert.deepEqual([order.status, setUp.status], ["todo", "todo"]);
  // Two weeks before, both times.
  assert.equal(order.due, "2027-04-24");
  assert.deepEqual(setUp.timing, { daysBefore: 42, since: "2026-12-22" });
});

test("with no date yet, a to-do's own date is left empty", () => {
  const copy = copyPlan(finished(), { ...copying, move: dateMover("2026-05-02", null) });
  assert.equal(copy.todos[0].due, null);
  assert.equal(copy.todos[1].timing?.daysBefore, 42);
});

test("a party that's soon starts with no ready-made to-do past due", () => {
  const copy = copyPlan(finished(), copying);
  const [, setUp] = planOnDay(copy, "2027-01-05", null).todos;
  assert.ok(setUp.due! >= "2026-12-22", setUp.due!);
});

test("supplies go back to not got, except what comes with the place", () => {
  const [cake, chairs, heater] = copyPlan(finished(), copying).supplies;
  assert.deepEqual([cake.got, chairs.got, heater.got], [false, true, false]);
  assert.equal(chairs.source, "place");
  assert.equal(cake.note, "Lemon");
});

test("nothing that was paid comes along, and prices do", () => {
  const copy = copyPlan(finished(), copying);
  assert.deepEqual([copy.supplies[0].cost, copy.supplies[0].paidBy, copy.supplies[0].estimate], [null, null, 40]);
  assert.deepEqual(copy.otherCosts, []);
  assert.deepEqual([copy.venues[0].cost, copy.venues[0].paidBy], [300, null]);
  assert.equal(copy.quotePaidBy, null);
});

test("only people on the new event stay on it, by their new key", () => {
  const copy = copyPlan(finished(), copying);
  assert.equal(copy.supplies[0].who, "guest:new");
  assert.deepEqual(copy.todos[0].who, ["host:me", "Aunt Em"]);
  assert.equal(copy.activities[0].who, null);
  assert.deepEqual(copy.splitBetween, ["host:me"]);
  // Nobody left to split it is every host again, not nobody.
  assert.equal(copyPlan({ ...finished(), splitBetween: ["host:left"] }, copying).splitBetween, null);
});

test("a row asks guests only when its row on the sign-up sheet came along", () => {
  const copy = copyPlan(finished(), copying);
  assert.deepEqual([copy.supplies[2].askGuests, copy.supplies[2].signupItemId], [true, ROW_B]);
  assert.deepEqual([copy.todos[1].askGuests, copy.todos[1].signupItemId], [false, null]);
  assert.equal(copy.todos[1].needed, 3);
  const without = copyPlan(finished(), { ...copying, signupItems: new Map() });
  assert.deepEqual([without.supplies[2].askGuests, without.supplies[2].signupItemId], [false, null]);
});

test("an uploaded picture stays behind, and a link stays without it", () => {
  const { pictures } = copyPlan(finished(), copying).theme;
  assert.deepEqual(pictures.map(({ src, caption, link }) => ({ src, caption, link })), [{ src: null, caption: "Arch", link: "https://example.com/arch" }]);
});

test("without the place, none is picked and what came with it is needed again", () => {
  const copy = copyPlan(finished(), { ...copying, keepPlace: false });
  assert.equal(copy.pickedVenue, null);
  assert.equal(copy.venues.length, 2);
  assert.deepEqual([copy.supplies[1].source, copy.supplies[1].got], ["rent", false]);
});

test("the ready-made plan still knows its rows and choices", () => {
  const copy = copyPlan(finished(), copying);
  assert.equal(copy.supplies[0].key, "food.cake");
  assert.equal(copy.todos[1].key, "todo.setup");
  assert.deepEqual(copy.starter, { kind: "shower", theme: "garden" });
  assert.deepEqual(copy.groups, ["Food", "Tables"]);
});
