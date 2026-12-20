// The map on the Planning tab: the place drawn from above, with what goes
// where as the day goes. Hosts pick a ready-made shape, change its areas, and
// put supplies and spots on it.
//
// A thing keeps a list of stops. Each stop says where it is from one time on
// the schedule until its next stop. Most things have one, from before the
// first time, so they're out all day. Moving a thing while a time is picked
// adds a stop at that time. What differs between a time and the one before it
// is the list of what to move by then.
//
// "Times" below are the schedule's ids in order (mapTimes), and `index` is the
// picked one's place among them, or -1 when the schedule is empty. Every
// change takes the plan and gives a new one, so it can be saved and undone
// like any other. Only shared files here, so tests can use it.

import {
  MAP_SIZE,
  sortSchedule,
  type ChairSet,
  type EventPlan,
  type MapArea,
  type MapStop,
  type MapThing,
  type MapTurn,
  type ScheduleRow,
  type Supply,
} from "./event-planning.ts";

// ── Shapes ───────────────────────────────────────────────────

type ShapeArea = Omit<MapArea, "id">;

const area = (name: string, kind: MapArea["kind"], x: number, y: number, w: number, h: number): ShapeArea => ({ name, kind, x, y, w, h });

/** Places to start from. The areas are then renamed, moved and resized. */
export const VENUE_SHAPES: { id: string; label: string; areas: ShapeArea[] }[] = [
  {
    id: "house",
    label: "House and yard",
    areas: [area("Kitchen", "in", 1, 1, 13, 11), area("Entry", "in", 14, 1, 6, 11), area("Living room", "in", 1, 12, 19, 14), area("Yard", "out", 21, 1, 26, 25), area("Driveway", "paved", 1, 27, 46, 4)],
  },
  {
    id: "hall",
    label: "One big room",
    areas: [area("Hall", "in", 1, 1, 33, 25), area("Kitchen", "in", 34, 1, 13, 12), area("Entry", "in", 34, 13, 13, 13), area("Parking", "paved", 1, 27, 46, 4)],
  },
  {
    id: "park",
    label: "Park",
    areas: [area("Lawn", "out", 1, 1, 30, 25), area("Picnic shelter", "paved", 32, 1, 15, 14), area("Playground", "out", 32, 16, 15, 10), area("Parking", "paved", 1, 27, 46, 4)],
  },
  { id: "blank", label: "Blank", areas: [area("Room", "in", 6, 3, 36, 26)] },
];

const sameArea = (a: ShapeArea, b: ShapeArea) => a.name === b.name && a.kind === b.kind && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

/** The ready-made shape the map still is, or null once a host changed an area. */
export function shapeOf(areas: MapArea[]): string | null {
  return VENUE_SHAPES.find((shape) => shape.areas.length === areas.length && shape.areas.every((a, i) => sameArea(a, areas[i])))?.id ?? null;
}

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);
const half = (value: number) => Math.round(value * 2) / 2;

/** The area at a point, the one on top where two overlap. */
export function areaAt(areas: MapArea[], x: number, y: number): MapArea | null {
  return areas.findLast((a) => x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h) ?? null;
}

/**
 * Starts the map over from another shape. Each thing moves to the new area
 * most like the one it was in: the same name, then the same kind, then the first.
 */
export function changeShape(plan: EventPlan, shapeId: string, newId: () => string): EventPlan {
  const shape = VENUE_SHAPES.find((s) => s.id === shapeId);
  if (!shape) return plan;
  const areas: MapArea[] = shape.areas.map((a) => ({ id: newId(), ...a }));
  const like = (old: MapArea): MapArea =>
    areas.find((a) => a.name === old.name) ?? areas.find((a) => a.kind === old.kind) ?? areas.find((a) => a.kind !== "paved") ?? areas[0];
  const moved = (stop: MapStop): MapStop => {
    const old = areaAt(plan.areas, stop.x, stop.y);
    if (!old) return stop;
    const now = like(old);
    const [across, down] = [Math.min(1, now.w / old.w), Math.min(1, now.h / old.h)];
    return { ...stop, x: half(now.x + (stop.x - old.x) * across), y: half(now.y + (stop.y - old.y) * down) };
  };
  return {
    ...plan,
    areas,
    things: plan.things.map((thing) => ({ ...thing, stops: thing.stops.map(moved) })),
    schedule: plan.schedule.map((row) => {
      const old = plan.areas.find((a) => a.id === row.areaId);
      return old ? { ...row, areaId: like(old).id } : row;
    }),
  };
}

