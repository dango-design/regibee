import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAP_SPOTS,
  VENUE_SHAPES,
  areaAt,
  bringOutAt,
  changeShape,
  changeSpot,
  dropAt,
  isAllDay,
  keepAllDay,
  leftToPlace,
  lookOf,
  mapTimes,
  moveArea,
  movesBy,
  placeSupply,
  placeTyped,
  putAwayFrom,
  readThing,
  resizeArea,
  seatsAt,
  setChairs,
  shapeOf,
  spotAt,
  turnThing,
  undoMap,
} from "./event-planning-map.ts";
import { PLAN_ROW_LIMITS, cleanPlanRow, emptyPlan, newSupply, newTime, planChanges, planFromSaved, planRows, tidyMap, type EventPlan, type Supply } from "./event-planning.ts";

const ids = () => {
  let n = 0;
  return () => `new-${++n}`;
};

/** A house and yard, three times, and chairs, tables and a cake to place. */
function party(change: Partial<EventPlan> = {}): EventPlan {
  const supply = (id: string, label: string, quantity: number | null): Supply => ({ ...newSupply("Place", label, id), quantity });
  const plan: EventPlan = {
    ...emptyPlan(),
    supplies: [supply("chairs", "Folding chairs", 18), supply("tables", "Folding tables", 3), supply("cake", "Cake", null), supply("plates", "Plates", 40)],
    schedule: [newTime("15:00", "Games", "games"), newTime("12:00", "Set up", "setup"), newTime("16:00", "Cake", "cake-time")],
  };
  return { ...changeShape(plan, "house", ids()), ...change };
}

const TIMES = ["setup", "games", "cake-time"];
const at = (plan: EventPlan, id: string, index: number) => spotAt(plan.things.find((t) => t.id === id)!, TIMES, index);
const where = (plan: EventPlan, id: string, index: number) => {
  const spot = at(plan, id, index);
  return spot && areaAt(plan.areas, spot.x, spot.y)?.name;
};
const place = (plan: EventPlan, supply: string, id: string, to: { x: number; y: number } | null = null) => placeSupply(plan, supply, id, TIMES, 0, { to, areaId: null })!;
const KITCHEN = { x: 7, y: 6 };
const YARD = { x: 30, y: 10 };
const LIVING_ROOM = { x: 10, y: 20 };

test("the times are in order", () => {
  assert.deepEqual(mapTimes(party()), TIMES);
});

test("a new thing is out all day, until it's moved at a time", () => {
  let plan = place(party(), "cake", "c", KITCHEN);
  assert.deepEqual([0, 1, 2].map((i) => where(plan, "c", i)), ["Kitchen", "Kitchen", "Kitchen"]);
  plan = dropAt(plan, "c", TIMES, 1, YARD);
  assert.deepEqual([0, 1, 2].map((i) => where(plan, "c", i)), ["Kitchen", "Yard", "Yard"]);
  // Moving it earlier leaves what comes later.
  plan = dropAt(plan, "c", TIMES, 0, LIVING_ROOM);
  assert.deepEqual([0, 1, 2].map((i) => where(plan, "c", i)), ["Living room", "Yard", "Yard"]);
  assert.equal(isAllDay(plan.things[0]), false);
  assert.equal(isAllDay(keepAllDay(plan, "c", TIMES, 2).things[0]), true);
});

test("a thing moved back to where it was has nothing to move", () => {
  const start = place(party(), "cake", "c", KITCHEN);
  const back = dropAt(dropAt(start, "c", TIMES, 1, YARD), "c", TIMES, 1, KITCHEN);
  assert.deepEqual(back.things, start.things);
});

test("a map with no schedule is one map", () => {
  const plan = placeSupply(party({ schedule: [] }), "cake", "c", [], -1, { to: KITCHEN, areaId: null })!;
  const moved = dropAt(plan, "c", [], -1, YARD);
  assert.equal(moved.things[0].stops.length, 1);
  assert.deepEqual(movesBy(moved, [], -1).map((m) => `${m.what}: ${m.how}`), ["Cake: Yard"]);
});

