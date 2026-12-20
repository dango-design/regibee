// Putting a ready-made plan on an event's plan (src/lib/event-planning.ts),
// and changing it later. What's in a baby shower's is in src/lib/shower-plan.ts,
// and what's in a birthday's is in src/lib/birthday-plan.ts. src/lib/ready-plans.ts
// says which kind of event gets which.
//
// Each thing a ready-made plan adds has a key of its own, like "food.cake",
// and the row keeps it. When a host changes a choice, such as 20 people to 30,
// the plan is made again and compared with the one from the choices before:
//
// - What the hosts changed stays as they left it, one field at a time. A row
//   they renamed keeps its name and still gets the new amount.
// - What they removed stays gone.
// - What the new choices don't need goes, unless someone has touched it: given
//   it to a person, ticked it, put a cost on it or asked guests for it.
//
// Only shared files here, so the browser, the server and tests can all use it.

import {
  newActivity,
  newSupply,
  newTime,
  newTodo,
  supplyGroups,
  type Activity,
  type EventPlan,
  type Headcount,
  type PlanStarterChoices,
  type ScheduleRow,
  type Supply,
  type SupplySource,
  type Todo,
  type TodoPriority,
} from "./event-planning.ts";
import type { EventTab } from "./event-tabs.ts";

export interface ReadySupply {
  key: string;
  group: string;
  label: string;
  quantity: number | null;
  perGuest: boolean;
  source: SupplySource | null;
  /** A rough guess at what all of it costs, in dollars. */
  estimate: number | null;
  note: string | null;
  askGuests: boolean;
}

export interface ReadyTodo {
  key: string;
  label: string;
  /** Below zero is after the party. */
  daysBefore: number;
  priority: TodoPriority;
  note: string | null;
  /** Keys of the supplies it covers. */
  supplies: string[];
}

/** An activity on the plan. What it's made from is a ReadyActivity, one of the ideas. */
export interface ReadyActivityRow {
  key: string;
  label: string;
  about: string | null;
  /** 0 for one that runs all party. */
  minutes: number;
  /** Keys of the supplies it needs. */
  supplies: string[];
}

export interface ReadyTime {
  key: string;
  /** Minutes after the party starts. */
  fromStart: number;
  label: string;
  supplies: string[];
  /** Keys of the activities that happen then. Their supplies come with them. */
  activities: string[];
  /** "end" for something that stays out until the party ends. */
  until: "end" | null;
}

export interface ReadyNote {
  key: string;
  title: string;
  body: string;
}

export interface ReadyPlan {
  theme: { name: string; colors: string[]; note: string };
  groups: string[];
  supplies: ReadySupply[];
  todos: ReadyTodo[];
  activities: ReadyActivityRow[];
  schedule: ReadyTime[];
  notes: ReadyNote[];
}

// ── What every kind of ready-made plan has ───────────────────

export type Option<T> = { value: T; label: string };

/** The choices every kind has. Each kind adds its own. */
export interface ReadyChoices {
  hours: number;
  /** "open" when gifts are opened at the party. */
  gifts: string;
  /** Activity ids. */
  activities: string[];
  favors: boolean;
  /** A theme's id. */
  theme: string;
}

/** One choice on the setup screen. `set` gives what it changes. */
export type ChoiceField<C> =
  | { look: "number"; label: string; value: number; min: number; max: number; set: (value: number) => Partial<C> }
  | {
      /** A row of chips, or one segmented control for a few short options. */
      look: "chips" | "segments";
      label: string;
      options: Option<string>[];
      value: string;
      set: (value: string) => Partial<C>;
      /** A checkbox under it, for an answer that brings up another question. */
      check?: { label: string; hint: string; on: boolean; set: (on: boolean) => Partial<C> };
    };

export interface ReadyTheme {
  id: string;
  /** An invitation scene's name, so the Theme part offers that scene (sceneForTheme). */
  name: string;
  /** The scene whose picture shows it (src/lib/event-scenes.ts), or null. */
  scene: string | null;
  colors: string[];
  /** The colors in words, for balloons and table covers. */
  shades: string;
  note: string;
  table: { label: string; estimate: number };
  wall: { label: string; estimate: number };
  cake: string;
}

