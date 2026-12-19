// The hosts' Planning tab on an event: the theme, the places being considered,
// to-dos, supplies, the day's schedule, rental quotes and costs. Only the
// event's hosts ever see any of it.
//
// To-dos and supplies are separate lists that link to each other. A supply is
// a thing the party needs, and it's needed or got. A to-do is work someone
// does, and it has a status. One to-do can cover several supplies ("Buy what
// the games need"), and one supply can have several to-dos ("Pick up the
// heaters", "Take the heaters back").
//
// The plan is saved one row per thing (event_plan_rows): a to-do, a supply, a
// time, a place, a rental company, a cost, a note or a picture. So two hosts
// changing different things don't undo each other. The page works out what
// changed (planChanges) and the server cleans and saves only that
// (src/lib/event-planning-server.ts).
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
  paidBy: PersonKey | null;
  note: string | null;
  /** It's on the sign-up sheet too, where guests can take it. */
  askGuests: boolean;
  /** Its row on the sign-up sheet. The server sets this, never the page. */
  signupItemId: string | null;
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
    paidBy: null,
    note: null,
    askGuests: false,
    signupItemId: null,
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

/** Work someone does before the day. */
export interface Todo {
  id: string;
  label: string;
  /** The people doing it. Empty while nobody is. */
  who: PersonKey[];
  /** YYYY-MM-DD. */
  due: string | null;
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
}

