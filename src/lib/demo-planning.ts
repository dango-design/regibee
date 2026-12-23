// Made-up data for the Planning tab on the demo's baby shower
// (src/components/event-planning-panel.tsx), for its story. Glinda and
// Dorothy plan the shower, Remi & Max co-host, and two guests help. The demo
// names people by their names alone, with no accounts behind them.

import { addDays } from "@/lib/demo-data";
import {
  newActivity,
  newSupply,
  newTime,
  newTodo,
  signupAsk,
  type Activity,
  type ChairSet,
  type EventPlan,
  type MapStop,
  type MapThing,
  type MapTurn,
  type ScheduleRow,
  type Supply,
  type Todo,
} from "@/lib/event-planning";
import { VENUE_SHAPES } from "@/lib/event-planning-map";
import { scenePicture } from "@/lib/event-scenes";
import type { SignupSheetWithRows } from "@/lib/signups";

const GLINDA = "Glinda Upland";
const DOROTHY = "Dorothy Gale";
const ME = "Remi & Max";

/** The place the demo's shower starts at. Picking another one changes the event's. */
export const DEMO_PLAN_PLACE = "Glinda's house";

/** Who took the rows the plan starts out asking guests for, by the plan row's id: Oz (s2) and Taylor (s4). */
const TAKEN: Record<string, { guest: string; note: string | null }[]> = {
  canopy: [{ guest: "s2", note: "The big blue one" }],
  setup: [{ guest: "s4", note: null }],
};

/** The sign-up row a demo supply or to-do gets, as the panel names it with no server (withLocalSignups). */
const signupId = (rowId: string) => `signup-${rowId}`;

/**
 * The demo's sign-up sheet with a row for each supply and to-do that asks
 * guests, as the server keeps a real one (applyPlanChanges). Rows the plan
 * didn't make stay as they are.
 */
export function demoPlanSignup(eventId: string, today: string, plan: EventPlan, sheet: SignupSheetWithRows | null): SignupSheetWithRows {
  const at = `${today}T12:00:00Z`;
  const base = sheet ?? { sheet: { event_id: eventId, title: "Help out", note: null, created_at: at, updated_at: at }, items: [], claims: [] };
  const asked = [
    ...plan.supplies.filter((s) => s.askGuests).map((s) => ({ id: signupId(s.id), ...signupAsk("supply", { ...s }) })),
    ...plan.todos.filter((t) => t.askGuests).map((t) => ({ id: signupId(t.id), ...signupAsk("todo", { ...t }) })),
  ];
  const wanted = new Set(asked.map((row) => row.id));
  const own = (id: string) => id.startsWith("signup-");
  const had = new Map(base.items.map((item) => [item.id, item]));
  const order = base.items.reduce((max, item) => Math.max(max, item.sort_order), -1) + 1;
  return {
    sheet: base.sheet,
    items: [
      ...base.items.filter((item) => !own(item.id) || wanted.has(item.id)).map((item) => {
        const row = asked.find((a) => a.id === item.id);
        return row ? { ...item, label: row.label, needed: row.needed } : item;
      }),
      ...asked
        .filter((row) => !had.has(row.id))
        .map((row, i) => ({ id: row.id, event_id: eventId, label: row.label, needed: row.needed, slot_date: null, sort_order: order + i, created_at: at })),
    ],
    claims: [
      ...base.claims.filter((claim) => !own(claim.item_id) || wanted.has(claim.item_id)),
      // The rows the demo starts with come with the guests who took them.
      ...asked
        .filter((row) => !had.has(row.id) && !sheet)
        .flatMap((row) => (TAKEN[row.id.slice("signup-".length)] ?? []).map((claim) => ({ item_id: row.id, guest_id: claim.guest, note: claim.note, created_at: at }))),
    ],
  };
}