export interface ActivityNeed {
  label: string;
  quantity: number | null;
  perGuest?: boolean;
  source?: SupplySource;
  estimate?: number;
}

export interface ReadyActivity {
  id: string;
  name: string;
  kind: "easy" | "game";
  /** 0 for one that runs all party. */
  minutes: number;
  about: string;
  /** Takes a pen for everyone. */
  pens?: boolean;
  /** Ends with a winner. */
  prize?: boolean;
  /** Only works while gifts are opened at the party. */
  withGifts?: boolean;
  needs: (people: number) => ActivityNeed[];
  todo?: { label: string; daysBefore: number; note?: string };
}

/** What a ready-made plan is filled in from, as far as the event knows. */
export interface ReadyStart {
  /** Guests coming or still to answer. 0 for none yet. */
  expected: number;
  /** Who's coming so far, children apart. */
  count?: Headcount;
  /** How long the party is, when it has an end time. */
  minutes: number | null;
  /** The invitation's scene. */
  scene: string | null;
  /** The event's title, which often says the age, like "Max Turns 30". */
  title?: string;
}

/**
 * A kind of event's ready-made plan: its choices and what they make. The
 * Planning tab and its setup screen work from this, so they know nothing about
 * showers or birthdays. These are written as methods so that a kind with
 * choices of its own still fits where any kind is taken.
 */
export interface ReadyPlanKind<C extends ReadyChoices = ReadyChoices> {
  /** The event's type, saved with its choices (EventPlan.starter). */
  id: string;
  /** The heading on the setup screen and the Overview's card. */
  title: string;
  favorsLabel: string;
  themes: ReadyTheme[];
  /** Every activity there is, for the ideas list and for reading a plan. */
  activities: ReadyActivity[];
  /** The activities that suit these choices, for the setup screen. */
  activitiesFor(choices: C): ReadyActivity[];
  start(from: ReadyStart): C;
  /** Saved choices, with anything missing or unknown set to the usual. Null when they aren't for this kind. */
  read(saved: PlanStarterChoices | null): C | null;
  store(choices: C): PlanStarterChoices;
  fields(choices: C): ChoiceField<C>[];
  /** The plan, and how many minutes its schedule runs past the end, or 0. */
  plan(choices: C): ReadyPlan & { over: number };
  /** "20 people · At home · Light bites · 3 hours" */
  line(choices: C): string;
  /** How many an activity's amounts are for. */
  players(choices: C): number;
  /** New choices when the count no longer fits the plan, and both counts in words. Null when it's close enough. */
  resize(choices: C, count: Headcount): { choices: C; coming: string; planned: string } | null;
}

/** The headings every kind sorts its supplies under. */
export const FOOD = "Food and drinks";
export const TABLEWARE = "Plates and cups";
export const SEATING = "Tables and chairs";
export const DECOR = "Decorations";
export const ACTIVITIES = "Activities";
export const DAY_BOX = "For the day";

export const labelOf = <T,>(options: Option<T>[], value: T) => options.find((o) => o.value === value)?.label ?? "";
/** `value` when it's one of the options, or `otherwise`. */
export const pickOption = <T,>(value: unknown, options: Option<T>[], otherwise: T): T => options.find((o) => o.value === value)?.value ?? otherwise;
export const dollars = (amount: number) => Math.max(1, Math.round(amount));
export const fives = (minutes: number) => Math.round(minutes / 5) * 5;
/** A count of people a plan can be made for. */
export const people = (count: number) => Math.min(Math.max(Math.round(count), 2), 200);

// ── To-dos Regibee knows about ───────────────────────────────
// Every kind uses the same key for the same to-do, so these work for all.

/** What the event has already. */
export interface ReadyFacts {
  date: boolean;
  place: boolean;
  guests: boolean;
  /** Someone was sent the invitation. */
  invited: boolean;
  /** A registry or a gift note. */
  gifts: boolean;
  /** The RSVP asks about allergies. */
  diet: boolean;
}