test("a thing is brought out at one time and put away at another", () => {
  let plan = bringOutAt(place(party(), "cake", "c", KITCHEN), "c", TIMES, 1);
  assert.deepEqual([0, 1, 2].map((i) => where(plan, "c", i)), [null, "Kitchen", "Kitchen"]);
  plan = putAwayFrom(plan, "c", TIMES, 2);
  assert.deepEqual([0, 1, 2].map((i) => where(plan, "c", i)), [null, "Kitchen", null]);
  assert.deepEqual([0, 1, 2].map((i) => movesBy(plan, TIMES, i).map((m) => m.how)), [[], ["Bring out to Kitchen"], ["Put away"]]);
  // Put away from when it first comes out, it's off the map.
  assert.deepEqual(putAwayFrom(plan, "c", TIMES, 1).things, []);
  assert.deepEqual(putAwayFrom(place(party(), "cake", "c", KITCHEN), "c", TIMES, 0).things, []);
});

test("six chairs go around each table, and go along when it moves", () => {
  let plan = place(place(party(), "tables", "t1", YARD), "tables", "t2", { x: 30, y: 20 });
  plan = place(place(place(plan, "chairs", "c1"), "chairs", "c2"), "chairs", "c3");
  assert.equal(placeSupply(plan, "chairs", "c4", TIMES, 0, { to: null, areaId: null }), null);
  assert.equal(leftToPlace(plan.supplies[0], plan.things), 0);
  assert.deepEqual(["c1", "c2", "c3"].map((id) => at(plan, id, 0)!.set), ["table", "table", "row"]);
  assert.equal(seatsAt(plan, TIMES, 0), 18);

  plan = dropAt(plan, "t1", TIMES, 1, LIVING_ROOM);
  assert.deepEqual([where(plan, "c1", 0), where(plan, "c1", 1), where(plan, "c2", 1)], ["Yard", "Living room", "Yard"]);
  plan = turnThing(plan, "t1", TIMES, 2);
  assert.deepEqual([at(plan, "c1", 1)!.turn, at(plan, "c1", 2)!.turn], [0, 90]);

  // Dropped away from a table they make a row, and back on one they go around it.
  plan = dropAt(plan, "c2", TIMES, 1, KITCHEN);
  assert.equal(at(plan, "c2", 1)!.set, "row");
  plan = dropAt(plan, "c3", TIMES, 1, { x: 31, y: 21 });
  assert.deepEqual([at(plan, "c3", 1)!.set, at(plan, "c3", 1)!.x, at(plan, "c3", 1)!.y], ["table", 30, 20]);
});

test("chairs put at a table that moves go where it goes", () => {
  let plan = dropAt(place(party(), "tables", "t1", YARD), "t1", TIMES, 1, LIVING_ROOM);
  plan = place(plan, "chairs", "c1");
  assert.deepEqual([where(plan, "c1", 0), where(plan, "c1", 1)], ["Yard", "Living room"]);
});

test("stacked chairs aren't seats", () => {
  const plan = place(place(party(), "chairs", "c1", YARD), "chairs", "c2", KITCHEN);
  const stacked = setChairs(plan, "c2", TIMES, 1, "stack");
  assert.deepEqual([seatsAt(stacked, TIMES, 0), seatsAt(stacked, TIMES, 1)], [12, 6]);
  assert.deepEqual(movesBy(stacked, TIMES, 1).map((m) => `${m.what}: ${m.how}`), ["Folding chairs (6): In Kitchen, stacked"]);
});

test("the moves by a time are grouped, and a nudge isn't one", () => {
  let plan = place(place(place(party(), "chairs", "c1", { x: 30, y: 5 }), "chairs", "c2", { x: 30, y: 10 }), "plates", "p", KITCHEN);
  assert.deepEqual(movesBy(plan, TIMES, 0).map((m) => `${m.what}: ${m.how}`), ["Folding chairs (12): Yard", "Plates: Kitchen"]);
  plan = dropAt(dropAt(plan, "c1", TIMES, 1, { x: 10, y: 16 }), "c2", TIMES, 1, { x: 10, y: 20 });
  plan = changeSpot(plan, "p", TIMES, 1, { x: 8 });
  assert.deepEqual(movesBy(plan, TIMES, 1).map((m) => `${m.what}: ${m.how}`), ["Folding chairs (12): Yard to Living room"]);
  assert.deepEqual(movesBy(plan, TIMES, 2), []);
});