export function demoPlan(today: string, eventDate: string | null): EventPlan {
  const day = eventDate ?? addDays(today, 28);
  const supply = (id: string, group: string, label: string, more: Partial<Supply> = {}): Supply => ({
    ...newSupply(group, label, id),
    ...more,
    signupItemId: more.askGuests ? signupId(id) : null,
  });
  const todo = (id: string, label: string, more: Partial<Todo> = {}): Todo => ({
    ...newTodo(label, id),
    ...more,
    signupItemId: more.askGuests ? signupId(id) : null,
  });
  const time = (id: string, at: string, label: string, who: string | null, supplyIds: string[] = [], activityIds: string[] = [], until: string | null = null): ScheduleRow => ({
    ...newTime(at, label, id),
    who,
    supplyIds,
    activityIds,
    until,
  });
  const activity = (id: string, label: string, more: Partial<Activity> = {}): Activity => ({ ...newActivity(label, id), ...more });
  return {
    theme: {
      name: "Forest woodland",
      colors: ["#8fa98f", "#f3ead8", "#c8743c", "#6b4a32"],
      note: "Foxes, deer and greenery. Sage and cream balloons, wood and wicker.",
      pictures: [
        { id: "p1", src: scenePicture("paper-woodland", "wide"), caption: "Paper animals for the cake table", link: null },
        { id: "p2", src: scenePicture("paper-woodland", "tall"), caption: "Greens and browns", link: null },
        { id: "p3", src: null, caption: "Balloon arch in sage and cream", link: "https://example.com/balloon-arch" },
        { id: "p4", src: null, caption: "Fox cookies", link: "https://example.com/fox-cookies" },
      ],
    },
    venues: [
      {
        id: "v1",
        name: DEMO_PLAN_PLACE,
        address: "",
        link: null,
        fits: 30,
        cost: null,
        paidBy: null,
        details: "Backyard and living room. 1 bathroom. Street parking. Needs a canopy if it rains.",
        comesWith: [],
      },
      {
        id: "v2",
        name: "The community hall",
        address: "200 Poppy Lane, Emerald City",
        link: "https://example.com/community-hall",
        fits: 60,
        cost: 150,
        paidBy: null,
        details: "2 bathrooms and a kitchen. Food and drinks allowed. 6 hours.",
        comesWith: ["chairs", "tables"],
      },
      {
        id: "v3",
        name: "Dorothy's farmhouse",
        address: "",
        link: null,
        fits: 10,
        cost: null,
        paidBy: null,
        details: "Big porch. Parking on the lawn. An hour's drive for most guests.",
        comesWith: ["tables"],
      },
    ],
    pickedVenue: "v1",
    todos: [
      todo("decide", "Decide where to have it", { who: [GLINDA, DOROTHY], due: addDays(today, -2), status: "doing", priority: "high" }),
      todo("book", "Book the rentals", { who: [GLINDA], due: addDays(day, -14), priority: "high", supplyIds: ["chairs", "tables", "heaters"] }),
      todo("cake", "Order the cake", { who: [DOROTHY], due: addDays(day, -7), supplyIds: ["cake"], note: "Woodland theme, for 15" }),
      todo("decor", "Buy the decorations", { who: [DOROTHY], status: "doing", supplyIds: ["balloons", "garland"] }),
      todo("playlist", "Make a playlist", { who: [ME], due: addDays(day, -3), priority: "low" }),
      todo("setup", "Set up", { askGuests: true, needed: 3 }),
      todo("cleanup", "Clean up", { askGuests: true, needed: 3 }),
      todo("parking", "Send the parking note", { who: [GLINDA], status: "done" }),
    ],
    supplies: [
      supply("chairs", "Place and rentals", "Folding chairs", { quantity: 6, perGuest: true, source: "rent" }),
      supply("tables", "Place and rentals", "Folding tables", { quantity: 3, source: "rent" }),
      supply("heaters", "Place and rentals", "Patio heaters", { quantity: 2, source: "rent" }),
      supply("canopy", "Place and rentals", "Pop-up canopy", { quantity: 2, source: "borrow", askGuests: true }),
      supply("balloons", "Decorations", "Sage and cream balloons", { quantity: 40, source: "buy", who: DOROTHY }),
      supply("garland", "Decorations", "Fox garland", { source: "buy", who: DOROTHY, got: true, cost: 14, paidBy: DOROTHY }),
      supply("cake", "Food and drinks", "Cake", { source: "buy", who: DOROTHY, cost: 85, paidBy: DOROTHY }),
      supply("drinks", "Food and drinks", "Tea, lemonade and ice", { source: "buy", who: GLINDA }),
      supply("plates", "Food and drinks", "Plates, cups and napkins", { quantity: 12, perGuest: true, source: "buy" }),
      supply("prizes", "Games", "Prizes", { quantity: 3, source: "buy", who: DOROTHY, got: true, cost: 36, paidBy: DOROTHY }),
      supply("pegs", "Games", "Clothespins", { quantity: 15, source: "buy" }),
      supply("wishcards", "Games", "Wish cards and a box", { quantity: 15, source: "buy", who: GLINDA }),
      supply("speaker", "Music", "Speaker", { source: "have", who: ME }),
    ],
    activities: [
      activity("pegsgame", "Don't say \"baby\"", { about: "Everyone gets a clothespin. Say \"baby\" and whoever hears it takes yours.", minutes: 0, who: DOROTHY, supplyIds: ["pegs", "prizes"] }),
      activity("price", "Guess the price", { about: "Show eight baby things. The closest total wins.", minutes: 15, who: DOROTHY, supplyIds: ["prizes"] }),
      activity("wishes", "Wishes for the baby", { about: "Guests finish lines like \"I hope you love…\" on a card.", minutes: 0, supplyIds: ["wishcards"] }),
      activity("photos", "Photo corner", { about: "A plain wall, good light and a few props.", minutes: 0, supplyIds: [] }),
      activity("tune", "Name that tune", { minutes: 15, who: ME, supplyIds: ["speaker"] }),
    ],
    schedule: [
      time("t1", "11:30", "Rentals arrive", GLINDA, ["chairs", "tables", "heaters"]),
      time("t2", "12:30", "Set up", "Dorothy, Taylor", ["balloons", "garland"]),
      time("t3", "13:30", "Pick up the cake", DOROTHY, ["cake"]),
      time("t4", "14:00", "Tea and snacks", null, ["drinks", "plates"]),
      time("t9", "14:00", "Wishes for the baby", null, [], ["wishes"], "end"),
      time("t10", "14:00", "Don't say \"baby\"", null, [], ["pegsgame"], "end"),
      time("t11", "14:00", "Photo corner", null, [], ["photos"], "end"),
      time("t5", "14:45", "Games", DOROTHY, [], ["price", "tune"]),
      time("t6", "15:30", "Cake", null, ["cake"]),
      time("t7", "16:00", "Gifts", ME),
      time("t8", "17:00", "Clean up", null),
    ],
    areas: [],
    things: [],
    quotes: [
      { id: "q1", name: "Mission Party Rentals", link: "https://example.com/mission-rentals", prices: { chairs: 3, tables: 12, heaters: 45 }, delivery: 40 },
      { id: "q2", name: "Parkside Rentals", link: "https://example.com/parkside-rentals", prices: { chairs: 4, tables: 10 }, delivery: null },
    ],
    pickedQuote: null,
    quotePaidBy: null,
    otherCosts: [],
    notes: [
      { id: "n1", title: "Parking", body: "Street parking only. Ask next door about their driveway.", onSheet: true, key: null },
      { id: "n2", title: "Gift ideas for the parents", body: "A spa day, or a week of dinners.", onSheet: false, key: null },
    ],
    groups: ["Place and rentals", "Decorations", "Food and drinks", "Games", "Music"],
    splitBetween: null,
    starter: null,
    handedOut: {},
  };
}

