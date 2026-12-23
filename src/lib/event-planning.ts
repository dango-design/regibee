// The hosts' Planning tab on an event: the theme, the places being considered,
// to-dos, supplies, games and activities, the day's schedule, a map of the
// place, rental quotes and costs. Only the event's hosts ever see any of it.
// What the map does is in src/lib/event-planning-map.ts.
//
// To-dos and supplies are separate lists that link to each other. A supply is
// a thing the party needs, and it's needed or got. A to-do is work someone
// does, and it has a status. One to-do can cover several supplies ("Buy what
// the games need"), and one supply can have several to-dos ("Pick up the
// heaters", "Take the heaters back").
//
// An activity is a game or anything else guests do. It names the supplies it
// needs. A time on the schedule names the activities and supplies it uses, so
// nothing is written down twice.
//
// The plan is saved one row per thing (event_plan_rows): a to-do, a supply, a
// time, an activity, a place, a rental company, a cost, a note, a picture, or an
// area of the map or a thing on it. So two hosts
// changing different things don't undo each other. The page works out what
// changed (planChanges) and the server cleans and saves only that
// (src/lib/event-planning-server.ts).
//
// A ready-made plan fills all of it in at once (src/lib/ready-plans.ts). Its
// to-dos and times are counted from the party's date and start, and worked out
// when the plan is shown (planOnDay), so they move when the party does.
//
// This file has no imports, so the browser, the server and tests can all use it.

// ── People ───────────────────────────────────────────────────

/**
 * Who has something, or who paid: a host ("host:<account id>"), a guest
 * ("guest:<guest id>"), or a name someone typed. The page gets a name for
 * each host and guest key (EventPlanPage.people).
 */
export type PersonKey = string;

export const hostKey = (userId: string): PersonKey => `host:${userId}`;
export const guestKey = (guestId: string): PersonKey => `guest:${guestId}`;

/** A host's or a guest's key, not a typed name. */
export function isAccountKey(key: string): boolean {
  return /^(host|guest):/.test(key);
}

/** A host's or a guest's first name. What someone typed stays whole, since it may name two people, or "The Smiths". */
export function shortName(key: PersonKey, name: string): string {
  return isAccountKey(key) ? name.split(" ")[0] : name;
}

// ── Supplies ─────────────────────────────────────────────────

/** Where a supply comes from. "place" is set by picking a place that has it. */
export type SupplySource = "have" | "borrow" | "buy" | "rent" | "place";

export const SUPPLY_SOURCES: { value: Exclude<SupplySource, "place">; label: string }[] = [
  { value: "have", label: "Have it" },
  { value: "borrow", label: "Borrow" },
  { value: "buy", label: "Buy" },
  { value: "rent", label: "Rent" },
];

export function sourceLabel(source: SupplySource | null): string | null {
  if (source === "place") return "Comes with the place";
  return SUPPLY_SOURCES.find((s) => s.value === source)?.label ?? null;
}

/** A thing the party needs. */
export interface Supply {
  id: string;
  /** The heading it sits under, like "Games". */
  group: string;
  label: string;
  /** How many, or null when it isn't counted, like "Cake". */
  quantity: number | null;
  /** One for each person coming, like chairs. The row then says when there are too few. */
  perGuest: boolean;
  source: SupplySource | null;
  /** Who is bringing it. */
  who: PersonKey | null;
  got: boolean;
  /** In dollars. Regibee only adds these up. */
  cost: number | null;
  /** A rough guess at the cost, from a ready-made plan. It's never split, and `cost` replaces it. */
  estimate: number | null;
  paidBy: PersonKey | null;
  note: string | null;
  /** It's on the sign-up sheet too, where guests can take it. */
  askGuests: boolean;
  /** Its row on the sign-up sheet. The server sets this, never the page. */
  signupItemId: string | null;
  /** The ready-made plan's name for it (src/lib/ready-plan.ts), or null for one a host added. */
  key: string | null;
}

export function newSupply(group: string, label: string, id: string): Supply {
  return {
    id,
    group,
    label,
    quantity: null,
    perGuest: false,
    source: null,
    who: null,
    got: false,
    cost: null,
    estimate: null,
    paidBy: null,
    note: null,
    askGuests: false,
    signupItemId: null,
    key: null,
  };
}

// ── To-dos ───────────────────────────────────────────────────

export type TodoStatus = "todo" | "doing" | "done";
export type TodoPriority = "high" | "medium" | "low";

export const TODO_STATUSES: { value: TodoStatus; label: string }[] = [
  { value: "todo", label: "Not started" },
  { value: "doing", label: "In progress" },
  { value: "done", label: "Done" },
];

export const TODO_PRIORITIES: { value: TodoPriority; label: string }[] = [
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

/** A due date that follows the party's date. */
export interface TodoTiming {
  /** Days before the party. Below zero is after it. */
  daysBefore: number;
  /** YYYY-MM-DD, the day it went on the plan. A party that's soon squeezes the dates in after it. */
  since: string;
}

/** Work someone does before the day. */
export interface Todo {
  id: string;
  label: string;
  /** The people doing it. Empty while nobody is. */
  who: PersonKey[];
  /** YYYY-MM-DD. With `timing`, it's worked out from the party's date (planOnDay). */
  due: string | null;
  /** When it's due, counted from the party. Null once a host picks a date of their own. */
  timing: TodoTiming | null;
  status: TodoStatus;
  priority: TodoPriority;
  note: string | null;
  /** The supplies this covers. */
  supplyIds: string[];
  /** It's on the sign-up sheet, where guests can offer to help. */
  askGuests: boolean;
  /** How many guests it asks for. */
  needed: number;
  /** Its row on the sign-up sheet. The server sets this, never the page. */
  signupItemId: string | null;
  /** The ready-made plan's name for it, or null for one a host added. */
  key: string | null;
}

export function newTodo(label: string, id: string): Todo {
  return {
    id,
    label,
    who: [],
    due: null,
    timing: null,
    status: "todo",
    priority: "medium",
    note: null,
    supplyIds: [],
    askGuests: false,
    needed: 1,
    signupItemId: null,
    key: null,
  };
}

const PRIORITY_ORDER: Record<TodoPriority, number> = { high: 0, medium: 1, low: 2 };

/** Open to-dos first: by priority, then by date. Done ones last. */
export function sortTodos<T extends Pick<Todo, "status" | "priority" | "due">>(todos: T[]): T[] {
  return [...todos].sort(
    (a, b) =>
      Number(a.status === "done") - Number(b.status === "done") ||
      PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
      (a.due ?? "9999-99-99").localeCompare(b.due ?? "9999-99-99"),
  );
}

/** The to-dos still open for a supply. */
export function openTodosFor(supplyId: string, todos: Todo[]): Todo[] {
  return sortTodos(todos.filter((t) => t.status !== "done" && t.supplyIds.includes(supplyId)));
}

/**
 * Who a supply is down to: whoever brings it, or whoever has an open to-do
 * for it. So chairs nobody brings aren't left over while Ana books them.
 */
export function suppliedBy(supply: Pick<Supply, "id" | "who">, todos: Todo[]): PersonKey[] {
  if (supply.who) return [supply.who];
  return [...new Set(openTodosFor(supply.id, todos).flatMap((todo) => todo.who))];
}

/** A supply still to get that's down to nobody. Guests asked for it count once enough have signed up. */
export function supplyNeedsSomeone(supply: Supply, todos: Todo[], signup: PlanSignupRow | undefined): boolean {
  if (supply.got || supply.source === "place") return false;
  return signup ? signup.names.length < signup.needed : suppliedBy(supply, todos).length === 0;
}

/** An open to-do nobody is doing. */
export function todoNeedsSomeone(todo: Todo, signup: PlanSignupRow | undefined): boolean {
  if (todo.status === "done") return false;
  return signup ? signup.names.length < signup.needed : todo.who.length === 0;
}

export interface TodoGroup<T> {
  id: "late" | "week" | "next" | "later" | "after" | "none" | "done";
  label: string;
  todos: T[];
}

/** The to-dos by when they're due: what's late first, then this week's. Done ones last. */
export function todosByWhen<T extends Pick<Todo, "status" | "priority" | "due">>(todos: T[], today: string, eventDate: string | null): TodoGroup<T>[] {
  const groups: TodoGroup<T>[] = [
    { id: "late", label: "Past due", todos: [] },
    { id: "week", label: "This week", todos: [] },
    { id: "next", label: "Next week", todos: [] },
    { id: "later", label: "Later", todos: [] },
    { id: "after", label: "After the party", todos: [] },
    { id: "none", label: "No date", todos: [] },
    { id: "done", label: "Done", todos: [] },
  ];
  const into = (todo: T): TodoGroup<T>["id"] => {
    if (todo.status === "done") return "done";
    if (!todo.due) return "none";
    if (todo.due < today) return "late";
    if (eventDate && todo.due > eventDate) return "after";
    if (todo.due < daysAfter(today, 7)) return "week";
    return todo.due < daysAfter(today, 14) ? "next" : "later";
  };
  for (const todo of todos) groups.find((group) => group.id === into(todo))!.todos.push(todo);
  for (const group of groups) group.todos = sortByDue(group.todos);
  return groups.filter((group) => group.todos.length > 0);
}

/** By date, then priority. Ones with no date last. */
export function sortByDue<T extends Pick<Todo, "priority" | "due">>(todos: T[]): T[] {
  return [...todos].sort(
    (a, b) => (a.due ?? "9999-99-99").localeCompare(b.due ?? "9999-99-99") || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority],
  );
}