test("many of something go on the map at once, and one that isn't counted goes once", () => {
  const plan = place(place(party(), "plates", "p"), "cake", "c");
  assert.equal(plan.things[0].count, null);
  assert.deepEqual(plan.supplies.map((s) => leftToPlace(s, plan.things)), [18, 3, 0, 0]);
});

test("what's typed goes on the map, with a count at the start", () => {
  assert.deepEqual(readThing("2 coolers"), { label: "Coolers", count: 2 });
  assert.deepEqual(readThing("bar"), { label: "Bar", count: 1 });
  const typed = placeTyped(party(), "2 coolers", ids(), TIMES, 0, null);
  assert.deepEqual(typed.plan.things.map((t) => [t.label, t.count]), [["Coolers", 1], ["Coolers", 1]]);
  assert.equal(typed.last, "new-2");
  assert.deepEqual(placeTyped(party(), "14 stools", ids(), TIMES, 0, null).plan.things.map((t) => t.count), [6, 6, 2]);
  assert.deepEqual(placeTyped(party(), "20 lanterns", ids(), TIMES, 0, null).plan.things.map((t) => t.count), [20]);
});

test("things put on one after another don't land on each other", () => {
  const { plan } = placeTyped(party(), "4 coolers", ids(), TIMES, 0, null);
  const spots = plan.things.map((t) => spotAt(t, TIMES, 0)!);
  spots.forEach((a, i) => spots.slice(i + 1).forEach((b) => assert.ok(Math.abs(a.x - b.x) >= 2.8 || Math.abs(a.y - b.y) >= 1.8, `${a.x},${a.y} and ${b.x},${b.y}`)));
});

test("a moved area takes what's in it along, at every time", () => {
  let plan = dropAt(place(party(), "cake", "c", KITCHEN), "c", TIMES, 1, YARD);
  const kitchen = plan.areas.find((a) => a.name === "Kitchen")!;
  plan = moveArea(plan, kitchen.id, 3, 2);
  assert.deepEqual([at(plan, "c", 0)!.x, at(plan, "c", 0)!.y, at(plan, "c", 1)!.x], [10, 8, 30]);
  // It stays on the map.
  const far = moveArea(plan, kitchen.id, 500, 500).areas.find((a) => a.id === kitchen.id)!;
  assert.deepEqual([far.x + far.w, far.y + far.h], [48, 32]);
  const small = resizeArea(plan, kitchen.id, -500, 500).areas.find((a) => a.id === kitchen.id)!;
  assert.deepEqual([small.w, small.y + small.h], [3, 32]);
});

test("another shape keeps what's on the map, and each time's area", () => {
  let plan = place(place(party(), "cake", "c", KITCHEN), "tables", "t", YARD);
  plan = { ...plan, schedule: plan.schedule.map((r) => (r.id === "games" ? { ...r, areaId: plan.areas.find((a) => a.name === "Yard")!.id } : r)) };
  assert.equal(shapeOf(plan.areas), "house");
  const park = changeShape(plan, "park", ids());
  assert.equal(shapeOf(park.areas), "park");
  assert.deepEqual([where(park, "c", 0), where(park, "t", 0)], ["Lawn", "Lawn"]);
  assert.equal(park.areas.find((a) => a.id === park.schedule.find((r) => r.id === "games")!.areaId)?.name, "Lawn");
  assert.equal(shapeOf(resizeArea(park, park.areas[0].id, -2, 0).areas), null);
});

test("a thing goes with its supply, and a stop with its time", () => {
  let plan = dropAt(place(place(party(), "cake", "c", KITCHEN), "tables", "t", YARD), "c", TIMES, 1, YARD);
  plan = bringOutAt(plan, "t", TIMES, 1);
  const without = tidyMap({ ...plan, supplies: plan.supplies.filter((s) => s.id !== "cake"), schedule: plan.schedule.filter((r) => r.id !== "games") });
  assert.deepEqual(without.things.map((t) => t.id), ["t"]);
  // It was only brought out at the time that went, so it's out all day.
  assert.equal(isAllDay(without.things[0]), true);
  const later = tidyMap({ ...plan, schedule: plan.schedule.filter((r) => r.id !== "games") });
  assert.deepEqual(later.things.find((t) => t.id === "c")!.stops.map((s) => s.at), [null]);
});