/** The smallest an area can be. */
export const MIN_AREA = 3;

/** Moves an area, and what's in it at any time goes along. */
export function moveArea(plan: EventPlan, id: string, dx: number, dy: number): EventPlan {
  const old = plan.areas.find((a) => a.id === id);
  if (!old) return plan;
  const x = clamp(Math.round(old.x + dx), 0, MAP_SIZE.w - old.w);
  const y = clamp(Math.round(old.y + dy), 0, MAP_SIZE.h - old.h);
  const [across, down] = [x - old.x, y - old.y];
  return {
    ...plan,
    areas: plan.areas.map((a) => (a.id === id ? { ...a, x, y } : a)),
    things: plan.things.map((thing) =>
      thing.stops.some((s) => areaAt(plan.areas, s.x, s.y)?.id === id)
        ? { ...thing, stops: thing.stops.map((s) => (areaAt(plan.areas, s.x, s.y)?.id === id ? { ...s, x: s.x + across, y: s.y + down } : s)) }
        : thing,
    ),
  };
}

/** Moves an area's bottom right corner. What's in it stays where it is. */
export function resizeArea(plan: EventPlan, id: string, dx: number, dy: number): EventPlan {
  return {
    ...plan,
    areas: plan.areas.map((a) =>
      a.id === id
        ? { ...a, w: clamp(Math.round(a.w + dx), MIN_AREA, MAP_SIZE.w - a.x), h: clamp(Math.round(a.h + dy), MIN_AREA, MAP_SIZE.h - a.y) }
        : a,
    ),
  };
}

// ── What things look like ────────────────────────────────────

export type ThingLook =
  | "table" | "chairs" | "canopy" | "heater" | "balloons" | "garland" | "cake" | "drinks" | "plates" | "prizes"
  | "speaker" | "food" | "gifts" | "games" | "photo" | "coats" | "trash" | "cooler" | "grill" | "box";

/** How big each is, across and down. */
const LOOK_SIZE: Record<ThingLook, [number, number]> = {
  table: [6, 2.5],
  chairs: [11, 1.7],
  canopy: [10, 10],
  heater: [1.8, 1.8],
  balloons: [7, 2],
  garland: [5, 1.2],
  cake: [2, 2],
  drinks: [4, 2],
  plates: [2, 2],
  prizes: [1.8, 1.8],
  speaker: [1.5, 1.8],
  food: [6, 2.5],
  gifts: [5, 2.5],
  games: [8, 8],
  photo: [5, 2],
  coats: [4, 1.4],
  trash: [1.8, 1.8],
  cooler: [2.8, 1.8],
  grill: [2.6, 2],
  box: [2.5, 2.5],
};

/** A thing's picture goes by words in its name. The first line that fits wins, so "Cake table" is a cake and "Table covers" a box. */
const LOOKS: [RegExp, ThingLook][] = [
  [/\b(covers?|cloths?|tablecloths?|runners?|centerpieces?|confetti|skirts?|blankets?|markers?|pens?|cards?|invitations?|thank|stickers?|tape|scissors|matches|candles?|stand|bags?|favors?|knife|knives|server)\b/i, "box"],
  [/\b(gifts?|presents?)\b/i, "gifts"],
  [/\b(photos?|selfie|backdrop)\b/i, "photo"],
  [/\b(chairs?|stools?|seats?)\b/i, "chairs"],
  [/\b(canopy|canopies|tents?|gazebo|umbrellas?)\b/i, "canopy"],
  [/\b(heaters?|fire pit|firepit)\b/i, "heater"],
  [/\bballoons?\b/i, "balloons"],
  [/\b(garlands?|banners?|bunting|streamers?|signs?|string lights|lights)\b/i, "garland"],
  [/\b(cakes?|cupcakes?)\b/i, "cake"],
  [/\b(plates?|cups?|napkins?|utensils?|cutlery|forks?|bowls?)\b/i, "plates"],
  [/\b(coolers?|ice chest)\b/i, "cooler"],
  [/\b(grill|barbecue|bbq|smoker)\b/i, "grill"],
  [/\b(drinks?|tea|lemonade|coffee|water|juice|punch|soda|bar|mimosas?|mocktails?|wine|beer)\b/i, "drinks"],
  [/\b(prizes?)\b/i, "prizes"],
  [/\b(speakers?|music|dj|microphone|karaoke)\b/i, "speaker"],
  [/\b(games?|activit(y|ies)|crafts?|play area|dance floor|bounce house|piñata|pinata)\b/i, "games"],
  [/\b(coats?|shoes|jackets?)\b/i, "coats"],
  [/\b(trash|recycling|garbage|bins?)\b/i, "trash"],
  [/\b(food|buffet|snacks?|appetizers?|dessert|lunch|dinner|brunch|pizzas?|sandwich(es)?|salads?|fruit|quiches?|catering)\b/i, "food"],
  [/\btables?\b/i, "table"],
];