// ── The schedule ─────────────────────────────────────────────

/** One line of the day's schedule. */
export interface ScheduleRow {
  id: string;
  /** HH:MM, on a 24-hour clock. With `fromStart`, it's worked out from the party's start (planOnDay). */
  time: string;
  /** Minutes after the party starts, below zero for before it. Null once a host picks a time of their own. */
  fromStart: number | null;
  label: string;
  /** Who runs it. */
  who: PersonKey | null;
  /** The supplies it uses. An activity's own come through the activity (suppliesAt). */
  supplyIds: string[];
  /** The games and activities that happen then. */
  activityIds: string[];
  /**
   * When something that stays out is put away: "end" for when the party ends,
   * or HH:MM. Null for anything that isn't left out.
   */
  until: string | null;
  /** The area of the map it happens in. */
  areaId: string | null;
  /** The ready-made plan's name for it, or null for one a host added. */
  key: string | null;
}

/** A line of the schedule a host is adding. */
export function newTime(time: string, label: string, id: string): ScheduleRow {
  return { id, time, fromStart: null, label, who: null, supplyIds: [], activityIds: [], until: null, areaId: null, key: null };
}

// ── The map ──────────────────────────────────────────────────

/** How wide and how tall the map is, in its own units. They're about a foot, but the page never says so: nothing here is measured. */
export const MAP_SIZE = { w: 48, h: 32 };

export type AreaKind = "in" | "out" | "paved";

export const AREA_KINDS: { value: AreaKind; label: string }[] = [
  { value: "in", label: "Indoors" },
  { value: "out", label: "Outdoors" },
  { value: "paved", label: "Paved" },
];

/** A room, a yard or a driveway, as a rectangle on the map. */
export interface MapArea {
  id: string;
  name: string;
  kind: AreaKind;
  x: number;
  y: number;
  w: number;
  h: number;
}

export type MapTurn = 0 | 90 | 180 | 270;

/** How a group of chairs stands: in a row, around a table, or stacked up. */
export type ChairSet = "row" | "table" | "stack";

/** Where a thing is from one time on, until its next stop. */
export interface MapStop {
  /** A time on the schedule, by id. Null is from before the first one. */
  at: string | null;
  /** Its middle. */
  x: number;
  y: number;
  turn: MapTurn;
  /** For chairs. */
  set: ChairSet | null;
  /** It's put away from this time on. */
  away: boolean;
}

/** Something on the map: one or more of a supply, or a spot with a name of its own, like "Gift table". */
export interface MapThing {
  id: string;
  /** The supply it shows. Its name comes from there. */
  supplyId: string | null;
  /** Its name when it isn't a supply. */
  label: string;
  /** How many of the supply are here, or null for all of them. */
  count: number | null;
  /** In the schedule's order. */
  stops: MapStop[];
}

/**
 * The plan with the map's links to things that are gone taken out. A thing
 * goes with its supply. A stop goes with its time, and the thing stays where
 * it was before. One that was only brought out at that time is out all day.
 */
export function tidyMap(plan: EventPlan): EventPlan {
  const supplies = new Set(plan.supplies.map((s) => s.id));
  const times = new Set(plan.schedule.map((r) => r.id));
  const areas = new Set(plan.areas.map((a) => a.id));
  const things = plan.things
    .filter((thing) => thing.supplyId === null || supplies.has(thing.supplyId))
    .map((thing) => {
      const stops = thing.stops.filter((stop) => stop.at === null || times.has(stop.at));
      if (stops.length === thing.stops.length) return thing;
      const first = thing.stops.find((stop) => !stop.away);
      return { ...thing, stops: stops.some((stop) => !stop.away) || !first ? stops : [{ ...first, at: null }, ...stops] };
    });
  const schedule = plan.schedule.map((row) => (row.areaId !== null && !areas.has(row.areaId) ? { ...row, areaId: null } : row));
  return { ...plan, things, schedule };
}

// ── Games and activities ─────────────────────────────────────

/** A game, or anything else guests do at the party. */
export interface Activity {
  id: string;
  label: string;
  /** How it works. */
  about: string | null;
  /** How long it takes. 0 runs all party, and null isn't set. */
  minutes: number | null;
  /** Who runs it. */
  who: PersonKey | null;
  /** The supplies it needs. */
  supplyIds: string[];
  /** The ready-made plan's name for it, or null for one a host added. */
  key: string | null;
}

export function newActivity(label: string, id: string): Activity {
  return { id, label, about: null, minutes: null, who: null, supplyIds: [], key: null };
}

/** The supplies' heading for what activities need, when a host adds one from an activity. */
export const ACTIVITY_GROUP = "Activities";

/** "15 min", "1 hr 30 min", "All party", or null when it isn't set. */
export function lengthLabel(minutes: number | null): string | null {
  if (minutes === null) return null;
  if (minutes === 0) return "All party";
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  return [hours > 0 && `${hours} hr`, rest > 0 && `${rest} min`].filter(Boolean).join(" ");
}

/** The activities that happen at a time, in its own order. */
export function activitiesAt(row: Pick<ScheduleRow, "activityIds">, plan: Pick<EventPlan, "activities">): Activity[] {
  return row.activityIds.map((id) => plan.activities.find((a) => a.id === id)).filter((a): a is Activity => a !== undefined);
}