/** The to-dos that are done once the event has something, so nobody has to tick them. */
const DONE_BY: Record<string, keyof ReadyFacts> = {
  "todo.date": "date",
  "todo.place.home": "place",
  "todo.guests": "guests",
  "todo.invite": "invited",
  "todo.registry": "gifts",
  "todo.no-gifts": "gifts",
  "todo.diet": "diet",
};

export const isDoneAlready = (key: string | null, facts: ReadyFacts): boolean => key !== null && Object.hasOwn(DONE_BY, key) && facts[DONE_BY[key]];

/** Where on the event's page a to-do is done. */
export const TODO_TABS: Record<string, { tab: EventTab; label: string }> = {
  "todo.date": { tab: "overview", label: "Open Overview" },
  "todo.guests": { tab: "guests", label: "Open Guests" },
  "todo.invite": { tab: "guests", label: "Open Guests" },
  "todo.registry": { tab: "gifts", label: "Open Gifts" },
  "todo.no-gifts": { tab: "gifts", label: "Open Gifts" },
  "todo.diet": { tab: "settings", label: "Open Settings" },
  "todo.replies": { tab: "messages", label: "Open Messages" },
  "todo.count": { tab: "guests", label: "Open Guests" },
};

// ── One activity ─────────────────────────────────────────────

const ACTIVITY = "activity.";
export const activityKey = (id: string) => `${ACTIVITY}${id}`;

/** The idea an activity on the plan came from, or null for one a host wrote. */
export const ideaOf = (key: string | null): string | null => (key?.startsWith(ACTIVITY) ? key.slice(ACTIVITY.length) : null);

/** An idea as a row for the plan. `supplies` is the keys of what it needs. */
export const activityRow = (activity: ReadyActivity, supplies: string[]): ReadyActivityRow => ({
  key: activityKey(activity.id),
  label: activity.name,
  about: activity.about,
  minutes: activity.minutes,
  supplies,
});

/**
 * A time for one activity. Its supplies come with the activity, so the time
 * doesn't name them. One that runs all party is put out as guests arrive and
 * stays out until the end.
 */
export const activityTime = (activity: ReadyActivity, fromStart: number): ReadyTime => ({
  key: `time.activity.${activity.id}`,
  fromStart: activity.minutes === 0 ? 0 : fromStart,
  label: activity.name,
  supplies: [],
  activities: [activityKey(activity.id)],
  until: activity.minutes === 0 ? "end" : null,
});

/** One activity on its own, for a plan that wasn't made from choices. */
export function activityPlan(activity: ReadyActivity | undefined, count: number, startsAt: number): ReadyPlan {
  const none: ReadyPlan = { theme: { name: "", colors: [], note: "" }, groups: [], supplies: [], todos: [], activities: [], schedule: [], notes: [] };
  if (!activity) return none;
  const { id } = activity;
  const supplies = activity.needs(people(count)).map((need, i) => ({
    key: `activity.${id}.${i + 1}`,
    group: ACTIVITIES,
    label: need.label,
    quantity: need.quantity,
    perGuest: false,
    source: need.source ?? ("buy" as const),
    estimate: need.estimate === undefined ? null : dollars(need.estimate),
    note: `For ${activity.name}`,
    askGuests: false,
  }));
  const keys = supplies.map((s) => s.key);
  return {
    ...none,
    groups: supplies.length > 0 ? [ACTIVITIES] : [],
    supplies,
    // Some take nothing, like Simon Says.
    todos:
      keys.length > 0
        ? [{ key: `todo.activity.${id}`, label: `Get what "${activity.name}" needs`, daysBefore: 12, priority: "medium", note: activity.todo ? `${activity.todo.label}.` : null, supplies: keys }]
        : activity.todo
          ? [{ key: `todo.activity.${id}`, label: activity.todo.label, daysBefore: activity.todo.daysBefore, priority: "medium", note: activity.todo.note ?? null, supplies: [] }]
          : [],
    activities: [activityRow(activity, keys)],
    schedule: [activityTime(activity, startsAt)],
  };
}