export function lookOf(name: string): ThingLook {
  return LOOKS.find(([words]) => words.test(name))?.[1] ?? "box";
}

/** How much room a thing takes, before it's turned. */
export function sizeOf(look: ThingLook, count: number | null, set: ChairSet | null): [number, number] {
  if (look !== "chairs") return LOOK_SIZE[look];
  const chairs = count ?? CHAIRS_AT_ONCE;
  if (set === "stack") return [2.2, 2.2];
  if (set === "table") return [Math.max(6, Math.ceil(chairs / 2) * 1.9), 5.8];
  return [Math.min(chairs, ROW_OF) * 1.85, Math.ceil(chairs / ROW_OF) * 1.9 - 0.2];
}

/** The most chairs in one row. More go in rows behind it. */
export const ROW_OF = 10;

/** Spots most parties have that aren't supplies. */
export const MAP_SPOTS = ["Food table", "Gift table", "Games", "Photo spot", "Coats", "Trash"];

// ── Where things are ─────────────────────────────────────────

/** The schedule's ids, in order. `plan` is the one from usePlan(), with its times worked out. */
export function mapTimes(plan: Pick<EventPlan, "schedule">): string[] {
  return sortSchedule(plan.schedule).map((row) => row.id);
}

const placeInDay = (stop: MapStop, times: string[]) => (stop.at === null ? -1 : times.indexOf(stop.at));

/** The stop a thing is on at a time, even one that puts it away. */
function stopAt(thing: MapThing, times: string[], index: number): MapStop | null {
  let best: MapStop | null = null;
  let from = -2;
  for (const stop of thing.stops) {
    const at = placeInDay(stop, times);
    if (at === -1 && stop.at !== null) continue;
    if (at <= index && at > from) [best, from] = [stop, at];
  }
  return best;
}

/** Where a thing is at a time, or null while it isn't out. */
export function spotAt(thing: MapThing, times: string[], index: number): MapStop | null {
  const stop = stopAt(thing, times, index);
  return stop && !stop.away ? stop : null;
}

const sameSpot = (a: MapStop, b: MapStop) => a.away === b.away && (a.away || (a.x === b.x && a.y === b.y && a.turn === b.turn && a.set === b.set));

/** The stops in order, without one that changes nothing, like a chair moved and then moved back. */
function inOrder(stops: MapStop[], times: string[]): MapStop[] {
  const sorted = [...stops].sort((a, b) => placeInDay(a, times) - placeInDay(b, times));
  return sorted.filter((stop, i) => (i === 0 ? !stop.away || sorted.length === 1 : !sameSpot(stop, sorted[i - 1])));
}

/** The time a change made at `index` counts from. The first time's own map is how the day starts. */
function startOf(thing: MapThing, times: string[], index: number): string | null {
  if (index <= 0) return thing.stops.some((s) => s.at !== null && s.at === times[0]) ? times[0] : null;
  return times[index];
}

const changeThing = (plan: EventPlan, id: string, change: (thing: MapThing) => MapThing): EventPlan => ({
  ...plan,
  things: plan.things.map((thing) => (thing.id === id ? change(thing) : thing)),
});

/** Moves, turns or sets out a thing from a time on. Its later stops stay. */
export function changeSpot(plan: EventPlan, id: string, times: string[], index: number, change: Partial<Pick<MapStop, "x" | "y" | "turn" | "set">>): EventPlan {
  return changeThing(plan, id, (thing) => {
    const now = spotAt(thing, times, index);
    if (!now) return thing;
    const at = startOf(thing, times, index);
    return { ...thing, stops: inOrder([...thing.stops.filter((s) => s.at !== at), { ...now, ...change, at }], times) };
  });
}

