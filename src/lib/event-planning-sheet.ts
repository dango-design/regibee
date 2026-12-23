// The day-of sheet: one page from the hosts' plan (src/lib/event-planning.ts)
// for whoever helps on the day, who may be no host and have no account. A host
// prints it or sends it as plain text. It has no page or link of its own.
//
// It names the schedule and who runs each time, what each person brings or
// does that day, the place, the notes a host picked, and a map for each time
// something moves, with what to move. It never carries
// money: no cost, estimate, quote or who paid. Notes on a supply or a to-do
// stay off too, since hosts write prices in them.
//
// Only shared files here, so tests can use it.

import { activitiesAt, formatClock, runsTime, sortSchedule, supplyNeedsSomeone, untilLabel, type EventPlan, type PersonKey, type PlanSignupRow, type Supply, type Todo } from "./event-planning.ts";
import { mapTimes, movesBy } from "./event-planning-map.ts";

export interface DaySheet {
  title: string;
  /** "Saturday, May 2, 2026 · 2 – 5 PM PDT", or null with no date yet. */
  when: string | null;
  place: { name: string; address: string[] } | null;
  /**
   * `plays` is the games and activities then, when its own words don't name
   * them. `until` is for something left out: "until 5:00 PM" or "all party". `where` is an area of the map.
   */
  times: { id: string; time: string; label: string; until: string | null; plays: string[]; who: string | null; where: string | null }[];
  /** The first map, then one for each time something moves. `index` is the time's place in the day, or -1 with no schedule. */
  maps: { index: number; heading: string; moves: { key: string; what: string; how: string }[] }[];
  people: { name: string; brings: string[]; does: string[] }[];
  notes: { id: string; title: string; body: string }[];
  /** Supplies still to get that nobody has, which the sheet leaves out. */
  leftOut: number;
}

export interface DaySheetInput {
  /** The plan from `usePlan()`, with its dates and times worked out. */
  plan: EventPlan;
  title: string;
  when: string | null;
  /** The party's date, YYYY-MM-DD. */
  eventDate: string | null;
  /** When the party ends, HH:MM. */
  endTime: string | null;
  /** The place on the invitation. */
  eventPlace: { name: string | null; address: string | null };
  signupRows: PlanSignupRow[];
  /** A person's own name. Never "Me": someone else reads the sheet. */
  nameOf: (key: PersonKey) => string;
}

/** Between the things one person has. Supplies have commas in their names, like "Tape, scissors and string". */
export const LIST_DOT = " · ";