test("undoing a change leaves what someone else changed since", () => {
  const before = place(place(party(), "cake", "c", KITCHEN), "tables", "t", YARD);
  const after = dropAt(before, "c", TIMES, 1, YARD);
  const since = dropAt(after, "t", TIMES, 0, LIVING_ROOM);
  const undone = undoMap(before, after)({ ...since, notes: [{ id: "n", title: "Parking", body: "", onSheet: false, key: null }] });
  assert.deepEqual([where(undone, "c", 1), where(undone, "t", 0), undone.notes.length], ["Kitchen", "Living room", 1]);

  const off = putAwayFrom(before, "c", TIMES, 0);
  assert.deepEqual(undoMap(before, off)(off).things.map((t) => t.id).sort(), ["c", "t"]);
  assert.deepEqual(undoMap(off, before)(before).things.map((t) => t.id), ["t"]);
  // A whole new shape goes back too.
  const park = changeShape(before, "park", ids());
  assert.equal(shapeOf(undoMap(before, park)(park).areas), "house");
});

test("names say what a thing looks like", () => {
  assert.deepEqual(MAP_SPOTS.map(lookOf), ["food", "gifts", "games", "photo", "coats", "trash"]);
  const looks: Record<string, string> = {
    "Folding tables": "table",
    "Table covers": "box",
    "Cake table": "cake",
    "Tea, lemonade and ice": "drinks",
    "Plates, cups and napkins": "plates",
    "Pop-up canopy": "canopy",
    "Sage and cream balloons": "balloons",
    "Bar stools": "chairs",
    "Thank-you cards": "box",
  };
  for (const [name, look] of Object.entries(looks)) assert.equal(lookOf(name), look, name);
});

test("every shape fits the map and reads back as it was saved", () => {
  for (const shape of VENUE_SHAPES) for (const area of shape.areas) assert.deepEqual(cleanPlanRow("area", area), area, `${shape.label}: ${area.name}`);
});

test("what's saved is cleaned", () => {
  const A = "11111111-1111-4111-8111-111111111111";
  assert.equal(cleanPlanRow("area", { name: "Yard", kind: "out", x: 1, y: 1 }), null);
  assert.deepEqual(cleanPlanRow("area", { name: "Yard", kind: "lake", x: 40, y: 0, w: 40, h: 10 }), { name: "Yard", kind: "in", x: 40, y: 0, w: 8, h: 10 });
  assert.equal(cleanPlanRow("thing", { label: "Cooler", stops: [] }), null);
  assert.equal(cleanPlanRow("thing", { label: "Cooler", stops: [{ at: "games", x: 1, y: 1 }] }), null);
  assert.deepEqual(cleanPlanRow("thing", { supplyId: A, label: "x", count: 2, stops: [{ at: null, x: 900, y: 3.3, turn: 45, set: "pile", more: 1 }] }), {
    supplyId: A,
    label: "",
    count: 2,
    stops: [{ at: null, x: 48, y: 3.5, turn: 0, set: null, away: false }],
  });
});

test("the map is saved row by row and read back the same", () => {
  let n = 0;
  const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
  const games = { ...newTime("15:00", "Games", uuid()), fromStart: null };
  const tables = { ...newSupply("Place", "Folding tables", uuid()), quantity: 2 };
  const empty = { ...emptyPlan(), supplies: [tables], schedule: [games] };
  const areas = changeShape(empty, "house", uuid);
  const plan = dropAt(placeSupply(areas, tables.id, uuid(), [games.id], 0, { to: YARD, areaId: null })!, "none", [games.id], 0, YARD);
  assert.deepEqual(new Set(planChanges(empty, plan).map((c) => (c.type === "put" ? c.kind : c.type))), new Set(["area", "thing"]));
  const read = planFromSaved({}, planRows(plan));
  assert.deepEqual([read.areas, read.things], [plan.areas, plan.things]);
});

test("every list together stays under what the database's API returns at once", () => {
  assert.ok(Object.values(PLAN_ROW_LIMITS).reduce((a, b) => a + b, 0) < 1000);
});