/** Everything a time uses: its own supplies and its activities', each once. */
export function suppliesAt(row: Pick<ScheduleRow, "activityIds" | "supplyIds">, plan: Pick<EventPlan, "activities" | "supplies">): Supply[] {
  const used = new Set([...row.supplyIds, ...activitiesAt(row, plan).flatMap((a) => a.supplyIds)]);
  return plan.supplies.filter((s) => used.has(s.id));
}

/** Who runs a time: the person on it, or whoever runs its one activity. */
export function runsTime(row: Pick<ScheduleRow, "who" | "activityIds">, plan: Pick<EventPlan, "activities">): PersonKey | null {
  const doing = activitiesAt(row, plan);
  return row.who ?? (doing.length === 1 ? doing[0].who : null);
}

/** The times an activity is on the schedule, earliest first. */
export function timesFor(activityId: string, schedule: ScheduleRow[]): ScheduleRow[] {
  return sortSchedule(schedule.filter((row) => row.activityIds.includes(activityId)));
}

/** The plan with changes to one activity. A time named after it follows its name, and whether it runs all party. */
export function withActivity(plan: EventPlan, id: string, change: Partial<Activity>): EventPlan {
  const before = plan.activities.find((a) => a.id === id);
  if (!before) return plan;
  const { label, minutes } = change;
  const schedule = plan.schedule.map((row) => {
    if (!row.activityIds.includes(id) || row.label !== before.label) return row;
    const named = label === undefined ? row : { ...row, label };
    if (minutes === undefined || row.activityIds.length > 1) return named;
    // One that now runs all party stays out until the end, and one that doesn't any more isn't left out.
    return minutes === 0 ? { ...named, until: row.until ?? "end" } : before.minutes === 0 ? { ...named, until: null } : named;
  });
  return { ...plan, activities: plan.activities.map((a) => (a.id === id ? { ...a, ...change } : a)), schedule };
}

/**
 * What goes from the plan along with an activity: the times that are only for
 * it, and the supplies nothing else uses and nobody has touched.
 */
export function goesWithActivity(plan: EventPlan, id: string): { times: string[]; supplies: string[] } {
  const activity = plan.activities.find((a) => a.id === id);
  if (!activity) return { times: [], supplies: [] };
  const times = plan.schedule.filter((row) => row.activityIds.includes(id) && row.activityIds.length === 1 && row.supplyIds.length === 0 && row.label === activity.label).map((row) => row.id);
  const elsewhere = new Set([
    ...plan.activities.filter((a) => a.id !== id).flatMap((a) => a.supplyIds),
    ...plan.schedule.flatMap((row) => row.supplyIds),
    ...plan.venues.flatMap((v) => v.comesWith),
  ]);
  const untouched = (s: Supply) => s.who === null && !s.got && s.cost === null && !s.askGuests;
  const supplies = plan.supplies.filter((s) => activity.supplyIds.includes(s.id) && !elsewhere.has(s.id) && untouched(s)).map((s) => s.id);
  return { times, supplies };
}

/** The plan without an activity, and without what goes with it. */
export function withoutActivity(plan: EventPlan, id: string): EventPlan {
  const { times, supplies } = goesWithActivity(plan, id);
  return {
    ...plan,
    activities: plan.activities.filter((a) => a.id !== id),
    supplies: plan.supplies.filter((s) => !supplies.includes(s.id)),
    schedule: plan.schedule.filter((row) => !times.includes(row.id)).map((row) => ({ ...row, activityIds: row.activityIds.filter((a) => a !== id) })),
  };
}

/** A time for one activity, named after it. One that runs all party stays out until the end. */
export function timeForActivity(activity: Pick<Activity, "id" | "label" | "minutes">, time: string, id: string): ScheduleRow {
  return { ...newTime(time, activity.label, id), activityIds: [activity.id], until: activity.minutes === 0 ? "end" : null };
}

/** Everyone who has something on the plan, in no special order. */
export function planPeople(plan: Pick<EventPlan, "todos" | "supplies" | "schedule" | "activities">): PersonKey[] {
  const named = [...plan.todos.flatMap((t) => t.who), ...[...plan.supplies, ...plan.schedule, ...plan.activities].map((row) => row.who)];
  return [...new Set(named.filter((key): key is string => key !== null))];
}

// ── Theme, places and rental quotes ──────────────────────────

export interface ThemePicture {
  id: string;
  /** The picture's address, or null for a link with no picture. */
  src: string | null;
  caption: string;
  link: string | null;
}

export interface PlanTheme {
  name: string;
  /** Hex colors. */
  colors: string[];
  note: string;
  pictures: ThemePicture[];
}

/** A place the hosts are considering. */
export interface VenueOption {
  id: string;
  name: string;
  /** Its street address, for the invitation once it's picked. */
  address: string;
  link: string | null;
  /** About how many people it fits. */
  fits: number | null;
  cost: number | null;
  paidBy: PersonKey | null;
  details: string;
  /** The supplies it already has, by id: picking it covers them. */
  comesWith: string[];
}

export type VenueFit = "roomy" | "tight" | "small";

/** Whether a place fits the people coming, and everyone still to reply. */
export function venueFit(fits: number | null, count: Headcount): VenueFit | null {
  if (fits === null) return null;
  if (fits < count.coming) return "small";
  return fits < count.coming + count.waiting ? "tight" : "roomy";
}

/** The plan with this place picked: its supplies are covered, and the last place's are needed again. */
export function withPlace(plan: EventPlan, venue: VenueOption | null): EventPlan {
  const before = plan.venues.find((v) => v.id === plan.pickedVenue);
  const covered = venue?.comesWith ?? [];
  const freed = (before?.comesWith ?? []).filter((id) => !covered.includes(id));
  return {
    ...plan,
    pickedVenue: venue?.id ?? null,
    supplies: plan.supplies.map((s) =>
      covered.includes(s.id)
        ? { ...s, source: "place", got: true }
        : freed.includes(s.id) && s.source === "place"
          ? { ...s, source: "rent", got: false }
          : s,
    ),
  };
}

const oneLine = (text: string | null) => (text ?? "").replace(/\s+/g, " ").trim();

/** Whether the invitation already shows this place: its name, and its address when it has one. */
export function isOnInvitation(venue: Pick<VenueOption, "name" | "address">, place: { name: string | null; address: string | null }): boolean {
  if (oneLine(venue.name) !== oneLine(place.name)) return false;
  return venue.address === "" || oneLine(venue.address) === oneLine(place.address);
}

/** A rental company's prices. */
export interface RentalQuote {
  id: string;
  name: string;
  link: string | null;
  /** The price of one, by supply id. */
  prices: Record<string, number>;
  delivery: number | null;
}

/** What a quote comes to for these supplies, and how many of them it has no price for. */
export function quoteTotal(quote: RentalQuote, supplies: Supply[]): { total: number; missing: number } {
  let total = quote.delivery ?? 0;
  let missing = 0;
  for (const supply of supplies) {
    const price = quote.prices[supply.id];
    if (price === undefined) missing += 1;
    else total += price * (supply.quantity ?? 1);
  }
  return { total, missing };
}

/** The supplies a quote can price: rented ones a picked place doesn't cover. */
export function rentedSupplies(supplies: Supply[]): Supply[] {
  return supplies.filter((s) => s.source === "rent");
}