/** Only brings a thing out at this time, where it is now. */
export function bringOutAt(plan: EventPlan, id: string, times: string[], index: number): EventPlan {
  return changeThing(plan, id, (thing) => {
    const now = spotAt(thing, times, index);
    if (!now || index < 0) return thing;
    return { ...thing, stops: inOrder([{ ...now, at: times[index] }, ...thing.stops.filter((s) => placeInDay(s, times) > index)], times) };
  });
}

/** Puts a thing away from this time on. From the first time, it comes off the map. */
export function putAwayFrom(plan: EventPlan, id: string, times: string[], index: number): EventPlan {
  const thing = plan.things.find((t) => t.id === id);
  const now = thing && spotAt(thing, times, index);
  if (!now) return plan;
  const before = thing.stops.filter((s) => placeInDay(s, times) < index && (s.at === null || times.includes(s.at)));
  if (index <= 0 || before.length === 0) return takeOff(plan, id);
  return changeThing(plan, id, () => ({ ...thing, stops: inOrder([...before, { ...now, at: times[index], away: true }], times) }));
}

/** Leaves a thing where it is now for the whole day. */
export function keepAllDay(plan: EventPlan, id: string, times: string[], index: number): EventPlan {
  return changeThing(plan, id, (thing) => {
    const now = spotAt(thing, times, index);
    return now ? { ...thing, stops: [{ ...now, at: null }] } : thing;
  });
}

export const isAllDay = (thing: MapThing) => thing.stops.length === 1 && thing.stops[0].at === null;

export const takeOff = (plan: EventPlan, id: string): EventPlan => ({ ...plan, things: plan.things.filter((t) => t.id !== id) });

// ── Chairs and tables ────────────────────────────────────────

/** How many chairs go on the map with one tap. */
export const CHAIRS_AT_ONCE = 6;

export function thingName(thing: Pick<MapThing, "supplyId" | "label">, supplies: Pick<Supply, "id" | "label">[]): string {
  return thing.supplyId ? (supplies.find((s) => s.id === thing.supplyId)?.label ?? "") : thing.label;
}

const looks = (plan: EventPlan, thing: MapThing) => lookOf(thingName(thing, plan.supplies));
const near = (a: { x: number; y: number }, b: { x: number; y: number }, within: number) => Math.hypot(a.x - b.x, a.y - b.y) < within;

/** The chairs around a table at a time. */
function chairsAround(plan: EventPlan, table: MapStop, times: string[], index: number): MapThing[] {
  return plan.things.filter((thing) => {
    const spot = spotAt(thing, times, index);
    return spot?.set === "table" && near(spot, table, 1);
  });
}

/** The closest table to a point that has no chairs around it, at a time. Without a point, any table. */
function freeTable(
  plan: EventPlan,
  to: { x: number; y: number } | null,
  within: number,
  times: string[],
  index: number,
  except: string | null,
): { table: MapThing; spot: MapStop } | null {
  const away = (spot: MapStop) => (to ? Math.hypot(spot.x - to.x, spot.y - to.y) : 0);
  return (
    plan.things
      .filter((thing) => looks(plan, thing) === "table")
      .flatMap((table) => {
        const spot = spotAt(table, times, index);
        return spot && away(spot) < within && chairsAround(plan, spot, times, index).every((chairs) => chairs.id === except) ? [{ table, spot }] : [];
      })
      .sort((a, b) => away(a.spot) - away(b.spot))[0] ?? null
  );
}

/** How close to a table's middle chairs are dropped to go around it. */
const ONTO_TABLE = 2.5;

/**
 * Drops a thing at a point, from a time on. A table takes the chairs around it
 * along. Chairs dropped on a table go around it, and leave it when they're
 * dropped somewhere else.
 */
