// What each person helping has to do and get, as text a host sends them from
// the Planning tab's Summary. Helpers may be no host and have no account, so
// the text has no link in it and collects nothing, like the day-of sheet
// (src/lib/event-planning-sheet.ts).
//
// It never carries money: no cost, estimate, quote or who paid. Notes a host
// wrote stay off too, since hosts write prices in them. A ready-made plan's own
// words can go in, such as how much food to order and the foods to skip.
//
// Regibee can't tell whether the text was sent, only that a host shared or
// copied it. The plan then keeps the date and a mark of what the text covered
// (EventPlan.handedOut), so the Summary can say when it has changed since.
//
// Only shared files here, so the phone app and tests can use it.

import {
  activitiesAt,
  formatClock,
  formatPlanDate,
  planPeople,
  runsTime,
  sortByDue,
  sortSchedule,
  timesFor,
  timingLabel,
  untilLabel,
  type EventPlan,
  type HandedOut,
  type PersonKey,
} from "./event-planning.ts";
import { LIST_DOT, counted, isAfter, sheetPlace } from "./event-planning-sheet.ts";
import { isSurprise, partOfSupply, partOfTime, partOfTodo, type HelperPart } from "./ready-plan.ts";
import { planFromStarter } from "./ready-plans.ts";

export interface HelperInput {
  /** The plan with its dates and times worked out (planOnDay). */
  plan: EventPlan;
  /** The party's date, YYYY-MM-DD. */
  eventDate: string | null;
  /** When it starts and ends, HH:MM. */
  startTime: string | null;
  endTime: string | null;
  /** The place on the invitation. */
  eventPlace: { name: string | null; address: string | null };
}

export interface Helper {
  key: PersonKey;
  /** `when` is "By Mar 27", "On the day", or how long before the party while it has no date. */
  todos: { id: string; label: string; when: string | null; done: boolean }[];
  /** `note` is only ever a ready-made plan's own words. */
  supplies: { id: string; label: string; note: string | null; got: boolean }[];
  /** `time` is null for an activity that isn't on the schedule, and while the party has no start time. */
  day: { id: string; time: string | null; label: string }[];
  notes: { id: string; title: string; body: string }[];
  /** Nothing is left to do or get, and there's nothing on the day. */
  allDone: boolean;
  /** When a host sent them their part, or null. `changed` is whether it's different now. */
  sent: { on: string; changed: boolean } | null;
}

/** A short mark of some text, the same on every device (cyrb53). It only has to differ when the text does. */
function markOf(text: string): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** What one person has, and the mark of it. What's done or got counts in the mark, so ticking something isn't a change. */
function partFor(key: PersonKey, { plan, eventDate, startTime, endTime, eventPlace }: HelperInput, ready: ReturnType<typeof planFromStarter>) {
  const todos = sortByDue(plan.todos.filter((todo) => todo.who.includes(key)));
  // A supply is theirs when they bring it, or when nobody does and they have a to-do for it, ticked or not.
  const covers = (supplyId: string) => todos.some((todo) => todo.supplyIds.includes(supplyId) && !isAfter(todo, eventDate));
  const supplies = plan.supplies
    .filter((supply) => supply.source !== "place" && !supply.askGuests && (supply.who === key || (supply.who === null && covers(supply.id))))
    .map((supply) => {
      const own = supply.key && supply.note ? ready?.supplies.find((s) => s.key === supply.key)?.note : null;
      return { id: supply.id, key: supply.key, group: supply.group, label: counted(supply), note: own === supply.note ? supply.note : null, got: supply.got };
    });

  const times = sortSchedule(plan.schedule).filter((row) => runsTime(row, plan) === key || activitiesAt(row, plan).some((activity) => activity.who === key));
  const day = [
    ...times.map((row) => {
      // At a time with several games, only theirs.
      const plays = activitiesAt(row, plan).filter((activity) => activity.who === key && !row.label.toLowerCase().includes(activity.label.toLowerCase()));
      const until = untilLabel(row, endTime)?.replace(/^[UA]/, (first) => first.toLowerCase());
      const label = [row.label, ...(until ? [until] : [])].join(", ");
      return {
        id: row.id,
        // With no start time yet, a time counted from it would be a guess.
        time: startTime === null && row.fromStart !== null ? null : formatClock(row.time),
        label: plays.length > 0 ? `${label}: ${plays.map((activity) => activity.label).join(", ")}` : label,
      };
    }),
    ...plan.activities.filter((activity) => activity.who === key && timesFor(activity.id, plan.schedule).length === 0).map((activity) => ({ id: activity.id, time: null, label: activity.label })),
  ];

  // The advice that goes with a part they have anything in. It stays while the note is on the plan, in the ready-made plan's words.
  const parts = new Set<HelperPart | null>([
    ...todos.map((todo) => (todo.key ? partOfTodo(todo.key) : null)),
    ...supplies.map((supply) => partOfSupply({ key: supply.key ?? "", group: supply.group })),
    ...times.map((row) => (row.key ? partOfTime(row.key) : null)),
  ]);
  const notes = (ready?.notes ?? []).flatMap((note) =>
    note.tell && parts.has(note.tell.part) && plan.notes.some((n) => n.key === note.key) ? [{ id: note.key, title: note.title, body: note.tell.body ?? note.body }] : [],
  );

  const has = todos.length + supplies.length + day.length > 0;
  const place = sheetPlace(plan, eventPlace);
  const mark = has
    ? markOf(
        JSON.stringify([
          [eventDate, startTime, place],
          todos.map((todo) => [todo.label, todo.due]),
          supplies.map((supply) => [supply.label, supply.note]),
          day.map((row) => [row.time, row.label]),
          notes.map((note) => note.body),
        ]),
      )
    : "";
  const whenOf = (todo: (typeof todos)[number]) => {
    if (!todo.due) return todo.timing ? timingLabel(todo.timing.daysBefore) : null;
    return todo.due === eventDate ? "On the day" : `By ${formatPlanDate(todo.due)}`;
  };
  return {
    has,
    mark,
    todos: todos.map((todo) => ({ id: todo.id, label: todo.label, when: whenOf(todo), done: todo.status === "done" })),
    supplies: supplies.map(({ id, label, note, got }) => ({ id, label, note, got })),
    day,
    notes,
  };
}