export interface OtherCost {
  id: string;
  label: string;
  amount: number;
  paidBy: PersonKey | null;
}

export interface PlanNote {
  id: string;
  title: string;
  body: string;
  /** A host put it on the day-of sheet (src/lib/event-planning-sheet.ts). */
  onSheet: boolean;
  /** The ready-made plan's name for it, or null for one a host added. */
  key: string | null;
}

export interface EventPlan {
  theme: PlanTheme;
  venues: VenueOption[];
  pickedVenue: string | null;
  todos: Todo[];
  supplies: Supply[];
  activities: Activity[];
  schedule: ScheduleRow[];
  /** The map's areas, the ones drawn on top last. */
  areas: MapArea[];
  things: MapThing[];
  quotes: RentalQuote[];
  pickedQuote: string | null;
  quotePaidBy: PersonKey | null;
  otherCosts: OtherCost[];
  notes: PlanNote[];
  /** The supplies' headings, in order. One with no supplies yet is only here. */
  groups: string[];
  /** Who splits the costs. Null is every host. */
  splitBetween: PersonKey[] | null;
  /** What a host chose for the ready-made plan (src/lib/ready-plans.ts), or null when they didn't use one. */
  starter: PlanStarterChoices | null;
  /** Who a host has sent their part of the plan to (src/lib/event-planning-helper.ts). */
  handedOut: Record<PersonKey, HandedOut>;
}

/** The last time a host sent someone their part. */
export interface HandedOut {
  /** YYYY-MM-DD. */
  on: string;
  /** A short mark of what it covered, to tell whether it has changed since. */
  mark: string;
}

/** Saved as it's sent, as long as it's small and flat. The ready-made plan's own file reads it. */
export type PlanStarterChoices = Record<string, string | number | boolean | string[]>;

export function emptyPlan(): EventPlan {
  return {
    theme: { name: "", colors: [], note: "", pictures: [] },
    venues: [],
    pickedVenue: null,
    todos: [],
    supplies: [],
    activities: [],
    schedule: [],
    areas: [],
    things: [],
    quotes: [],
    pickedQuote: null,
    quotePaidBy: null,
    otherCosts: [],
    notes: [],
    groups: [],
    splitBetween: null,
    starter: null,
    handedOut: {},
  };
}

/** Nothing is on the plan yet. */
export function isEmptyPlan(plan: EventPlan): boolean {
  return planRows(plan).length === 0 && !plan.starter && !plan.theme.name && plan.groups.length === 0;
}

/**
 * A host saved something on the plan, so hiding the Planning tab keeps
 * something. isEmptyPlan leaves out what doesn't stop the ready-made plan
 * from being offered: the theme's colors and note, and who pays.
 */
export function isAnythingPlanned(plan: EventPlan): boolean {
  return !isEmptyPlan(plan) || plan.theme.colors.length > 0 || Boolean(plan.theme.note) || plan.quotePaidBy !== null || plan.splitBetween !== null;
}

/** The plan as the event's page gets it. */
export interface EventPlanPage {
  plan: EventPlan;
  /** A name for each host and guest the plan can name, by key. */
  people: Record<PersonKey, string>;
}

/** A row of the sign-up sheet, as far as the plan needs it. */
export interface PlanSignupRow {
  /** The sign-up row's id, which a supply or a to-do keeps as signupItemId. */
  id: string;
  label: string;
  needed: number;
  names: string[];
  /** What the host reads before taking it off the sheet, when someone signed up (removalNotice). */
  removal?: string;
}

/** The headings the supplies sit under: the saved ones, then any a supply has that isn't among them. */
export function supplyGroups(plan: Pick<EventPlan, "groups" | "supplies">): string[] {
  return [...new Set([...plan.groups, ...plan.supplies.map((s) => s.group)])];
}

// ── Headcount ────────────────────────────────────────────────

interface CountedGuest {
  rsvp_status: string;
  party_size: number;
  kids_count?: number | null;
}

export interface Headcount {
  /** People who said yes, counting each party. */
  coming: number;
  kids: number;
  /** Guests who said maybe or haven't replied. Each may bring more. */
  waiting: number;
}

export function headcount(guests: CountedGuest[]): Headcount {
  const count: Headcount = { coming: 0, kids: 0, waiting: 0 };
  for (const guest of guests) {
    if (guest.rsvp_status === "yes") {
      count.coming += Math.max(guest.party_size, 1);
      count.kids += guest.kids_count ?? 0;
    } else if (guest.rsvp_status !== "no") {
      count.waiting += 1;
    }
  }
  return count;
}

// ── Dates and times ──────────────────────────────────────────