/** The area each time of the demo's day happens in. */
const DEMO_PLACES: Record<string, string> = { t1: "Driveway", t2: "Yard", t3: "Kitchen", t4: "Yard", t5: "Yard", t6: "Yard", t7: "Living room", t8: "Driveway" };

/** The demo's plan with its map: rentals wait on the driveway, chairs move for the games and the gifts, and it all goes back. */
export function demoPlanWithMap(today: string, eventDate: string | null): EventPlan {
  const plan = demoPlan(today, eventDate);
  const house = VENUE_SHAPES.find((shape) => shape.id === "house")!;
  const at = (time: string | null, x: number, y: number, more: { turn?: MapTurn; set?: ChairSet } = {}): MapStop => ({ at: time, x, y, turn: 0, set: null, away: false, ...more });
  const away = (time: string): MapStop => ({ ...at(time, 0, 0), away: true });
  const supply = (id: string, supplyId: string, count: number | null, ...stops: MapStop[]): MapThing => ({ id, supplyId, label: "", count, stops });
  const spot = (id: string, label: string, ...stops: MapStop[]): MapThing => ({ id, supplyId: null, label, count: null, stops });
  return {
    ...plan,
    supplies: plan.supplies.map((s) => (s.id === "chairs" ? { ...s, quantity: 18 } : s)),
    schedule: plan.schedule.map((row) => ({ ...row, areaId: DEMO_PLACES[row.id] ?? null })),
    areas: house.areas.map((area) => ({ id: area.name, ...area })),
    things: [
      supply("m-canopy-1", "canopy", 1, at("t2", 29, 7.5), away("t8")),
      supply("m-canopy-2", "canopy", 1, at("t2", 29, 18), away("t8")),
      supply("m-table-1", "tables", 1, at(null, 10, 29.5), at("t2", 29, 7.5), at("t8", 10, 29.5)),
      supply("m-table-2", "tables", 1, at(null, 17, 29.5), at("t2", 29, 18), at("t8", 17, 29.5)),
      supply("m-table-3", "tables", 1, at(null, 24, 29.5), at("t2", 41, 20), at("t8", 24, 29.5)),
      supply("m-chairs-1", "chairs", 6, at(null, 30, 29.5, { set: "stack" }), at("t2", 29, 7.5, { set: "table" }), at("t5", 40, 5.5, { set: "row", turn: 180 }), at("t6", 29, 7.5, { set: "table" }), at("t7", 10.5, 17, { set: "row" }), at("t8", 30, 29.5, { set: "stack" })),
      supply("m-chairs-2", "chairs", 6, at(null, 33, 29.5, { set: "stack" }), at("t2", 29, 18, { set: "table" }), at("t7", 10.5, 20, { set: "row" }), at("t8", 33, 29.5, { set: "stack" })),
      supply("m-chairs-3", "chairs", 6, at(null, 36, 29.5, { set: "stack" }), at("t2", 41, 20, { set: "table" }), at("t7", 10.5, 23, { set: "row" }), at("t8", 36, 29.5, { set: "stack" })),
      supply("m-heater-1", "heaters", 1, at(null, 40, 29.5), at("t2", 22.8, 13), at("t8", 40, 29.5)),
      supply("m-heater-2", "heaters", 1, at(null, 43, 29.5), at("t2", 35.5, 13), at("t8", 43, 29.5)),
      supply("m-balloons", "balloons", null, at("t2", 40, 2.5)),
      supply("m-speaker", "speaker", null, at("t2", 22.8, 8)),
      supply("m-cake", "cake", null, at("t3", 4, 5), at("t6", 35, 23.5), away("t8")),
      supply("m-drinks", "drinks", null, at("t4", 25.5, 24.3), away("t8")),
      spot("m-games", "Games", at("t5", 41, 11.5), away("t6")),
      spot("m-food", "Food table", at("t2", 8, 9.5)),
      spot("m-gifts", "Gift table", at(null, 17.8, 19, { turn: 90 })),
      spot("m-coats", "Coats", at(null, 17, 5)),
    ],
  };
}