const lines = (address: string | null) => (address ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

/** The place guests were told. The plan's picked place stands in while the invitation has none. */
export function sheetPlace(plan: EventPlan, onInvitation: DaySheetInput["eventPlace"]): DaySheet["place"] {
  const picked = plan.venues.find((v) => v.id === plan.pickedVenue);
  const place = onInvitation.name || onInvitation.address || !picked ? onInvitation : picked;
  const address = lines(place.address);
  if (!place.name && address.length === 0) return null;
  return place.name ? { name: place.name, address } : { name: address[0], address: address.slice(1) };
}

/** A to-do for the day itself: due that day, or with no date. One due before or after it isn't. */
export function isOnTheDay(todo: Todo, eventDate: string | null): boolean {
  if (todo.timing) return todo.timing.daysBefore === 0;
  return todo.due === null || todo.due === eventDate;
}

/** A to-do for after the party, like taking the chairs back. Whoever does it isn't the one who brings them. */
export function isAfter(todo: Todo, eventDate: string | null): boolean {
  if (todo.timing) return todo.timing.daysBefore < 0;
  return todo.due !== null && eventDate !== null && todo.due > eventDate;
}

/** "Croissants (20)" */
export const counted = (supply: Supply) => (supply.quantity !== null && supply.quantity > 1 ? `${supply.label} (${supply.quantity})` : supply.label);

export function daySheet({ plan, title, when, eventDate, endTime, eventPlace, signupRows, nameOf }: DaySheetInput): DaySheet {
  const people = new Map<string, { brings: string[]; does: string[] }>();
  const add = (names: string[], part: "brings" | "does", what: string) => {
    for (const name of new Set(names)) {
      const person = people.get(name) ?? { brings: [], does: [] };
      person[part].push(what);
      people.set(name, person);
    }
  };
  const signupFor = (item: Supply | Todo) => (item.askGuests ? signupRows.find((row) => row.id === item.signupItemId) : undefined);

  let leftOut = 0;
  for (const supply of plan.supplies) {
    if (supply.source === "place") continue;
    const signup = signupFor(supply);
    // Someone who bought it still has to bring it, so a to-do counts once it's done too.
    const doing = plan.todos.filter((t) => t.supplyIds.includes(supply.id) && !isAfter(t, eventDate)).flatMap((t) => t.who);
    const names = signup ? signup.names : (supply.who ? [supply.who] : doing).map(nameOf);
    // Guests see the sign-up row's own words, which already say how many when one guest brings them all.
    add(names, "brings", signup ? signup.label : counted(supply));
    if (names.length === 0 && supplyNeedsSomeone(supply, plan.todos, signup)) leftOut += 1;
  }
  for (const todo of plan.todos) {
    if (todo.status === "done" || !isOnTheDay(todo, eventDate)) continue;
    const signup = signupFor(todo);
    add(signup ? signup.names : todo.who.map(nameOf), "does", todo.label);
  }

  const schedule = sortSchedule(plan.schedule);
  const areaName = (id: string | null) => plan.areas.find((a) => a.id === id)?.name ?? null;
  const times = mapTimes(plan);
  const maps = (times.length > 0 ? times.map((_, i) => i) : [-1])
    .map((index) => ({
      index,
      heading: index < 0 ? "Where things go" : `${formatClock(schedule[index].time)}: ${schedule[index].label}`,
      moves: movesBy(plan, times, index).map(({ key, what, how }) => ({ key, what, how })),
    }))
    .filter((map) => plan.areas.length > 0 && map.moves.length > 0);

  return {
    title,
    when,
    place: sheetPlace(plan, eventPlace),
    times: schedule.map((row) => {
      const who = runsTime(row, plan);
      const plays = activitiesAt(row, plan).map((a) => a.label).filter((name) => !row.label.toLowerCase().includes(name.toLowerCase()));
      return { id: row.id, time: formatClock(row.time), label: row.label, until: untilLabel(row, endTime)?.replace(/^[UA]/, (first) => first.toLowerCase()) ?? null, plays, who: who ? nameOf(who) : null, where: areaName(row.areaId) };
    }),
    maps,
    people: [...people].map(([name, has]) => ({ name, ...has })).sort((a, b) => a.name.localeCompare(b.name)),
    notes: plan.notes.filter((note) => note.onSheet).map(({ id, title: heading, body }) => ({ id, title: heading, body })),
    leftOut,
  };
}

/** The sheet as plain text, for a message. */
export function daySheetText(sheet: DaySheet): string {
  const blocks = [
    [sheet.title, sheet.when, sheet.place?.name, sheet.place?.address.join(", ")],
    sheet.times.length > 0 ? ["SCHEDULE", ...sheet.times.map((row) => `${row.time}: ${row.label}${row.until ? `, ${row.until}` : ""}${row.plays.length > 0 ? `: ${row.plays.join(", ")}` : ""}${row.where ? `, ${row.where}` : ""}${row.who ? ` (${row.who})` : ""}`)] : [],
    sheet.people.length > 0 ? ["WHO DOES WHAT"] : [],
    ...sheet.people.map((person) => [
      person.name,
      person.brings.length > 0 && `Brings: ${person.brings.join(LIST_DOT)}`,
      person.does.length > 0 && `To do: ${person.does.join(LIST_DOT)}`,
    ]),
    ...sheet.notes.map((note) => [note.title, note.body]),
    sheet.maps.length > 0 ? ["WHAT GOES WHERE"] : [],
    ...sheet.maps.map((map) => [map.index < 0 ? null : map.heading, ...map.moves.map((move) => `${move.what}: ${move.how}`)]),
  ];
  return blocks
    .map((block) => block.filter(Boolean).join("\n"))
    .filter(Boolean)
    .join("\n\n");
}