/** The ideas a plan has already. */
export function activitiesOn(plan: Pick<EventPlan, "activities">): string[] {
  return plan.activities.map((a) => ideaOf(a.key)).filter((id): id is string => id !== null);
}

// ── Putting it on the event's plan ───────────────────────────

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Rows changed from `before` to `next`. `fields` says what the ready-made plan
 * sets on a row, and `touched` whether a host did something to it since.
 */
function mergeRows<Row extends { id: string; key: string | null }, Ready extends { key: string }>(
  rows: Row[],
  next: Ready[],
  before: Ready[],
  {
    fields,
    fieldsBefore,
    touched,
    frozen = () => false,
    make,
  }: {
    fields: (ready: Ready) => Partial<Row>;
    fieldsBefore: (ready: Ready) => Partial<Row>;
    touched: (row: Row) => boolean;
    /** A row to leave exactly as it is. */
    frozen?: (row: Row) => boolean;
    make: (ready: Ready) => Row;
  },
): Row[] {
  const was = new Map(before.map((ready) => [ready.key, ready]));
  const will = new Map(next.map((ready) => [ready.key, ready]));
  const have = new Set(rows.map((row) => row.key));
  const kept: Row[] = [];
  for (const row of rows) {
    const old = row.key === null ? undefined : was.get(row.key);
    if (!old || frozen(row)) {
      kept.push(row);
      continue;
    }
    const set = fieldsBefore(old);
    const names = Object.keys(set) as (keyof Row)[];
    const now = will.get(old.key);
    if (!now) {
      if (touched(row) || names.some((name) => !same(row[name], set[name]))) kept.push(row);
      continue;
    }
    const to = fields(now);
    const changed = { ...row };
    for (const name of names) if (same(row[name], set[name])) changed[name] = to[name] as Row[keyof Row];
    kept.push(changed);
  }
  // One that was there before and isn't now was removed by a host.
  const added = next.filter((ready) => !have.has(ready.key) && !was.has(ready.key)).map(make);
  return [...kept, ...added];
}

/**
 * `plan` with the ready-made plan `next` on it. `before` is the one it has
 * now, made from the choices it had, or null for a plan without one.
 */