export function newTodo(label: string, id: string): Todo {
  return {
    id,
    label,
    who: [],
    due: null,
    status: "todo",
    priority: "medium",
    note: null,
    supplyIds: [],
    askGuests: false,
    needed: 1,
    signupItemId: null,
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

// ── The schedule ─────────────────────────────────────────────

/** One line of the day's schedule. */
export interface ScheduleRow {
  id: string;
  /** HH:MM, on a 24-hour clock. */
  time: string;
  label: string;
  /** Who runs it. */
  who: PersonKey | null;
  /** The supplies it uses, like a game's. */
  supplyIds: string[];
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
}

export interface EventPlan {
  theme: PlanTheme;
  venues: VenueOption[];
  pickedVenue: string | null;
  todos: Todo[];
  supplies: Supply[];
  schedule: ScheduleRow[];
  quotes: RentalQuote[];
  pickedQuote: string | null;
  quotePaidBy: PersonKey | null;
  otherCosts: OtherCost[];
  notes: PlanNote[];
  /** The supplies' headings, in order. One with no supplies yet is only here. */
  groups: string[];
  /** Who splits the costs. Null is every host. */
  splitBetween: PersonKey[] | null;
}

export function emptyPlan(): EventPlan {
  return {
    theme: { name: "", colors: [], note: "", pictures: [] },
    venues: [],
    pickedVenue: null,
    todos: [],
    supplies: [],
    schedule: [],
    quotes: [],
    pickedQuote: null,
    quotePaidBy: null,
    otherCosts: [],
    notes: [],
    groups: [],
    splitBetween: null,
  };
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

/** "2:30 PM" for 14:30. */
export function formatClock(time: string): string {
  const [hours, minutes] = time.split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return time;
  const hour = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
}

/** HH:MM, `minutes` later. */
export function addMinutes(time: string, minutes: number): string {
  const [h, m] = time.split(":").map(Number);
  const total = Math.min(h * 60 + m + minutes, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function sortSchedule<T extends Pick<ScheduleRow, "time">>(rows: T[]): T[] {
  return [...rows].sort((a, b) => a.time.localeCompare(b.time));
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

// ── Game ideas ───────────────────────────────────────────────

export interface GameIdea {
  id: string;
  name: string;
  minutes: number;
  about: string;
  /** What it takes for this many people. */
  needs: (coming: number) => { label: string; quantity: number }[];
}

const teams = (coming: number) => Math.max(2, Math.ceil(coming / 4));

/** Games many baby showers play, with what each takes. */
export const BABY_SHOWER_GAMES: GameIdea[] = [
  {
    id: "clothespins",
    name: "Don't say \"baby\"",
    minutes: 0,
    about: "Everyone gets a clothespin. Say \"baby\" and whoever hears it takes yours. Runs the whole party.",
    needs: (coming) => [{ label: "Clothespins", quantity: coming }],
  },
  {
    id: "baby-food",
    name: "Guess the baby food",
    minutes: 15,
    about: "Taste from unlabeled jars and write down each flavor.",
    needs: (coming) => [
      { label: "Jars of baby food", quantity: 6 },
      { label: "Tasting spoons", quantity: coming * 2 },
      { label: "Answer cards and pens", quantity: coming },
    ],
  },
  {
    id: "bottle-race",
    name: "Bottle race",
    minutes: 10,
    about: "One person from each team drinks juice from a baby bottle. First to finish wins.",
    needs: (coming) => [
      { label: "Baby bottles", quantity: teams(coming) },
      { label: "Juice", quantity: 1 },
    ],
  },
  {
    id: "diaper-notes",
    name: "Late-night diaper notes",
    minutes: 15,
    about: "Guests write a note on a diaper for the parents to read at 3 AM.",
    needs: (coming) => [
      { label: "Diapers", quantity: coming },
      { label: "Markers", quantity: teams(coming) },
    ],
  },
  {
    id: "bingo",
    name: "Gift bingo",
    minutes: 0,
    about: "Guests fill a card with gifts they expect, and mark them off as the gifts are opened.",
    needs: (coming) => [{ label: "Bingo cards and pens", quantity: coming }],
  },
];

// ── Saving ───────────────────────────────────────────────────

/** What one saved row holds (event_plan_rows.kind). */
export type PlanRowKind = "todo" | "supply" | "time" | "venue" | "quote" | "cost" | "note" | "picture";

export const PLAN_ROW_KINDS: PlanRowKind[] = ["todo", "supply", "time", "venue", "quote", "cost", "note", "picture"];

/** The most rows of each kind one event's plan can hold. */
export const PLAN_ROW_LIMITS: Record<PlanRowKind, number> = {
  todo: 200,
  supply: 300,
  time: 100,
  venue: 20,
  quote: 10,
  cost: 100,
  note: 50,
  picture: 40,
};

/** What the server says when a list is full. */
export const PLAN_ROW_FULL: Record<PlanRowKind, string> = {
  todo: `A plan can have up to ${PLAN_ROW_LIMITS.todo} to-dos.`,
  supply: `A plan can have up to ${PLAN_ROW_LIMITS.supply} supplies.`,
  time: `A schedule can have up to ${PLAN_ROW_LIMITS.time} times.`,
  venue: `A plan can compare up to ${PLAN_ROW_LIMITS.venue} places.`,
  quote: `A plan can compare up to ${PLAN_ROW_LIMITS.quote} rental companies.`,
  cost: `A plan can have up to ${PLAN_ROW_LIMITS.cost} other costs.`,
  note: `A plan can have up to ${PLAN_ROW_LIMITS.note} notes.`,
  picture: `A board can have up to ${PLAN_ROW_LIMITS.picture} pictures and links.`,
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
}

export const PLAN_FIELDS = ["theme", "pickedVenue", "pickedQuote", "quotePaidBy", "splitBetween", "groups"] as const;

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
    ...rowsOf("time", plan.schedule),
    ...rowsOf("venue", plan.venues),
    ...rowsOf("quote", plan.quotes),
    ...rowsOf("cost", plan.otherCosts),
    ...rowsOf("note", plan.notes),
    ...rowsOf("picture", plan.theme.pictures),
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

function person(value: unknown, cleaning: PlanCleaning): PersonKey | null {
  const key = text(value, 80);
  if (!key) return null;
  if (isAccountKey(key) && cleaning.person && !cleaning.person(key)) return null;
  return key;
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
        paidBy: cost === null ? null : person(from.paidBy, cleaning),
        note: textOrNull(from.note, 500),
        askGuests,
        signupItemId,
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
        due: typeof from.due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(from.due) ? from.due : null,
        status: oneOf(from.status, STATUSES, "todo"),
        priority: oneOf(from.priority, PRIORITIES, "medium"),
        note: textOrNull(from.note, 500),
        supplyIds: ids(from.supplyIds, 60),
        askGuests,
        needed: whole(from.needed, MAX_NEEDED) ?? 1,
        signupItemId,
      };
      return todo;
    }
    case "time": {
      const label = text(from.label, 100);
      const time = typeof from.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(from.time) ? from.time : null;
      if (!label || !time) return null;
      const row: Omit<ScheduleRow, "id"> = { time, label, who: person(from.who, cleaning), supplyIds: ids(from.supplyIds, 60) };
      return row;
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
      const note: Omit<PlanNote, "id"> = { title, body: text(from.body, 4000) };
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
    { theme: null, pickedVenue: null, pickedQuote: null, quotePaidBy: null, splitBetween: null, groups: null, ...(fields as object) },
    cleaning,
  ) as PlanFields;
  const lists: Record<PlanRowKind, { id: string }[]> = {
    supply: plan.supplies,
    todo: plan.todos,
    time: plan.schedule,
    venue: plan.venues,
    quote: plan.quotes,
    cost: plan.otherCosts,
    note: plan.notes,
    picture: plan.theme.pictures,
  };
  for (const row of rows) {
    if (!PLAN_ROW_KINDS.includes(row.kind as PlanRowKind)) continue;
    const data = cleanPlanRow(row.kind as PlanRowKind, row.data, cleaning);
    if (data) lists[row.kind as PlanRowKind].push({ ...data, id: row.id });
  }

  const supplies = new Set(plan.supplies.map((s) => s.id));
  const known = (list: string[]) => list.filter((id) => supplies.has(id));
  const asked = <T extends { askGuests: boolean; signupItemId: string | null }>(row: T): T =>
    row.askGuests && row.signupItemId && (!signupItems || signupItems.has(row.signupItemId))
      ? row
      : { ...row, askGuests: false, signupItemId: null };
  return {
    ...plan,
    theme: { ...saved.theme, pictures: plan.theme.pictures },
    supplies: plan.supplies.map(asked),
    todos: plan.todos.map((t) => asked({ ...t, supplyIds: known(t.supplyIds) })),
    schedule: plan.schedule.map((r) => ({ ...r, supplyIds: known(r.supplyIds) })),
    venues: plan.venues.map((v) => ({ ...v, comesWith: known(v.comesWith) })),
    quotes: plan.quotes.map((q) => ({ ...q, prices: Object.fromEntries(Object.entries(q.prices).filter(([id]) => supplies.has(id))) })),
    pickedVenue: plan.venues.some((v) => v.id === saved.pickedVenue) ? saved.pickedVenue : null,
    pickedQuote: plan.quotes.some((q) => q.id === saved.pickedQuote) ? saved.pickedQuote : null,
    quotePaidBy: saved.quotePaidBy,
    splitBetween: saved.splitBetween,
    groups: saved.groups,
  };
}

/** What a supply or a to-do asks guests for on the sign-up sheet. */
export function signupAsk(kind: "supply" | "todo", data: Record<string, unknown>): { label: string; needed: number } {
  const label = String(data.label ?? "").slice(0, 100);
  const count = kind === "supply" ? (data.quantity as number | null) : (data.needed as number);
  return { label, needed: Math.min(Math.max(count ?? 1, 1), MAX_NEEDED) };
}