export function dropAt(plan: EventPlan, id: string, times: string[], index: number, to: { x: number; y: number }): EventPlan {
  const thing = plan.things.find((t) => t.id === id);
  const from = thing && spotAt(thing, times, index);
  if (!from) return plan;
  const point = { x: clamp(half(to.x), 0.5, MAP_SIZE.w - 0.5), y: clamp(half(to.y), 0.5, MAP_SIZE.h - 0.5) };
  const look = looks(plan, thing);
  if (look === "chairs") {
    const found = freeTable(plan, point, ONTO_TABLE, times, index, id);
    if (found) return changeSpot(plan, id, times, index, { x: found.spot.x, y: found.spot.y, turn: found.spot.turn, set: "table" });
    return changeSpot(plan, id, times, index, { ...point, set: from.set === "table" ? "row" : from.set });
  }
  const along = look === "table" ? chairsAround(plan, from, times, index) : [];
  return [thing, ...along].reduce((on, each) => changeSpot(on, each.id, times, index, point), plan);
}

/** Turns a thing a quarter, and the chairs around a table with it. */
export function turnThing(plan: EventPlan, id: string, times: string[], index: number): EventPlan {
  const thing = plan.things.find((t) => t.id === id);
  const now = thing && spotAt(thing, times, index);
  if (!now) return plan;
  const turn = ((now.turn + 90) % 360) as MapTurn;
  const along = looks(plan, thing) === "table" ? chairsAround(plan, now, times, index) : [];
  return [thing, ...along].reduce((on, each) => changeSpot(on, each.id, times, index, { turn }), plan);
}

/** Sets chairs out in a row, around a table or in a stack. Around a table, they go to the closest free one. */
export function setChairs(plan: EventPlan, id: string, times: string[], index: number, set: ChairSet): EventPlan {
  const thing = plan.things.find((t) => t.id === id);
  const now = thing && spotAt(thing, times, index);
  if (!now) return plan;
  const table = set === "table" ? freeTable(plan, now, Infinity, times, index, id)?.spot : null;
  return changeSpot(plan, id, times, index, table ? { x: table.x, y: table.y, turn: table.turn, set } : { set });
}

/** Chairs people can sit on at a time. Stacked ones don't count. */
export function seatsAt(plan: EventPlan, times: string[], index: number): number {
  return plan.things.reduce((sum, thing) => {
    const spot = looks(plan, thing) === "chairs" ? spotAt(thing, times, index) : null;
    return spot && spot.set !== "stack" ? sum + (thing.count ?? CHAIRS_AT_ONCE) : sum;
  }, 0);
}

// ── Putting things on the map ────────────────────────────────

/** Looks that are put out one by one, however many there are. */
const ONE_BY_ONE: ThingLook[] = ["table", "canopy", "heater", "speaker", "cooler", "grill", "trash", "games"];
/** More of anything else than this goes on the map as one. */
const MOST_APART = 6;

/** How many of a supply still aren't on the map. Null for one that isn't counted. 0 once all of them are. */
export function leftToPlace(supply: Pick<Supply, "id" | "quantity">, things: MapThing[]): number | null {
  const placed = things.filter((t) => t.supplyId === supply.id);
  if (supply.quantity === null) return placed.length > 0 ? 0 : null;
  if (placed.some((t) => t.count === null)) return 0;
  return Math.max(supply.quantity - placed.reduce((sum, t) => sum + (t.count ?? 0), 0), 0);
}

/** How many go on the map with one tap: six chairs, one table, or all the plates. Null is all of them. */
function countToPlace(look: ThingLook, left: number | null): number | null {
  if (look === "chairs") return Math.min(CHAIRS_AT_ONCE, left ?? CHAIRS_AT_ONCE);
  if (left === null) return null;
  if (ONE_BY_ONE.includes(look)) return 1;
  return look === "box" && left <= MOST_APART ? 1 : null;
}

/** The middle of the emptiest part of an area, as the map is at a time. */
function emptiest(plan: EventPlan, on: MapArea, size: [number, number], times: string[], index: number): { x: number; y: number } {
  const taken = plan.things.flatMap((thing) => {
    const spot = spotAt(thing, times, index);
    if (!spot) return [];
    const [w, h] = sizeOf(looks(plan, thing), thing.count, spot.set);
    return [{ x: spot.x, y: spot.y, w: spot.turn % 180 ? h : w, h: spot.turn % 180 ? w : h }];
  });
  const at = (from: number, length: number, room: number, step: number) => {
    const edge = Math.min(room / 2 + 0.5, length / 2);
    return from + edge + ((length - 2 * edge) * step) / 6;
  };
  let best = { x: half(on.x + on.w / 2), y: half(on.y + on.h / 2) };
  let most = -Infinity;
  for (let down = 0; down <= 6; down++) {
    for (let across = 0; across <= 6; across++) {
      // The area's name is at its top, so start under it.
      const [x, y] = [at(on.x, on.w, size[0], across), at(on.y + 1.5, on.h - 1.5, size[1], down)];
      const gap = Math.min(
        3,
        ...taken.map((t) => Math.max(Math.abs(t.x - x) - (t.w + size[0]) / 2, Math.abs(t.y - y) - (t.h + size[1]) / 2)),
      );
      if (gap > most) [best, most] = [{ x: half(x), y: half(y) }, gap];
    }
  }
  return best;
}