/**
 * Everyone but the viewer who has something on the plan, in the order of
 * `hosts` and then as they're named. Someone who was sent a part and has
 * nothing any more is here too, so a host can tell them.
 */
export function planHelpers(input: HelperInput, { me, hosts }: { me: PersonKey; hosts: PersonKey[] }): Helper[] {
  const { plan } = input;
  const ready = planFromStarter(plan.starter);
  // An event's page saved on a phone by an older app build has no such field.
  const handedOut = plan.handedOut ?? {};
  const named = new Set([...planPeople(plan), ...Object.keys(handedOut)]);
  const keys = [...hosts.filter((key) => named.has(key)), ...[...named].filter((key) => !hosts.includes(key))].filter((key) => key !== me);
  return keys.flatMap((key) => {
    const { has, mark, ...part } = partFor(key, input, ready);
    const sent = handedOut[key];
    // Named only for something guests were asked for, or something from the place.
    if (!has && !sent) return [];
    const allDone = part.todos.every((todo) => todo.done) && part.supplies.every((supply) => supply.got) && part.day.length === 0;
    return [{ key, ...part, allDone, sent: sent ? { on: sent.on, changed: sent.mark !== mark } : null }];
  });
}

/** What the plan keeps once a host has shared or copied someone's part. */
export function handOut(input: HelperInput, key: PersonKey, today: string): HandedOut {
  return { on: today, mark: partFor(key, input, planFromStarter(input.plan.starter)).mark };
}

/** "2 to do · 5 to get", or "All done". */
export function helperLine({ todos, supplies, day, allDone }: Helper): string {
  if (todos.length + supplies.length + day.length === 0) return "Nothing now";
  if (allDone) return "All done";
  const left = [
    [todos.filter((todo) => !todo.done).length, "to do"],
    [supplies.filter((supply) => !supply.got).length, "to get"],
    [day.length, "on the day"],
  ] as const;
  return left.flatMap(([count, what]) => (count > 0 ? [`${count} ${what}`] : [])).join(LIST_DOT);
}

/** The text a helper gets: what's left for them, with the event at the top. */
export function helperText(helper: Helper, { plan, eventPlace }: HelperInput, event: { title: string; when: string | null }): string {
  const todos = helper.todos.filter((todo) => !todo.done);
  const supplies = helper.supplies.filter((supply) => !supply.got);
  const place = sheetPlace(plan, eventPlace);
  const nothing = todos.length + supplies.length + helper.day.length === 0;
  const plain = supplies.filter((supply) => !supply.note);
  const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);
  const blocks = [
    [event.title, event.when, place && [place.name, ...place.address].join(", ")],
    isSurprise(plan.starter) ? ["It's a surprise, so please keep it a secret."] : [],
    nothing ? [helper.allDone && helper.todos.length + helper.supplies.length > 0 ? "Everything on your list is done. Thank you!" : "There's nothing on your list now."] : [],
    todos.length > 0 ? ["TO DO", ...todos.map((todo) => (todo.when ? `${todo.when}: ${todo.label}` : todo.label))] : [],
    supplies.length > 0
      ? ["TO GET", ...supplies.flatMap((supply) => (supply.note ? [`${supply.label}. ${sentence(supply.note)}`] : [])), plain.map((supply) => supply.label).join(LIST_DOT)]
      : [],
    helper.day.length > 0 ? ["ON THE DAY", ...helper.day.map((row) => (row.time ? `${row.time}: ${row.label}` : row.label))] : [],
    ...(nothing ? [] : helper.notes.map((note) => [note.title.toUpperCase(), note.body])),
  ];
  return blocks
    .map((block) => block.filter(Boolean).join("\n"))
    .filter(Boolean)
    .join("\n\n");
}