/** "May 2" for 2026-05-02. */
export function formatPlanDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** The date `days` after this one, YYYY-MM-DD. */
export function daysAfter(date: string, days: number): string {
  const at = new Date(`${date}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}

/** How many days from one date to another. */
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** How long before a party the earliest to-do of a ready-made plan is. */
export const PLAN_LEAD_DAYS = 56;

/**
 * The date a to-do is due. A plan made well ahead gets each date as it is.
 * One made later squeezes the early to-dos into the time left, and keeps the
 * last week's where they are when there's room for it. So nothing starts out late.
 */
export function dueDate(timing: TodoTiming, eventDate: string): string {
  const { daysBefore, since } = timing;
  const left = Math.max(daysBetween(since, eventDate), 0);
  if (daysBefore <= 0 || left >= PLAN_LEAD_DAYS) return daysAfter(eventDate, -daysBefore);
  // The days at the end kept for the last week's to-dos.
  const last = Math.min(7, Math.floor(left / 2));
  const before =
    daysBefore <= 7 ? (daysBefore * last) / 7 : last + ((Math.min(daysBefore, PLAN_LEAD_DAYS) - 7) * (left - last)) / (PLAN_LEAD_DAYS - 7);
  return daysAfter(eventDate, -Math.round(before));
}

/** More days than this are counted in weeks. */
const MOST_DAYS = 20;

/** How long before the party something is: "9 days before", or "6 weeks before" past 20 days. */
export function timingLabel(daysBefore: number): string {
  if (daysBefore === 0) return "On the day";
  const days = Math.abs(daysBefore);
  const span = days > MOST_DAYS ? `${Math.round(days / 7)} weeks` : `${days} ${days === 1 ? "day" : "days"}`;
  return `${span} ${daysBefore > 0 ? "before" : "after"}`;
}

/** When a party with no start time yet is taken to start. */
export const USUAL_START = "14:00";

/**
 * The plan with each due date and time worked out from the party's own. They
 * aren't saved, so they move when the party does.
 */
export function planOnDay(plan: EventPlan, eventDate: string | null, startTime: string | null): EventPlan {
  return {
    ...plan,
    todos: plan.todos.map((t) => (t.timing ? { ...t, due: eventDate ? dueDate(t.timing, eventDate) : null } : t)),
    schedule: plan.schedule.map((r) => (r.fromStart === null ? r : { ...r, time: addMinutes(startTime ?? USUAL_START, r.fromStart) })),
  };
}

/** "2:30 PM" for 14:30. */
export function formatClock(time: string): string {
  const [hours, minutes] = time.split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return time;
  const hour = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
}

/** "2 – 5 PM", for a party that starts then and runs this long. */
export function partyTimes(from: string, hours: number): string {
  const short = (minutes: number) => formatClock(`${Math.floor(minutes / 60) % 24}:${String(minutes % 60).padStart(2, "0")}`).replace(":00", "");
  const [h, m] = from.split(":").map(Number);
  const start = short(h * 60 + m);
  const end = short(h * 60 + m + Math.round(hours * 60));
  return start.slice(-2) === end.slice(-2) ? `${start.slice(0, -3)} – ${end}` : `${start} – ${end}`;
}

/** HH:MM, `minutes` later, within the same day. */
export function addMinutes(time: string, minutes: number): string {
  const [h, m] = time.split(":").map(Number);
  const total = Math.max(Math.min(h * 60 + m + minutes, 23 * 60 + 59), 0);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** In order of time. Things that stay out come after what else happens then, like guests arriving. */
export function sortSchedule<T extends Pick<ScheduleRow, "time" | "until">>(rows: T[]): T[] {
  return [...rows].sort((a, b) => a.time.localeCompare(b.time) || Number(a.until !== null) - Number(b.until !== null));
}

/** When something left out is put away, HH:MM. Null when it isn't left out, or the party has no end time. */
export const awayAt = (row: Pick<ScheduleRow, "until">, endTime: string | null): string | null => (row.until === "end" ? endTime : row.until);

/** "Until 5:00 PM" for something left out, "All party" when the party has no end time, or null. */
export function untilLabel(row: Pick<ScheduleRow, "until">, endTime: string | null): string | null {
  if (row.until === null) return null;
  const away = awayAt(row, endTime);
  return away ? `Until ${formatClock(away)}` : "All party";
}

/** A time as the Schedule shows it: which part of the day it's in, and how many things are out around it. */
export interface DayRow<T> {
  row: T;
  part: "before" | "party" | "after";
  /** How many things put out earlier are still out when this starts, and once it has. */
  above: number;
  below: number;
  /** What's put away now. */
  away: T[];
}

/**
 * The day in order. Something left out is one row at the time it's put out.
 * After that it only counts in `above` and `below`, which the Schedule draws
 * as lines down the side, until the first time at or after it's put away.
 */
export function dayRows<T extends Pick<ScheduleRow, "time" | "until">>(schedule: T[], startTime: string | null, endTime: string | null): DayRow<T>[] {
  const rows = sortSchedule(schedule);
  // A party that runs past midnight has no "after" on the same clock.
  const ends = startTime && endTime && endTime > startTime ? endTime : null;
  let out: T[] = [];
  return rows.map((row, i) => {
    const above = out.length;
    const away = out.filter((item) => {
      const at = awayAt(item, endTime);
      return at !== null && at > item.time && at <= row.time;
    });
    out = out.filter((item) => !away.includes(item));
    if (row.until !== null) out.push(row);
    const part = startTime && row.time < startTime ? "before" : ends && row.time >= ends ? "after" : "party";
    return { row, part, above, below: i === rows.length - 1 ? 0 : out.length, away };
  });
}

// ── Costs ────────────────────────────────────────────────────

export function formatDollars(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return `$${Number.isInteger(rounded) ? rounded.toLocaleString("en-US") : rounded.toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
}

export interface CostLine {
  id: string;
  label: string;
  amount: number;
  paidBy: string | null;
  /** Where it's changed: on a supply, the place, the rental quote, or here. */
  from: "supply" | "place" | "rental" | "other";
}

/**
 * Every cost on the plan: the place that was picked, the rental company that
 * was picked, each supply with a cost of its own, and anything else typed in.
 * A rented supply the picked company prices is in the rental's line, not its own.
 */
export function costLines(plan: EventPlan): CostLine[] {
  const lines: CostLine[] = [];
  const place = plan.venues.find((v) => v.id === plan.pickedVenue);
  if (place?.cost) lines.push({ id: `place-${place.id}`, label: place.name, amount: place.cost, paidBy: place.paidBy, from: "place" });
  const quote = plan.quotes.find((q) => q.id === plan.pickedQuote);
  const rented = rentedSupplies(plan.supplies);
  if (quote) {
    const { total } = quoteTotal(quote, rented);
    if (total > 0) {
      lines.push({ id: `rental-${quote.id}`, label: `Rentals from ${quote.name}`, amount: total, paidBy: plan.quotePaidBy, from: "rental" });
    }
  }
  for (const supply of plan.supplies) {
    if (!supply.cost) continue;
    if (quote && supply.source === "rent" && quote.prices[supply.id] !== undefined) continue;
    lines.push({ id: `supply-${supply.id}`, label: supply.label, amount: supply.cost, paidBy: supply.paidBy, from: "supply" });
  }
  for (const cost of plan.otherCosts) lines.push({ ...cost, id: `other-${cost.id}`, from: "other" });
  return lines;
}

/**
 * What the whole plan may come to: the costs so far, and a ready-made plan's
 * guess for each supply that has none yet. A guess is never split between hosts.
 */
export function likelyTotal(plan: EventPlan): number {
  const quote = plan.quotes.find((q) => q.id === plan.pickedQuote);
  const costs = costLines(plan).reduce((sum, line) => sum + line.amount, 0);
  return plan.supplies.reduce((sum, s) => {
    const priced = quote && s.source === "rent" && quote.prices[s.id] !== undefined;
    const free = s.source === "have" || s.source === "borrow" || s.source === "place" || s.askGuests;
    return s.cost || priced || free ? sum : sum + (s.estimate ?? 0);
  }, costs);
}

export interface CostShare {
  name: string;
  paid: number;
  /** What they're owed when above zero, and what they owe when below. */
  balance: number;
}

/**
 * The costs split evenly between `splitters`. Someone who paid without being
 * one of them is owed all of it back.
 */
export function splitCosts(
  lines: Pick<CostLine, "amount" | "paidBy">[],
  splitters: string[],
): { total: number; each: number; shares: CostShare[] } {
  const paid = new Map<string, number>(splitters.map((name) => [name, 0]));
  let total = 0;
  for (const line of lines) {
    total += line.amount;
    if (line.paidBy) paid.set(line.paidBy, (paid.get(line.paidBy) ?? 0) + line.amount);
  }
  const each = splitters.length > 0 ? total / splitters.length : 0;
  const shares = [...paid].map(([name, amount]) => ({
    name,
    paid: amount,
    balance: amount - (splitters.includes(name) ? each : 0),
  }));
  return { total, each, shares };
}

// ── Saving ───────────────────────────────────────────────────

/** What one saved row holds (event_plan_rows.kind). */
export type PlanRowKind = "todo" | "supply" | "time" | "activity" | "venue" | "quote" | "cost" | "note" | "picture" | "area" | "thing";

export const PLAN_ROW_KINDS: PlanRowKind[] = ["todo", "supply", "time", "activity", "venue", "quote", "cost", "note", "picture", "area", "thing"];

/** The most rows of each kind one event's plan can hold. All together they stay under 1,000, the most the database's API returns at once. */
export const PLAN_ROW_LIMITS: Record<PlanRowKind, number> = {
  todo: 200,
  supply: 300,
  time: 100,
  activity: 60,
  venue: 20,
  quote: 10,
  cost: 100,
  note: 50,
  picture: 40,
  area: 20,
  thing: 90,
};

/** What the server says when a list is full. */
export const PLAN_ROW_FULL: Record<PlanRowKind, string> = {
  todo: `A plan can have up to ${PLAN_ROW_LIMITS.todo} to-dos.`,
  supply: `A plan can have up to ${PLAN_ROW_LIMITS.supply} supplies.`,
  time: `A schedule can have up to ${PLAN_ROW_LIMITS.time} times.`,
  activity: `A plan can have up to ${PLAN_ROW_LIMITS.activity} activities.`,
  venue: `A plan can compare up to ${PLAN_ROW_LIMITS.venue} places.`,
  quote: `A plan can compare up to ${PLAN_ROW_LIMITS.quote} rental companies.`,
  cost: `A plan can have up to ${PLAN_ROW_LIMITS.cost} other costs.`,
  note: `A plan can have up to ${PLAN_ROW_LIMITS.note} notes.`,
  picture: `A board can have up to ${PLAN_ROW_LIMITS.picture} pictures and links.`,
  area: `A map can have up to ${PLAN_ROW_LIMITS.area} areas.`,
  thing: `A map can have up to ${PLAN_ROW_LIMITS.thing} things on it.`,
};

/** A saved row: one thing on the plan, without its id. */
export interface PlanRow {
  id: string;
  kind: PlanRowKind;
  data: Record<string, unknown>;
}

/** What the plan keeps apart from its rows (event_plans). */
export interface PlanFields {
  theme: { name: string; colors: string[]; note: string };
  pickedVenue: string | null;
  pickedQuote: string | null;
  quotePaidBy: PersonKey | null;
  splitBetween: PersonKey[] | null;
  groups: string[];
  starter: PlanStarterChoices | null;
  handedOut: Record<PersonKey, HandedOut>;
}

export const PLAN_FIELDS = ["theme", "pickedVenue", "pickedQuote", "quotePaidBy", "splitBetween", "groups", "starter", "handedOut"] as const;

/** One change to save: a row to add or replace, a row to remove, or some of the plan's own fields. */
export type PlanChange =
  | { type: "put"; kind: PlanRowKind; id: string; data: Record<string, unknown> }
  | { type: "remove"; id: string }
  | { type: "set"; fields: Partial<PlanFields> };

/** The most changes one save takes. */
export const MAX_PLAN_CHANGES = 300;

function rowsOf<T extends { id: string }>(kind: PlanRowKind, list: T[]): PlanRow[] {
  return list.map(({ id, ...data }) => ({ id, kind, data }));
}

/** The plan's rows, each list in its own order. */
export function planRows(plan: EventPlan): PlanRow[] {
  return [
    ...rowsOf("supply", plan.supplies),
    ...rowsOf("todo", plan.todos),
    ...rowsOf("activity", plan.activities),
    ...rowsOf("time", plan.schedule),
    ...rowsOf("venue", plan.venues),
    ...rowsOf("quote", plan.quotes),
    ...rowsOf("cost", plan.otherCosts),
    ...rowsOf("note", plan.notes),
    ...rowsOf("picture", plan.theme.pictures),
    ...rowsOf("area", plan.areas),
    ...rowsOf("thing", plan.things),
  ];
}

export function planFields(plan: EventPlan): PlanFields {
  return {
    theme: { name: plan.theme.name, colors: plan.theme.colors, note: plan.theme.note },
    pickedVenue: plan.pickedVenue,
    pickedQuote: plan.pickedQuote,
    quotePaidBy: plan.quotePaidBy,
    splitBetween: plan.splitBetween,
    groups: plan.groups,
    starter: plan.starter,
    handedOut: plan.handedOut,
  };
}

/**
 * What to save to turn `before` into `after`: only the rows and fields that
 * differ. Rows come in the plan's order, so new ones keep it.
 */
export function planChanges(before: EventPlan, after: EventPlan): PlanChange[] {
  const changes: PlanChange[] = [];
  const old = new Map(planRows(before).map((row) => [row.id, JSON.stringify(row)]));
  const kept = new Set<string>();
  for (const row of planRows(after)) {
    kept.add(row.id);
    if (old.get(row.id) !== JSON.stringify(row)) changes.push({ type: "put", ...row });
  }
  for (const id of old.keys()) if (!kept.has(id)) changes.push({ type: "remove", id });
  const was = planFields(before) as unknown as Record<string, unknown>;
  const now = planFields(after) as unknown as Record<string, unknown>;
  const fields: Record<string, unknown> = {};
  for (const name of PLAN_FIELDS) if (JSON.stringify(was[name]) !== JSON.stringify(now[name])) fields[name] = now[name];
  if (Object.keys(fields).length > 0) changes.push({ type: "set", fields: fields as Partial<PlanFields> });
  return changes;
}

// ── Cleaning ─────────────────────────────────────────────────
// Everything a host sends, and everything read back from the database, goes
// through these. So a row always has the shape the page expects, whoever
// wrote it and whenever.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isPlanId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export interface PlanCleaning {
  /** Whether a host's or guest's key is someone on the event. Without it, every key is kept. */
  person?: (key: PersonKey) => boolean;
  /** Whether a picture's address is one the board may show. Without it, every address is kept. */
  picture?: (src: string) => boolean;
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function textOrNull(value: unknown, max: number): string | null {
  return text(value, max) || null;
}

function money(value: unknown, { zero = false } = {}): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < 0 || value > 1_000_000 || (value === 0 && !zero)) return null;
  return Math.round(value * 100) / 100;
}

