// The plan a copied event starts with ("Plan it again", src/lib/plan-again.ts).
// It keeps what the hosts worked out: the to-dos, supplies, activities,
// schedule, map, places, rental prices, theme and notes. It leaves behind what
// happened last time: what was done, got and paid for, and the pictures
// uploaded for the old event.
//
// The server reads the old plan and saves this one (copyEventPlan in
// src/lib/event-planning-server.ts).

import { planRows, withPlace, type EventPlan, type PersonKey } from "./event-planning.ts";
import { helperEntries, helpersOf } from "./ready-plan.ts";

export interface PlanCopying {
  /** A new row's id. */
  newId: () => string;
  /** Moves a date as far as the event moved, or gives null when it has no new date (dateMover). */
  move: (date: string | null) => string | null;
  /** YYYY-MM-DD where the event is. */
  today: string;
  /** Someone's key on the new event, or null when they aren't on it. */
  person: (key: PersonKey) => PersonKey | null;
  /** The new sign-up sheet's rows, by the old row's id. Empty when the sheet stays behind. */
  signupItems: ReadonlyMap<string, string>;
  /** The event's place comes along too, so the plan keeps the one that was picked. */
  keepPlace: boolean;
}

/** The old event's plan, ready for the new event. Every row has a new id, and the links between them are kept. */
export function copyPlan(old: EventPlan, { newId, move, today, person, signupItems, keepPlace }: PlanCopying): EventPlan {
  const plan = keepPlace ? old : withPlace(old, null);

  const ids = new Map(planRows(plan).map((row) => [row.id, newId()]));
  const idOf = (id: string) => ids.get(id)!;
  // A link to a row that's gone goes too.
  const link = (id: string | null) => (id === null ? null : (ids.get(id) ?? null));
  const links = (list: string[]) => list.map((id) => ids.get(id)).filter((id): id is string => id !== undefined);

  const who = (key: PersonKey | null) => (key === null ? null : person(key));
  const people = (keys: PersonKey[]) => [...new Set(keys.map(person).filter((key): key is PersonKey => key !== null))];

  // A row keeps asking guests only when its row on the sign-up sheet came along.
  const asking = <T extends { askGuests: boolean; signupItemId: string | null }>(row: T): T => {
    const signupItemId = (row.askGuests && row.signupItemId && signupItems.get(row.signupItemId)) || null;
    return { ...row, askGuests: signupItemId !== null, signupItemId };
  };

  const splitBetween = plan.splitBetween && people(plan.splitBetween);
  // Who has each part of the ready-made plan, by their key on the new event.
  const helpers = helperEntries(new Map([...helpersOf(plan.starter?.helpers)].flatMap(([part, key]) => (person(key) ? [[part, person(key)!]] : []))));
  return {
    ...plan,
    theme: {
      ...plan.theme,
      // An uploaded picture's file belongs to the old event. A link still works, so it stays without its picture.
      pictures: plan.theme.pictures.filter((p) => p.link !== null).map((p) => ({ ...p, id: idOf(p.id), src: null })),
    },
    // A place's price and a rental company's are what they charge. Who paid was last time.
    venues: plan.venues.map((v) => ({ ...v, id: idOf(v.id), paidBy: null, comesWith: links(v.comesWith) })),
    pickedVenue: link(plan.pickedVenue),
    todos: plan.todos.map((t) =>
      asking({
        ...t,
        id: idOf(t.id),
        who: people(t.who),
        due: move(t.due),
        // Counted from the new party's date. Starting today, the early ones fit in the time left (dueDate).
        timing: t.timing && { ...t.timing, since: today },
        status: "todo" as const,
        supplyIds: links(t.supplyIds),
      }),
    ),
    supplies: plan.supplies.map((s) =>
      asking({
        ...s,
        id: idOf(s.id),
        who: who(s.who),
        // What comes with the picked place needs no getting.
        got: s.source === "place",
        cost: null,
        paidBy: null,
      }),
    ),
    activities: plan.activities.map((a) => ({ ...a, id: idOf(a.id), who: who(a.who), supplyIds: links(a.supplyIds) })),
    schedule: plan.schedule.map((r) => ({
      ...r,
      id: idOf(r.id),
      who: who(r.who),
      supplyIds: links(r.supplyIds),
      activityIds: links(r.activityIds),
      areaId: link(r.areaId),
    })),
    areas: plan.areas.map((a) => ({ ...a, id: idOf(a.id) })),
    things: plan.things.map((t) => ({
      ...t,
      id: idOf(t.id),
      supplyId: link(t.supplyId),
      stops: t.stops.map((stop) => ({ ...stop, at: link(stop.at) })),
    })),
    quotes: plan.quotes.map((q) => ({
      ...q,
      id: idOf(q.id),
      prices: Object.fromEntries(Object.entries(q.prices).flatMap(([id, price]) => (ids.has(id) ? [[idOf(id), price]] : []))),
    })),
    pickedQuote: link(plan.pickedQuote),
    quotePaidBy: null,
    otherCosts: [],
    notes: plan.notes.map((n) => ({ ...n, id: idOf(n.id) })),
    // Null is every host.
    splitBetween: splitBetween?.length ? splitBetween : null,
    starter: plan.starter?.helpers ? { ...plan.starter, helpers } : plan.starter,
    // Nobody has been sent the new event's plan.
    handedOut: {},
  };
}