/** Where something goes when it's tapped and not dragged: the picked area, or the biggest one people are in. */
function usualArea(areas: MapArea[], picked: string | null): MapArea | null {
  const bySize = [...areas].sort((a, b) => Number(a.kind === "paved") - Number(b.kind === "paved") || b.w * b.h - a.w * a.h);
  return areas.find((a) => a.id === picked) ?? bySize[0] ?? null;
}

export interface NewThing {
  supplyId: string | null;
  label: string;
  count: number | null;
  /** Where it was dropped, or null for the emptiest spot. */
  to: { x: number; y: number } | null;
  /** The area that's picked. */
  areaId: string | null;
}

/**
 * Puts something on the map, out all day. Chairs go around a table that has
 * none, and wherever it goes later. Dropped away from any table, they're in a row.
 */
export function putOnMap(plan: EventPlan, thing: NewThing, id: string, times: string[], index: number): EventPlan {
  const on = usualArea(plan.areas, thing.areaId);
  if (!thing.to && !on) return plan;
  const look = lookOf(thingName(thing, plan.supplies));
  const placed = { id, supplyId: thing.supplyId, label: thing.supplyId ? "" : thing.label, count: thing.count };
  const found = look === "chairs" ? freeTable(plan, thing.to, thing.to ? ONTO_TABLE : Infinity, times, index, null) : null;
  if (found) return { ...plan, things: [...plan.things, { ...placed, stops: found.table.stops.map((stop) => ({ ...stop, set: "table" as const })) }] };
  const set: ChairSet | null = look === "chairs" ? "row" : null;
  // A table gets room for the chairs that go around it.
  const to = thing.to ?? emptiest(plan, on!, look === "table" ? sizeOf("chairs", CHAIRS_AT_ONCE, "table") : sizeOf(look, thing.count, set), times, index);
  const stop: MapStop = { at: null, x: clamp(half(to.x), 0.5, MAP_SIZE.w - 0.5), y: clamp(half(to.y), 0.5, MAP_SIZE.h - 0.5), turn: 0, set, away: false };
  return { ...plan, things: [...plan.things, { ...placed, stops: [stop] }] };
}

/** Puts a supply on the map: as many as go out at once. Null when they're all on it. */
export function placeSupply(plan: EventPlan, supplyId: string, id: string, times: string[], index: number, where: Pick<NewThing, "to" | "areaId">): EventPlan | null {
  const supply = plan.supplies.find((s) => s.id === supplyId);
  const left = supply ? leftToPlace(supply, plan.things) : 0;
  if (!supply || left === 0) return null;
  return putOnMap(plan, { supplyId, label: "", count: countToPlace(lookOf(supply.label), left), ...where }, id, times, index);
}

/** "2 coolers" as a name and a count. Only a count at the start, since a name can end in a number. */
export function readThing(text: string): { label: string; count: number } {
  const found = text.trim().match(/^(\d{1,3})\s*x?\s+(.+)$/i);
  const label = (found ? found[2] : text.trim()).slice(0, 60);
  return { label: label.charAt(0).toUpperCase() + label.slice(1), count: Math.max(Number(found?.[1] ?? 1), 1) };
}

