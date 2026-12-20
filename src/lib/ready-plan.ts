// Putting a ready-made plan on an event's plan (src/lib/event-planning.ts),
// and changing it later. What's in a baby shower's is in src/lib/shower-plan.ts.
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
  newSupply,
  newTime,
  newTodo,
  supplyGroups,
  type EventPlan,
  type PlanStarterChoices,
  type ScheduleRow,
  type Supply,
  type SupplySource,
  type Todo,
  type TodoPriority,
} from "./event-planning.ts";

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

export interface ReadyTime {
  key: string;
  /** Minutes after the party starts. */
  fromStart: number;
  label: string;
  supplies: string[];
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
  schedule: ReadyTime[];
  notes: ReadyNote[];
}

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
  const old: ReadyPlan = before ?? { theme: { name: "", colors: [], note: "" }, groups: [], supplies: [], todos: [], schedule: [], notes: [] };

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
  const idsIn = (list: Supply[]) => new Map(list.filter((s) => s.key !== null).map((s) => [s.key!, s.id]));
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

  const timeFields = (ids: Map<string, string>) => (ready: ReadyTime): Partial<ScheduleRow> => ({
    label: ready.label,
    fromStart: ready.fromStart,
    supplyIds: links(ready.supplies, ids),
  });
  const schedule = mergeRows<ScheduleRow, ReadyTime>(plan.schedule.map(tidy), next.schedule, old.schedule, {
    fields: timeFields(idsNow),
    fieldsBefore: timeFields(idsThen),
    touched: (r) => r.who !== null,
    make: (ready) => ({ ...newTime("00:00", ready.label, newId()), ...timeFields(idsNow)(ready), key: ready.key }),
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
    schedule,
    notes,
    starter,
  };
}