function whole(value: unknown, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const rounded = Math.round(value);
  return rounded >= 1 && rounded <= max ? rounded : null;
}

function ids(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter(isPlanId))].slice(0, max);
}

function link(value: unknown): string | null {
  const address = text(value, 500);
  return /^https?:\/\/\S+$/i.test(address) ? address : null;
}

/** A ready-made plan's name for a row, like "food.cake". */
function rowKey(value: unknown): string | null {
  return typeof value === "string" && /^[a-z0-9][a-z0-9.-]{0,59}$/.test(value) ? value : null;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (value: unknown): value is string => typeof value === "string" && DATE.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

/** A whole number within `most` of zero, either side, or null. */
function within(value: unknown, most: number): number | null {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= most ? Math.round(value) : null;
}

function todoTiming(value: unknown): TodoTiming | null {
  const from = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const daysBefore = within(from.daysBefore, 366);
  return daysBefore === null || !isDate(from.since) ? null : { daysBefore, since: from.since };
}

/** HH:MM on a 24-hour clock, or null. */
const clock = (value: unknown): string | null => (typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null);

/**
 * A ready-made plan's choices: short texts, numbers, yes or no, and lists of
 * short texts. Null for none. An entry like "food:guest:<guest id>" says who
 * has a part of the plan, and goes when they aren't on the event any more.
 */
function starterChoices(value: unknown, cleaning: PlanCleaning): PlanStarterChoices | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const choices: PlanStarterChoices = {};
  const named = (entry: string) => {
    const key = entry.match(/^[a-z]+:((?:host|guest):.+)$/)?.[1];
    return !key || !cleaning.person || cleaning.person(key);
  };
  for (const [name, choice] of Object.entries(value).slice(0, 30)) {
    if (!/^[a-zA-Z]{1,30}$/.test(name)) continue;
    if (typeof choice === "boolean" || (typeof choice === "number" && Number.isFinite(choice))) choices[name] = choice;
    else if (typeof choice === "string") choices[name] = choice.slice(0, 60);
    else if (Array.isArray(choice)) choices[name] = choice.filter((c): c is string => typeof c === "string").slice(0, 150).map((c) => c.slice(0, 60)).filter((c) => named(c));
  }
  return Object.keys(choices).length > 0 ? choices : null;
}