/** Puts something a host typed on the map. A few of something go on one by one, chairs six at a time, and many as one. */
export function placeTyped(plan: EventPlan, text: string, newId: () => string, times: string[], index: number, areaId: string | null): { plan: EventPlan; last: string | null } {
  const { label, count } = readThing(text);
  const chairs = lookOf(label) === "chairs";
  const counts = chairs
    ? Array.from({ length: Math.ceil(count / CHAIRS_AT_ONCE) }, (_, i) => Math.min(CHAIRS_AT_ONCE, count - i * CHAIRS_AT_ONCE))
    : count <= MOST_APART
      ? Array.from({ length: count }, () => 1)
      : [count];
  let last: string | null = null;
  for (const each of counts) {
    last = newId();
    plan = putOnMap(plan, { supplyId: null, label, count: each, to: null, areaId }, last, times, index);
  }
  return { plan, last };
}

// ── What moves when ──────────────────────────────────────────

export interface MapMove {
  key: string;
  /** "Folding chairs (18)", as the day-of sheet counts supplies. */
  what: string;
  look: ThingLook;
  /** "Yard to Living room, in rows" */
  how: string;
}

const SET_WORDS: Record<ChairSet, string> = { row: "in rows", table: "around the tables", stack: "stacked" };
/** Closer than this, a thing counts as staying put. */
const NUDGE = 1.5;

/**
 * What has to be moved, brought out or put away by a time. For the first one,
 * it's everything that's out, and where.
 */
export function movesBy(plan: EventPlan, times: string[], index: number): MapMove[] {
  const areaName = (spot: MapStop) => areaAt(plan.areas, spot.x, spot.y)?.name ?? "Outside";
  const groups = new Map<string, { name: string; look: ThingLook; how: string; count: number; counted: boolean; several: boolean }>();
  for (const thing of plan.things) {
    const was = index > 0 ? spotAt(thing, times, index - 1) : null;
    const now = spotAt(thing, times, index);
    if (!was && !now) continue;
    let how: string;
    if (!now) how = "Put away";
    else {
      const to = areaName(now);
      const reset = now.set !== null && now.set !== was?.set && (was !== null || now.set !== "row") ? SET_WORDS[now.set] : "";
      if (!was) how = index <= 0 ? to : `Bring out to ${to}`;
      else if (areaName(was) !== to) how = `${areaName(was)} to ${to}`;
      else if (!near(was, now, NUDGE) || reset) how = near(was, now, NUDGE) ? `In ${to}` : `Across ${to}`;
      else continue;
      if (reset) how += `, ${reset}`;
    }
    const name = thingName(thing, plan.supplies);
    const key = `${thing.supplyId ?? name.toLowerCase()} ${how}`;
    const group = groups.get(key) ?? { name, look: looks(plan, thing), how, count: 0, counted: true, several: (plan.supplies.find((s) => s.id === thing.supplyId)?.quantity ?? 1) > 1 };
    group.count += thing.count ?? 0;
    group.counted &&= thing.count !== null;
    groups.set(key, group);
  }
  // One table of three says so, or it would read as all of them.
  return [...groups].map(([key, { name, look, how, count, counted, several }]) => ({ key, what: counted && (count > 1 || several) ? `${name} (${count})` : name, look, how }));
}

// ── Undoing ──────────────────────────────────────────────────

/** A list with the rows that `after` changed put back as they were in `before`. Rows someone else changed since stay. */
function putBack<Row extends { id: string }>(now: Row[], before: Row[], after: Row[]): Row[] {
  const was = new Map(before.map((row) => [row.id, row]));
  const then = new Map(after.map((row) => [row.id, row]));
  const same = (id: string) => JSON.stringify(was.get(id)) === JSON.stringify(then.get(id));
  const changed = new Set([...was.keys(), ...then.keys()].filter((id) => !same(id)));
  const here = new Set(now.map((row) => row.id));
  return [
    ...now.flatMap((row) => (changed.has(row.id) ? (was.get(row.id) ?? []) : row)),
    ...before.filter((row) => changed.has(row.id) && !here.has(row.id)),
  ];
}

/** What takes back one change to the map, and nothing else on the plan. */
export function undoMap(before: EventPlan, after: EventPlan): (now: EventPlan) => EventPlan {
  const [then, since] = [before, after].map((plan) => new Map(plan.schedule.map((row: ScheduleRow) => [row.id, row.areaId])));
  return (now) => ({
    ...now,
    areas: putBack(now.areas, before.areas, after.areas),
    things: putBack(now.things, before.things, after.things),
    schedule: now.schedule.map((row) => (then.has(row.id) && then.get(row.id) !== since.get(row.id) ? { ...row, areaId: then.get(row.id)! } : row)),
  });
}
