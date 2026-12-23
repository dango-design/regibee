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
// A host can also give a whole part of the plan, such as the food, to one
// person (`helpers`). That person is then on each of the part's rows, and is
// one of the fields above: a row the hosts gave to someone else stays theirs.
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
  type PersonKey,
  type PlanStarterChoices,
  type ScheduleRow,
  type Supply,
  type SupplySource,
  type Todo,
  type TodoPriority,
} from "./event-planning.ts";
import type { EventTab } from "./event-tabs.ts";
import type { HeaderOccasion } from "./list-headers.ts";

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
  /** Who has it, when a host gave its part to someone and no to-do covers it (withHelpers). */
  who?: PersonKey | null;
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
  /** Who does it, when a host gave its part to someone. */
  who?: PersonKey[];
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
  /** Who runs it, when a host gave the games to someone. */
  who?: PersonKey | null;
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
  /** Who does it, when a host gave its part to someone. An activity's own person is on the activity. */
  who?: PersonKey | null;
}

export interface ReadyNote {
  key: string;
  title: string;
  body: string;
  /** Whoever has this part gets it with their to-dos (src/lib/event-planning-helper.ts), in words for them when the note's own are for a host. */
  tell?: { part: HelperPart; body?: string };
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

export type Option<T> = {
  value: T;
  label: string;
  /** Its picture, by name (planPicture in src/components/event-planning/pictures.tsx). */
  picture?: string;
  /** A few words under the label. */
  sub?: string;
};

/** The choices every kind has. Each kind adds its own. */
export interface ReadyChoices {
  hours: number;
  /** "open" when gifts are opened at the party. */
  gifts: string;
  /** Activity ids. */
  activities: string[];
  favors: boolean;
  /** A look's id: a theme of this kind, an invitation's scene, a set of colors or the host's own (src/lib/plan-looks.ts). */
  theme: string;
  /** The host's own look. */
  ownName?: string;
  ownColors?: string[];
  /** Keys of the rows the host doesn't want. */
  off?: string[];
  /** How long a part of the day takes, when the host changed it: "time.cake:20". */
  lengths?: string[];
  /** Keys of the parts of the day in the host's order, when they moved one. */
  order?: string[];
  /** Who has which part of the plan: "food:guest:<guest id>", "games:Aunt Rosa". */
  helpers?: string[];
}

/** Which step of the setup screen a choice is on. "wants" only shows for a kind that has a choice on it. */
export type ChoiceStep = "basics" | "wants" | "food" | "gifts";

/** A checkbox under a choice, for an answer that brings up another question. */
export interface ChoiceCheck<C> {
  label: string;
  hint?: string;
  on: boolean;
  set: (on: boolean) => Partial<C>;
}

/** One choice on the setup screen. `set` gives what it changes. */
export type ChoiceField<C> =
  | { look: "number"; step: ChoiceStep; label: string; value: number; min: number; max: number; set: (value: number) => Partial<C> }
  | {
      /** How long the party is. Each option shows the times it makes. An `open` one also covers anything longer. */
      look: "hours";
      step: ChoiceStep;
      label: string;
      options: { value: number; label: string; open?: boolean }[];
      value: number;
      set: (value: number) => Partial<C>;
    }
  | {
      /** A row of chips, one segmented control for a few short options, or pictures. */
      look: "chips" | "segments" | "pictures";
      step: ChoiceStep;
      label: string;
      options: Option<string>[];
      value: string;
      set: (value: string) => Partial<C>;
      check?: ChoiceCheck<C>;
    }
  | {
      /** Pictures where more than one can be picked. */
      look: "many";
      step: ChoiceStep;
      label: string;
      options: (Option<string> & { on: boolean })[];
      /** What changes when this one is turned on or off. */
      set: (value: string) => Partial<C>;
      check?: ChoiceCheck<C>;
    }
  | {
      /** A few common answers to tick, and words of the host's own. */
      look: "words";
      step: ChoiceStep;
      label: string;
      options: (Option<string> & { on: boolean })[];
      /** What changes when this one is turned on or off. */
      set: (value: string) => Partial<C>;
      /** What the host typed. */
      words: string[];
      setWords: (words: string[]) => Partial<C>;
      placeholder: string;
    };

/** A message for a host to send someone, such as the parents, whose answers go on the setup screen. */
export interface ReadyQuestions {
  /** Who it's for, as in "Ask the parents". */
  who: string;
  /** Its name in a share menu. */
  title: string;
  text: string;
}

/** What's picked in a "words" choice, as a host reads it. */
export const pickedWords = <C,>(field: Extract<ChoiceField<C>, { look: "words" }>): string[] => [...field.options.filter((option) => option.on).map((option) => option.label), ...field.words];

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
  /** How it goes, step by step. */
  how: string[];
  /** Its picture, by name. */
  picture: string;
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
  /** Whether the person the party is for is hosting it, alone ("self") or with others ("both"). Null when nothing says so. */
  hosting?: "self" | "both" | null;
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
  /** What it is, under that heading. */
  intro: string;
  /** The invitation pictures to show first. */
  occasion: HeaderOccasion;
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
  /** "20 people · At a home · Light bites · 3 hours" */
  line(choices: C): string;
  /** What to ask the person the party is for, when they aren't the one hosting. Null when they are. */
  questions?(choices: C): ReadyQuestions | null;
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

/** The most a host can type in one "words" choice, and how long each can be. What's saved is cut to 60 letters. */
export const MOST_WORDS = 12;
export const WORDS_LENGTH = 60;

/** What was typed, as part of a row's key: "Grandma's lemon cake" is "grandma-s-lemon-cake". Words with no letters a key takes get a number. */
export function wordsKey(words: string): string {
  const letters = words
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return letters || `w${[...words].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)!) % 1_000_003, 7)}`;
}

/** Saved or typed words, tidied: no blanks, nothing twice, and not too many. */
export function readWords(saved: unknown): string[] {
  const words = (Array.isArray(saved) ? saved : []).flatMap((word) => (typeof word === "string" && word.trim() ? [word.trim().slice(0, WORDS_LENGTH).trim()] : []));
  return words.filter((word, i) => words.findIndex((other) => wordsKey(other) === wordsKey(word)) === i).slice(0, MOST_WORDS);
}

/** A saved or worked out length: 2 or 3 hours, or anything from 4 to 12. */
export function partyHours(hours: unknown): number {
  if (typeof hours !== "number" || !Number.isFinite(hours)) return 3;
  return hours < 2.5 ? 2 : hours < 4 ? (hours > 3.5 ? 4 : 3) : Math.min(Math.round(hours * 4) / 4, 12);
}

/**
 * Who's hosting: the person the party is for (`honored`), friends or family,
 * or both. Friends and family on their own can keep it a surprise. `planner`
 * is the honored one's value, "others", "both" or "surprise".
 */
export function hostsField<P extends string, C>(
  planner: P | "others" | "both" | "surprise",
  honored: Option<P>,
  change: (planner: P | "others" | "both" | "surprise") => Partial<C>,
): ChoiceField<C> {
  const self = planner === honored.value || planner === "both";
  const others = planner !== honored.value;
  return {
    look: "many",
    step: "basics",
    label: "Who's hosting",
    options: [
      { value: "others", label: "Friends or family", picture: "host-others", on: others },
      { ...honored, on: self },
    ],
    // One of them always is. Turning off the only one picks the other.
    set: (value) => {
      const next = { self: value === honored.value ? !self : self, others: value === "others" ? !others : others };
      if (next.self && next.others) return change("both");
      if (next.self || (!next.others && value === "others")) return change(honored.value);
      return change("others");
    },
    check: self ? undefined : { label: "It's a surprise", on: planner === "surprise", set: (on) => change(on ? "surprise" : "others") },
  };
}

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
  "todo.posting": { tab: "overview", label: "Open Overview" },
  "todo.video": { tab: "overview", label: "Open Overview" },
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

// ── Who does which part ──────────────────────────────────────
// A row is in a part by its key or, for a supply, by its heading. These work
// on the finished plan too. What only the hosts can do, like the guest list
// or checking guests' allergies, is in no part.

export type HelperPart = "food" | "decor" | "games" | "setup";

export const HELPER_PARTS: { id: HelperPart; label: string }[] = [
  { id: "food", label: "Food" },
  { id: "decor", label: "Decorations and plates" },
  { id: "games", label: "Games and activities" },
  { id: "setup", label: "Setting up" },
];

/** The longest name a part can be given to. Each entry is saved in 60 letters (starterChoices). */
export const HELPER_NAME_LENGTH = 50;

const GROUP_PARTS = new Map<string, HelperPart>([
  [FOOD, "food"],
  [TABLEWARE, "decor"],
  [DECOR, "decor"],
  [ACTIVITIES, "games"],
  [SEATING, "setup"],
  [DAY_BOX, "setup"],
]);

/** The place serves these, and the hosts book it. */
const FROM_THE_PLACE = ["food.restaurant", "food.venue"];

const TODO_PARTS: Record<HelperPart, string[]> = {
  food: ["cake", "cake-pickup", "catering", "cook", "drinks", "groceries", "menu", "potluck"],
  decor: ["decor", "dry"],
  games: ["activities", "favors", "kids"],
  setup: ["borrow", "box", "quiet", "rentals", "return", "setup"],
};
const TIME_PARTS: Record<HelperPart, string[]> = {
  food: ["cake-pickup", "food-out", "food-pickup", "heat"],
  decor: [],
  games: [],
  setup: ["cleanup", "setup"],
};

/** One order for most of the plan. It covers things from several parts, so it's split between whoever has them. */
const SHOP = "todo.shop";
const SHOP_LABELS: Record<HelperPart, string> = {
  food: "Order the food",
  decor: "Order the decorations and plates",
  games: "Get things for the activities",
  setup: "Pack a box for the day",
};
const ASK_FOR_HELP = "todo.helpers";
const BORROW = "todo.borrow";

const partIn = (parts: Record<HelperPart, string[]>, name: string): HelperPart | null => HELPER_PARTS.find(({ id }) => parts[id].includes(name))?.id ?? null;

/** The part a to-do of a ready-made plan is in, or null for one that stays with the hosts. */
export function partOfTodo(key: string): HelperPart | null {
  if (key.startsWith("todo.activity.")) return "games";
  if (key.startsWith(`${SHOP}.`)) return HELPER_PARTS.find(({ id }) => key === `${SHOP}.${id}`)?.id ?? null;
  return partIn(TODO_PARTS, key.slice("todo.".length));
}

/** The part a time is in. One for an activity has none of its own: whoever runs the activity comes with it. */
export const partOfTime = (key: string): HelperPart | null => partIn(TIME_PARTS, key.slice("time.".length));

export const partOfSupply = ({ key, group }: Pick<ReadySupply, "key" | "group">): HelperPart | null => (FROM_THE_PLACE.includes(key) ? null : (GROUP_PARTS.get(group) ?? null));

/** Who has each part, from the choices. */
export function helpersOf(helpers: unknown): Map<HelperPart, PersonKey> {
  const given = new Map<HelperPart, PersonKey>();
  for (const entry of Array.isArray(helpers) ? helpers : []) {
    if (typeof entry !== "string") continue;
    const part = HELPER_PARTS.find(({ id }) => entry.startsWith(`${id}:`));
    const who = part && entry.slice(part.id.length + 1).slice(0, HELPER_NAME_LENGTH).trim();
    if (who) given.set(part.id, who);
  }
  return given;
}
/** The same, as it's saved. */
export const helperEntries = (given: Map<HelperPart, PersonKey>): string[] => HELPER_PARTS.flatMap(({ id }) => (given.has(id) ? [`${id}:${given.get(id)}`] : []));

/** `choices` with a part given to someone, or to nobody. */
export function withHelper<C extends ReadyChoices>(choices: C, part: HelperPart, who: PersonKey | null): C {
  const given = helpersOf(choices.helpers);
  const name = (who ?? "").trim().slice(0, HELPER_NAME_LENGTH).trim();
  if (name) given.set(part, name);
  else given.delete(part);
  return { ...choices, helpers: helperEntries(given) };
}

/**
 * `plan` with each part's rows down to whoever has that part. A supply gets
 * the person only when no to-do covers it, since whoever has the to-do gets
 * it (suppliedBy). Once someone besides a host is helping, the to-do that
 * says to ask for help goes.
 */
export function withHelpers<P extends ReadyPlan>(plan: P, helpers: string[] | undefined): P {
  const given = helpersOf(helpers);
  if (given.size === 0) return plan;
  const has = (part: HelperPart | null | undefined): PersonKey | null => (part ? (given.get(part) ?? null) : null);
  const parts = new Map(plan.supplies.map((supply) => [supply.key, partOfSupply(supply)]));

  const shared = (todo: ReadyTodo): ReadyTodo[] => {
    const inIt = HELPER_PARTS.map(({ id }) => ({ id, who: has(id), supplies: todo.supplies.filter((key) => parts.get(key) === id) })).filter((part) => part.supplies.length > 0);
    const people = new Set(inIt.map((part) => part.who));
    // One person has all of it, or nobody has any.
    if (people.size === 1) return [{ ...todo, who: inIt[0].who ? [inIt[0].who] : [] }];
    const left = todo.supplies.filter((key) => !has(parts.get(key)));
    return [
      ...(left.length > 0 ? [{ ...todo, supplies: left }] : []),
      ...inIt.flatMap(({ id, who, supplies }) => (who ? [{ ...todo, key: `${SHOP}.${id}`, label: SHOP_LABELS[id], supplies, who: [who] }] : [])),
    ];
  };
  let todos = plan.todos.flatMap((todo) => {
    if (todo.key === SHOP) return shared(todo);
    // The easy version asks a helper for the chairs. Whoever sets up gets them, as a to-do of its own.
    const setsUp = has("setup");
    if (todo.key === ASK_FOR_HELP && todo.supplies.length > 0 && setsUp) {
      return [{ ...todo, supplies: [], note: null }, { ...todo, key: BORROW, label: "Borrow tables and chairs", priority: "medium" as const, note: null, who: [setsUp] }];
    }
    const who = has(partOfTodo(todo.key));
    return [who ? { ...todo, who: [who] } : todo];
  });

  const activities = plan.activities.map((activity) => ({ ...activity, who: has("games") }));
  const schedule = plan.schedule.map((row) => ({ ...row, who: has(partOfTime(row.key)) }));
  const doing = [...todos.flatMap((todo) => todo.who ?? []), ...activities.map((a) => a.who), ...schedule.map((row) => row.who)];
  const asked = doing.some((who) => who && !who.startsWith("host:"));
  // It stays while the chairs are on it.
  todos = todos.filter((todo) => todo.key !== ASK_FOR_HELP || !asked || todo.supplies.length > 0);

  const covered = new Set(todos.filter((todo) => todo.daysBefore >= 0).flatMap((todo) => todo.supplies));
  const supplies = plan.supplies.map((supply) => ({ ...supply, who: covered.has(supply.key) || supply.askGuests ? null : has(parts.get(supply.key)) }));
  return { ...plan, supplies, todos, activities, schedule };
}

/** Whether some saved choices are for a party its guest of honor doesn't know about (hostsField). */
export const isSurprise = (starter: PlanStarterChoices | null): boolean => starter?.planner === "surprise";

/** The parts this plan has something in, with the to-dos of each. `plan` is one made with no helpers. */
export function helperParts(plan: ReadyPlan): { id: HelperPart; label: string; todos: string[] }[] {
  // Each part given to someone of its own, named after it.
  const { todos, supplies, activities, schedule } = withHelpers(plan, HELPER_PARTS.map(({ id }) => `${id}:${id}`));
  return HELPER_PARTS.flatMap(({ id, label }) => {
    const theirs = todos.filter((todo) => todo.who?.includes(id));
    const any = theirs.length > 0 || [...supplies, ...activities, ...schedule].some((row) => row.who === id);
    return any ? [{ id, label, todos: theirs.map((todo) => todo.label) }] : [];
  });
}

/** The picture for a part, from what's been picked (public/planning). Null is the look's own picture. */
export function partPicture(kind: Pick<ReadyPlanKind, "fields" | "activitiesFor">, choices: ReadyChoices, part: HelperPart): string | null {
  if (part === "decor") return null;
  if (part === "games") {
    const picked = kind.activitiesFor(choices).filter((activity) => choices.activities.includes(activity.id));
    return (picked.find((activity) => activity.kind === "game") ?? picked[0])?.picture ?? "photos";
  }
  const [starts, usual] = part === "food" ? ["food-", "food-meal"] : ["place-", "place-home"];
  const pictures = kind.fields(choices).flatMap((field) => (field.look === "pictures" ? field.options.filter((option) => option.value === field.value).map((option) => option.picture) : []));
  return pictures.find((picture) => picture?.startsWith(starts)) ?? usual;
}

// ── What a host changed while setting it up ──────────────────
// These work on the finished plan, so no kind of event has to know about them.

const START = "time.arrive";
const END = "time.goodbye";
const SPARE = "time.mingle";
const CLEANUP = "time.cleanup";
/** Something that stays out all party runs beside the day, so it isn't a part of it. */
const isBeside = (row: Pick<ReadyTime, "until">) => row.until !== null;
const FIVE = 5;
/** The longest a part can be, in minutes. */
const LONGEST = 600;

/** One part of the day, from when guests arrive to the goodbyes. */
export interface DayPart {
  key: string;
  label: string;
  /** Minutes after the party starts. */
  start: number;
  minutes: number;
}

function partsOf(schedule: ReadyTime[]): DayPart[] {
  const rows = schedule.filter((row) => row.fromStart >= 0 && !isBeside(row)).sort((a, b) => a.fromStart - b.fromStart);
  return rows.filter((row) => row.key !== CLEANUP).map(({ key, label, fromStart }, i) => ({ key, label, start: fromStart, minutes: (rows[i + 1]?.fromStart ?? fromStart) - fromStart }));
}

/** The parts of a finished plan's day, each as long as the time until the next. */
export const dayParts = (plan: Pick<ReadyPlan, "schedule">): DayPart[] => partsOf(plan.schedule);

/** Whether a host can move or remove this part. Arriving, the goodbyes and the time left over stay where they are. */
export const canMovePart = (key: string): boolean => ![START, END, SPARE, "time.surprise"].includes(key);
/** Time left over once everything else has its time. */
export const isSpare = (key: string): boolean => key === SPARE;

function readLengths(lengths: string[] | undefined): Map<string, number> {
  return new Map(
    (lengths ?? []).flatMap((entry) => {
      const at = entry.lastIndexOf(":");
      const minutes = Math.round(Number(entry.slice(at + 1)));
      return at > 0 && minutes >= FIVE && minutes <= LONGEST ? [[entry.slice(0, at), minutes] as const] : [];
    }),
  );
}

/** `choices` with one part of the day this long. */
export function withLength<C extends ReadyChoices>(choices: C, key: string, minutes: number): C {
  const lengths = readLengths(choices.lengths).set(key, Math.min(Math.max(minutes, FIVE), LONGEST));
  return { ...choices, lengths: [...lengths].map(([name, length]) => `${name}:${length}`) };
}

/** `choices` with one part moved earlier (-1) or later (1), or the same when there's nowhere to move it. */
export function withMove<C extends ReadyChoices>(choices: C, parts: DayPart[], key: string, by: -1 | 1): C {
  const keys = parts.filter((part) => canMovePart(part.key)).map((part) => part.key);
  const from = keys.indexOf(key);
  const to = from + by;
  if (from < 0 || to < 0 || to >= keys.length) return choices;
  [keys[from], keys[to]] = [keys[to], keys[from]];
  return { ...choices, order: keys };
}

/** `choices` with a part's key put right after another's. For an activity added between two things. */
export function withPartAfter<C extends ReadyChoices>(choices: C, parts: DayPart[], key: string, after: string): C {
  const keys = parts.filter((part) => canMovePart(part.key) && part.key !== key).map((part) => part.key);
  keys.splice(keys.indexOf(after) + 1, 0, key);
  return { ...choices, order: keys };
}

/** `choices` with a row left out, or put back. */
export function withRow<C extends ReadyChoices>(choices: C, key: string, on: boolean): C {
  const off = (choices.off ?? []).filter((k) => k !== key);
  return { ...choices, off: on ? off : [...off, key] };
}

/**
 * `plan` with what the host changed on the setup screen: who has each part,
 * the rows they don't want, how long each part of the day takes, and its
 * order. Time that's left over goes to talking, before the goodbyes.
 */
export function tuned(made: ReadyPlan & { over: number }, { off = [], lengths, order, hours, helpers }: ReadyChoices): ReadyPlan & { over: number } {
  const plan = withHelpers(made, helpers);
  let { schedule, over } = plan;
  const gone = new Set(off.filter((key) => key !== START && key !== END));
  const set = readLengths(lengths);
  if (set.size > 0 || order?.length || schedule.some((row) => gone.has(row.key))) {
    let parts = partsOf(schedule)
      .filter((part) => part.key !== SPARE && !gone.has(part.key))
      .map((part) => ({ ...part, minutes: set.get(part.key) ?? part.minutes }));
    if (order?.length) {
      // What isn't in the saved order, such as a new activity, stays after the part it usually follows.
      const keys = order.filter((key) => canMovePart(key) && parts.some((part) => part.key === key));
      const movable = parts.filter((part) => canMovePart(part.key));
      movable.forEach((part, i) => {
        if (!keys.includes(part.key)) keys.splice(i === 0 ? 0 : keys.indexOf(movable[i - 1].key) + 1, 0, part.key);
      });
      const find = (key: string) => parts.find((part) => part.key === key)!;
      const pinned = (part: DayPart) => !canMovePart(part.key) && part.key !== END;
      parts = [...parts.filter(pinned), ...keys.map(find), ...parts.filter((part) => part.key === END)];
    }
    const left = hours * 60 - parts.reduce((sum, part) => sum + part.minutes, 0);
    if (left >= FIVE) {
      const usual = schedule.find((row) => row.key === SPARE);
      parts.splice(parts.length - 1, 0, { key: SPARE, label: usual?.label ?? "Time to talk", start: 0, minutes: left });
    }
    over = Math.max(-left, 0);
    const at = new Map<string, number>();
    let now = 0;
    for (const part of parts) {
      at.set(part.key, now);
      now += part.minutes;
    }
    at.set(CLEANUP, now);
    const rows = [...schedule];
    if (at.has(SPARE) && !rows.some((row) => row.key === SPARE)) rows.push({ key: SPARE, fromStart: 0, label: "Time to talk", supplies: [], activities: [], until: null });
    schedule = rows
      .filter((row) => row.fromStart < 0 || isBeside(row) || at.has(row.key))
      .map((row) => ({ ...row, fromStart: at.get(row.key) ?? row.fromStart }));
  }
  if (gone.size === 0) return { ...plan, schedule: [...schedule].sort((a, b) => a.fromStart - b.fromStart), over };
  const supplies = plan.supplies.filter((s) => !gone.has(s.key));
  const links = <T extends { supplies: string[] }>(row: T): T => ({ ...row, supplies: row.supplies.filter((key) => !gone.has(key)) });
  return {
    ...plan,
    supplies,
    groups: plan.groups.filter((group) => supplies.some((s) => s.group === group)),
    todos: plan.todos.filter((t) => !gone.has(t.key)).map(links),
    activities: plan.activities.map(links),
    schedule: schedule
      .filter((row) => !gone.has(row.key))
      .map(links)
      .sort((a, b) => a.fromStart - b.fromStart),
    over,
  };
}

const ROW_KEY = /^[a-z]+(\.[a-z0-9-]+)+$/;
const keysIn = (value: unknown): string[] => (Array.isArray(value) ? value.filter((key): key is string => typeof key === "string" && ROW_KEY.test(key)) : []);

/** What every kind saves the same way: the host's own look, and what they changed on the plan. Anything empty is left out. */
export function readShared(saved: PlanStarterChoices): Pick<ReadyChoices, "off" | "order" | "lengths" | "ownName" | "ownColors" | "helpers"> {
  const off = keysIn(saved.off);
  const order = keysIn(saved.order);
  const lengths = Array.isArray(saved.lengths) ? [...readLengths(saved.lengths)].map(([key, minutes]) => `${key}:${minutes}`) : [];
  const colors = Array.isArray(saved.ownColors) ? saved.ownColors.filter((color) => /^#[0-9a-f]{6}$/i.test(color)) : [];
  const helpers = helperEntries(helpersOf(saved.helpers));
  return {
    ...(off.length > 0 && { off }),
    ...(order.length > 0 && { order }),
    ...(lengths.length > 0 && { lengths }),
    ...(typeof saved.ownName === "string" && saved.ownName && { ownName: saved.ownName }),
    ...(colors.length > 0 && { ownColors: colors }),
    ...(helpers.length > 0 && { helpers }),
  };
}

/** The choices as they're saved, with the kind they're for and nothing empty. */
export function storedChoices(kind: string, choices: ReadyChoices): PlanStarterChoices {
  const known = Object.entries(choices).filter(([name, value]) => value !== undefined && !(["off", "order", "lengths", "ownColors", "helpers"].includes(name) && value.length === 0) && !(name === "ownName" && !value));
  return { kind, ...Object.fromEntries(known) };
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

  // A person a host picked by hand differs from the plan's own, so it counts as touched.
  const supplyFields = ({ key: _key, ...fields }: ReadySupply): Partial<Supply> => ({ ...fields, who: fields.who ?? null });
  const supplies = mergeRows<Supply, ReadySupply>(plan.supplies, next.supplies, old.supplies, {
    fields: supplyFields,
    fieldsBefore: supplyFields,
    touched: (s) => s.got || s.cost !== null,
    // Guests see its row on the sign-up sheet, and may have taken it. The row's
    // id reaches the page a moment after the save, so don't wait for it here.
    frozen: (s) => s.askGuests,
    make: (ready) => ({ ...newSupply(ready.group, ready.label, newId()), ...ready, who: ready.who ?? null }),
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
    who: ready.who ?? [],
  });
  const todos = mergeRows<Todo, ReadyTodo>(plan.todos.map(tidy), next.todos, old.todos, {
    fields: todoFields(idsNow),
    fieldsBefore: todoFields(idsThen),
    touched: (t) => t.askGuests || t.status !== "todo",
    frozen: (t) => t.askGuests,
    make: (ready) => ({ ...newTodo(ready.label, newId()), ...todoFields(idsNow)(ready), key: ready.key }),
  });

  const activityFields = (ids: Map<string, string>) => (ready: ReadyActivityRow): Partial<Activity> => ({
    label: ready.label,
    about: ready.about,
    minutes: ready.minutes,
    supplyIds: links(ready.supplies, ids),
    who: ready.who ?? null,
  });
  const activities = mergeRows<Activity, ReadyActivityRow>(plan.activities.map(tidy), next.activities, old.activities, {
    fields: activityFields(idsNow),
    fieldsBefore: activityFields(idsThen),
    touched: () => false,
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
    who: ready.who ?? null,
  });
  const activityStill = new Set(plan.activities.map((a) => a.id));
  const times = plan.schedule.map(tidy).map((r) => ({ ...r, activityIds: r.activityIds.filter((id) => activityStill.has(id)) }));
  const schedule = mergeRows<ScheduleRow, ReadyTime>(times, next.schedule, old.schedule, {
    fields: timeFields(idsNow, activityIdsNow),
    fieldsBefore: timeFields(idsThen, activityIdsThen),
    touched: () => false,
    make: (ready) => ({ ...newTime("00:00", ready.label, newId()), ...timeFields(idsNow, activityIdsNow)(ready), key: ready.key }),
  });

  const notes = mergeRows(plan.notes, next.notes, old.notes, {
    fields: ({ title, body }) => ({ title, body }),
    fieldsBefore: ({ title, body }) => ({ title, body }),
    touched: (n) => n.onSheet,
    make: ({ key, title, body }) => ({ id: newId(), title, body, onSheet: false, key }),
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