function person(value: unknown, cleaning: PlanCleaning): PersonKey | null {
  const key = text(value, 80);
  if (!key) return null;
  if (isAccountKey(key) && cleaning.person && !cleaning.person(key)) return null;
  return key;
}

/** The most people one plan remembers sending a part to. */
const MOST_HANDED_OUT_TO = 60;

function handedOutTo(value: unknown, cleaning: PlanCleaning): Record<PersonKey, HandedOut> {
  const sent: Record<PersonKey, HandedOut> = {};
  const given = value && typeof value === "object" && !Array.isArray(value) ? Object.entries(value as Record<string, unknown>) : [];
  for (const [to, raw] of given) {
    const key = person(to, cleaning);
    const from = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    if (!key || !isDate(from.on) || Object.keys(sent).length >= MOST_HANDED_OUT_TO) continue;
    sent[key] = { on: from.on, mark: text(from.mark, 20) };
  }
  return sent;
}

function people(value: unknown, max: number, cleaning: PlanCleaning): PersonKey[] {
  if (!Array.isArray(value)) return [];
  const keys = value.map((v) => person(v, cleaning)).filter((key): key is string => key !== null);
  return [...new Set(keys)].slice(0, max);
}

function oneOf<T extends string>(value: unknown, choices: readonly T[], otherwise: T): T;
function oneOf<T extends string>(value: unknown, choices: readonly T[], otherwise: null): T | null;
function oneOf<T extends string>(value: unknown, choices: readonly T[], otherwise: T | null): T | null {
  return choices.includes(value as T) ? (value as T) : otherwise;
}

/** A place on the map, to half a unit, or null for what isn't one. */
function onMap(value: unknown, from: number, to: number): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(Math.max(Math.round(value * 2) / 2, from), to) : null;
}

function mapStops(value: unknown): MapStop[] {
  if (!Array.isArray(value)) return [];
  const stops = new Map<string | null, MapStop>();
  for (const raw of value.slice(0, PLAN_ROW_LIMITS.time + 1)) {
    const from = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const at = from.at === null ? null : isPlanId(from.at) ? from.at : undefined;
    const [x, y] = [onMap(from.x, 0, MAP_SIZE.w), onMap(from.y, 0, MAP_SIZE.h)];
    if (at === undefined || x === null || y === null) continue;
    stops.set(at, { at, x, y, turn: TURNS.includes(from.turn as MapTurn) ? (from.turn as MapTurn) : 0, set: oneOf(from.set, CHAIR_SETS, null), away: from.away === true });
  }
  return [...stops.values()];
}

const TURNS: MapTurn[] = [0, 90, 180, 270];
const CHAIR_SETS: ChairSet[] = ["row", "table", "stack"];
const SOURCES: SupplySource[] = ["have", "borrow", "buy", "rent", "place"];
const STATUSES: TodoStatus[] = ["todo", "doing", "done"];
const PRIORITIES: TodoPriority[] = ["high", "medium", "low"];

/** The most guests one sign-up row can ask for (MAX_SIGNUP_NEEDED in src/lib/signups.ts). */
const MAX_NEEDED = 50;

/**
 * A row as it's saved and shown, or null for one that can't be: no name, no
 * time, a cost with no amount. `raw` is whatever a host sent or the database held.
 */
export function cleanPlanRow(kind: PlanRowKind, raw: unknown, cleaning: PlanCleaning = {}): Record<string, unknown> | null {
  const from = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const signupItemId = isPlanId(from.signupItemId) ? from.signupItemId : null;
  switch (kind) {
    case "supply": {
      const label = text(from.label, 100);
      if (!label) return null;
      const quantity = whole(from.quantity, 9999);
      const cost = money(from.cost);
      const askGuests = from.askGuests === true;
      const supply: Omit<Supply, "id"> = {
        group: text(from.group, 60) || "Other",
        label,
        quantity,
        perGuest: from.perGuest === true && quantity !== null,
        source: oneOf(from.source, SOURCES, null),
        who: askGuests ? null : person(from.who, cleaning),
        got: from.got === true,
        cost,
        estimate: money(from.estimate),
        paidBy: cost === null ? null : person(from.paidBy, cleaning),
        note: textOrNull(from.note, 500),
        askGuests,
        signupItemId,
        key: rowKey(from.key),
      };
      return supply;
    }
    case "todo": {
      const label = text(from.label, 140);
      if (!label) return null;
      const askGuests = from.askGuests === true;
      const todo: Omit<Todo, "id"> = {
        label,
        who: askGuests ? [] : people(from.who, 12, cleaning),
        due: isDate(from.due) ? from.due : null,
        timing: todoTiming(from.timing),
        status: oneOf(from.status, STATUSES, "todo"),
        priority: oneOf(from.priority, PRIORITIES, "medium"),
        note: textOrNull(from.note, 500),
        supplyIds: ids(from.supplyIds, 60),
        askGuests,
        needed: whole(from.needed, MAX_NEEDED) ?? 1,
        signupItemId,
        key: rowKey(from.key),
      };
      return todo;
    }
    case "time": {
      const label = text(from.label, 100);
      const time = clock(from.time);
      if (!label || !time) return null;
      const row: Omit<ScheduleRow, "id"> = {
        time,
        fromStart: within(from.fromStart, 24 * 60),
        label,
        who: person(from.who, cleaning),
        supplyIds: ids(from.supplyIds, 60),
        activityIds: ids(from.activityIds, 30),
        until: from.until === "end" ? "end" : clock(from.until),
        areaId: isPlanId(from.areaId) ? from.areaId : null,
        key: rowKey(from.key),
      };
      return row;
    }
    case "activity": {
      const label = text(from.label, 100);
      if (!label) return null;
      const minutes = within(from.minutes, 24 * 60);
      const activity: Omit<Activity, "id"> = {
        label,
        about: textOrNull(from.about, 1000),
        minutes: minutes !== null && minutes >= 0 ? minutes : null,
        who: person(from.who, cleaning),
        supplyIds: ids(from.supplyIds, 60),
        key: rowKey(from.key),
      };
      return activity;
    }
    case "venue": {
      const name = text(from.name, 100);
      if (!name) return null;
      const cost = money(from.cost);
      const venue: Omit<VenueOption, "id"> = {
        name,
        address: text(from.address, 200),
        link: link(from.link),
        fits: whole(from.fits, 100_000),
        cost,
        paidBy: cost === null ? null : person(from.paidBy, cleaning),
        details: text(from.details, 1000),
        comesWith: ids(from.comesWith, 60),
      };
      return venue;
    }
    case "quote": {
      const name = text(from.name, 80);
      if (!name) return null;
      const prices: Record<string, number> = {};
      const given = from.prices && typeof from.prices === "object" && !Array.isArray(from.prices) ? Object.entries(from.prices) : [];
      for (const [supplyId, price] of given.slice(0, PLAN_ROW_LIMITS.supply)) {
        const amount = money(price, { zero: true });
        if (isPlanId(supplyId) && amount !== null) prices[supplyId] = amount;
      }
      const quote: Omit<RentalQuote, "id"> = { name, link: link(from.link), prices, delivery: money(from.delivery, { zero: true }) };
      return quote;
    }
    case "cost": {
      const label = text(from.label, 100);
      const amount = money(from.amount);
      if (!label || amount === null) return null;
      const cost: Omit<OtherCost, "id"> = { label, amount, paidBy: person(from.paidBy, cleaning) };
      return cost;
    }
    case "note": {
      const title = text(from.title, 100);
      if (!title) return null;
      const note: Omit<PlanNote, "id"> = { title, body: text(from.body, 4000), onSheet: from.onSheet === true, key: rowKey(from.key) };
      return note;
    }
    case "picture": {
      const src = text(from.src, 500);
      const shown = src && (!cleaning.picture || cleaning.picture(src)) ? src : null;
      const to = link(from.link);
      if (!shown && !to) return null;
      const picture: Omit<ThemePicture, "id"> = { src: shown, caption: text(from.caption, 120), link: to };
      return picture;
    }
    case "area": {
      const name = text(from.name, 40);
      const [x, y, w, h] = [onMap(from.x, 0, MAP_SIZE.w - 2), onMap(from.y, 0, MAP_SIZE.h - 2), onMap(from.w, 2, MAP_SIZE.w), onMap(from.h, 2, MAP_SIZE.h)];
      if (!name || x === null || y === null || w === null || h === null) return null;
      const area: Omit<MapArea, "id"> = {
        name,
        kind: oneOf(from.kind, AREA_KINDS.map((k) => k.value), "in"),
        x,
        y,
        w: Math.min(w, MAP_SIZE.w - x),
        h: Math.min(h, MAP_SIZE.h - y),
      };
      return area;
    }
    case "thing": {
      const supplyId = isPlanId(from.supplyId) ? from.supplyId : null;
      const label = supplyId ? "" : text(from.label, 60);
      const stops = mapStops(from.stops);
      if ((!supplyId && !label) || stops.length === 0) return null;
      const thing: Omit<MapThing, "id"> = { supplyId, label, count: whole(from.count, 9999), stops };
      return thing;
    }
  }
}