export function withReadyPlan(
  plan: EventPlan,
  next: ReadyPlan,
  before: ReadyPlan | null,
  { newId, today, starter }: { newId: () => string; today: string; starter: PlanStarterChoices | null },
): EventPlan {
  const old: ReadyPlan = before ?? { theme: { name: "", colors: [], note: "" }, groups: [], supplies: [], todos: [], activities: [], schedule: [], notes: [] };

  const supplyFields = ({ key: _key, ...fields }: ReadySupply): Partial<Supply> => fields;
  const supplies = mergeRows<Supply, ReadySupply>(plan.supplies, next.supplies, old.supplies, {
    fields: supplyFields,
    fieldsBefore: supplyFields,
    touched: (s) => s.who !== null || s.got || s.cost !== null,
    // Guests see its row on the sign-up sheet, and may have taken it. The row's
    // id reaches the page a moment after the save, so don't wait for it here.
    frozen: (s) => s.askGuests,
    make: (ready) => ({ ...newSupply(ready.group, ready.label, newId()), ...ready }),
  });

  // A supply's id by its key, now and before. A link to one that's gone is dropped.
  const idsIn = (list: Pick<Supply, "id" | "key">[]) => new Map(list.filter((s) => s.key !== null).map((s) => [s.key!, s.id]));
  const idsNow = idsIn(supplies);
  const idsThen = idsIn(plan.supplies);
  const links = (keys: string[], ids: Map<string, string>) => keys.map((key) => ids.get(key)).filter((id): id is string => id !== undefined);
  const still = new Set(plan.supplies.map((s) => s.id));
  const tidy = <T extends { supplyIds: string[] }>(row: T): T => ({ ...row, supplyIds: row.supplyIds.filter((id) => still.has(id)) });

  // The day it went on the plan stays, so dates don't move when a choice changes.
  const since = new Map(plan.todos.filter((t) => t.key !== null && t.timing).map((t) => [t.key!, t.timing!.since]));
  const todoFields = (ids: Map<string, string>) => (ready: ReadyTodo): Partial<Todo> => ({
    label: ready.label,
    timing: { daysBefore: ready.daysBefore, since: since.get(ready.key) ?? today },
    priority: ready.priority,
    note: ready.note,
    supplyIds: links(ready.supplies, ids),
  });
  const todos = mergeRows<Todo, ReadyTodo>(plan.todos.map(tidy), next.todos, old.todos, {
    fields: todoFields(idsNow),
    fieldsBefore: todoFields(idsThen),
    touched: (t) => t.who.length > 0 || t.askGuests || t.status !== "todo",
    frozen: (t) => t.askGuests,
    make: (ready) => ({ ...newTodo(ready.label, newId()), ...todoFields(idsNow)(ready), key: ready.key }),
  });

  const activityFields = (ids: Map<string, string>) => (ready: ReadyActivityRow): Partial<Activity> => ({
    label: ready.label,
    about: ready.about,
    minutes: ready.minutes,
    supplyIds: links(ready.supplies, ids),
  });
  const activities = mergeRows<Activity, ReadyActivityRow>(plan.activities.map(tidy), next.activities, old.activities, {
    fields: activityFields(idsNow),
    fieldsBefore: activityFields(idsThen),
    touched: (a) => a.who !== null,
    make: (ready) => ({ ...newActivity(ready.label, newId()), ...activityFields(idsNow)(ready), key: ready.key }),
  });

  const activityIdsNow = idsIn(activities);
  const activityIdsThen = idsIn(plan.activities);
  const timeFields = (ids: Map<string, string>, activityIds: Map<string, string>) => (ready: ReadyTime): Partial<ScheduleRow> => ({
    label: ready.label,
    fromStart: ready.fromStart,
    until: ready.until,
    supplyIds: links(ready.supplies, ids),
    activityIds: links(ready.activities, activityIds),
  });
  const activityStill = new Set(plan.activities.map((a) => a.id));
  const times = plan.schedule.map(tidy).map((r) => ({ ...r, activityIds: r.activityIds.filter((id) => activityStill.has(id)) }));
  const schedule = mergeRows<ScheduleRow, ReadyTime>(times, next.schedule, old.schedule, {
    fields: timeFields(idsNow, activityIdsNow),
    fieldsBefore: timeFields(idsThen, activityIdsThen),
    touched: (r) => r.who !== null,
    make: (ready) => ({ ...newTime("00:00", ready.label, newId()), ...timeFields(idsNow, activityIdsNow)(ready), key: ready.key }),
  });

  const notes = mergeRows(plan.notes, next.notes, old.notes, {
    fields: ({ title, body }) => ({ title, body }),
    fieldsBefore: ({ title, body }) => ({ title, body }),
    touched: (n) => n.onSheet,
    make: (ready) => ({ id: newId(), onSheet: false, ...ready }),
  });

  // Headings the old plan added go once nothing is under them.
  const used = new Set(supplies.map((s) => s.group));
  const groups = supplyGroups({ groups: [...plan.groups, ...next.groups], supplies }).filter(
    (group) => used.has(group) || (plan.groups.includes(group) && !old.groups.includes(group)),
  );

  // A theme the hosts wrote themselves stays.
  const { theme } = plan;
  const ours = theme.name === old.theme.name;
  return {
    ...plan,
    theme: {
      ...theme,
      name: ours ? next.theme.name : theme.name,
      colors: ours && same(theme.colors, old.theme.colors) ? next.theme.colors : theme.colors,
      note: ours && theme.note === old.theme.note ? next.theme.note : theme.note,
    },
    groups,
    supplies,
    todos,
    activities,
    schedule,
    notes,
    starter,
  };
}