/** The plan's own fields as they're saved, for the ones `raw` names. */
export function cleanPlanFields(raw: unknown, cleaning: PlanCleaning = {}): Partial<PlanFields> {
  const from = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const fields: Partial<PlanFields> = {};
  if ("theme" in from) {
    const theme = from.theme && typeof from.theme === "object" ? (from.theme as Record<string, unknown>) : {};
    const colors = Array.isArray(theme.colors) ? theme.colors.filter((c): c is string => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c)) : [];
    fields.theme = { name: text(theme.name, 80), colors: colors.slice(0, 6), note: text(theme.note, 1000) };
  }
  if ("pickedVenue" in from) fields.pickedVenue = isPlanId(from.pickedVenue) ? from.pickedVenue : null;
  if ("pickedQuote" in from) fields.pickedQuote = isPlanId(from.pickedQuote) ? from.pickedQuote : null;
  if ("quotePaidBy" in from) fields.quotePaidBy = person(from.quotePaidBy, cleaning);
  if ("splitBetween" in from) fields.splitBetween = Array.isArray(from.splitBetween) ? people(from.splitBetween, 30, cleaning) : null;
  if ("groups" in from) {
    const names = Array.isArray(from.groups) ? from.groups.map((g) => text(g, 60)).filter(Boolean) : [];
    fields.groups = [...new Set(names)].slice(0, 30);
  }
  if ("starter" in from) fields.starter = starterChoices(from.starter, cleaning);
  if ("handedOut" in from) fields.handedOut = handedOutTo(from.handedOut, cleaning);
  return fields;
}

/**
 * The plan from what's saved: its fields and rows, each cleaned, with every
 * link that points at nothing taken out. A to-do forgets a supply that was
 * removed, and a supply or a to-do stops asking guests once its sign-up row
 * is gone (`signupItems` holds the sheet's row ids).
 */
export function planFromSaved(
  fields: unknown,
  rows: { id: string; kind: string; data: unknown }[],
  { signupItems, ...cleaning }: PlanCleaning & { signupItems?: ReadonlySet<string> } = {},
): EventPlan {
  const plan = emptyPlan();
  const saved = cleanPlanFields(
    { theme: null, pickedVenue: null, pickedQuote: null, quotePaidBy: null, splitBetween: null, groups: null, starter: null, handedOut: null, ...(fields as object) },
    cleaning,
  ) as PlanFields;
  const lists: Record<PlanRowKind, { id: string }[]> = {
    supply: plan.supplies,
    todo: plan.todos,
    time: plan.schedule,
    activity: plan.activities,
    venue: plan.venues,
    quote: plan.quotes,
    cost: plan.otherCosts,
    note: plan.notes,
    picture: plan.theme.pictures,
    area: plan.areas,
    thing: plan.things,
  };
  for (const row of rows) {
    if (!PLAN_ROW_KINDS.includes(row.kind as PlanRowKind)) continue;
    const data = cleanPlanRow(row.kind as PlanRowKind, row.data, cleaning);
    if (data) lists[row.kind as PlanRowKind].push({ ...data, id: row.id });
  }

  const supplies = new Set(plan.supplies.map((s) => s.id));
  const known = (list: string[]) => list.filter((id) => supplies.has(id));
  const activities = new Set(plan.activities.map((a) => a.id));
  const asked = <T extends { askGuests: boolean; signupItemId: string | null }>(row: T): T =>
    row.askGuests && row.signupItemId && (!signupItems || signupItems.has(row.signupItemId))
      ? row
      : { ...row, askGuests: false, signupItemId: null };
  return tidyMap({
    ...plan,
    theme: { ...saved.theme, pictures: plan.theme.pictures },
    supplies: plan.supplies.map(asked),
    todos: plan.todos.map((t) => asked({ ...t, supplyIds: known(t.supplyIds) })),
    activities: plan.activities.map((a) => ({ ...a, supplyIds: known(a.supplyIds) })),
    schedule: plan.schedule.map((r) => ({ ...r, supplyIds: known(r.supplyIds), activityIds: r.activityIds.filter((id) => activities.has(id)) })),
    venues: plan.venues.map((v) => ({ ...v, comesWith: known(v.comesWith) })),
    quotes: plan.quotes.map((q) => ({ ...q, prices: Object.fromEntries(Object.entries(q.prices).filter(([id]) => supplies.has(id))) })),
    pickedVenue: plan.venues.some((v) => v.id === saved.pickedVenue) ? saved.pickedVenue : null,
    pickedQuote: plan.quotes.some((q) => q.id === saved.pickedQuote) ? saved.pickedQuote : null,
    quotePaidBy: saved.quotePaidBy,
    splitBetween: saved.splitBetween,
    groups: saved.groups,
    starter: saved.starter,
    handedOut: saved.handedOut,
  });
}

/** More of a supply than this is one guest's to bring, not one for each guest who signs up. */
const MOST_HANDED_OUT = 10;

/**
 * What a supply or a to-do asks guests for on the sign-up sheet. Two canopies
 * ask for two guests. Forty quiches, or a plate for everyone, ask for one
 * guest, and the row's name says how many to bring.
 */
export function signupAsk(kind: "supply" | "todo", data: Record<string, unknown>): { label: string; needed: number } {
  const label = String(data.label ?? "").slice(0, 100);
  if (kind === "todo") return { label, needed: Math.min(Math.max((data.needed as number) ?? 1, 1), MAX_NEEDED) };
  const quantity = (data.quantity as number | null) ?? 1;
  if (data.perGuest === true || quantity > MOST_HANDED_OUT) return { label: `${label.slice(0, 90)} (${quantity})`, needed: 1 };
  return { label, needed: Math.max(quantity, 1) };
}
