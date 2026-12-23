// The ready-made plan for a baby shower: to-dos with dates, the day's schedule,
// a menu, supplies, activities, a theme and notes, made from a few choices.
// src/lib/ready-plan.ts puts it on the event's plan and changes it later.
//
// Where it comes from, read in December 2026:
// - When to do what: Babylist's checklist, Pampers and Emily Post.
// - How much food: Dummies' and Giggster's party amounts and Marquette
//   University's event services. Ten small bites each for an afternoon, two
//   cups each in the first hour and one an hour after, a slice of cake each
//   and a few over.
// - Food to skip in pregnancy: the CDC's and the FDA's pages on listeria.
// - Prices: WebBabyShower's 2026 guide ($5 to $10 a person for snacks, $15 to
//   $20 catered). Each line here is a rough guess fitted to those, so screens
//   always say "about".
//
// Never change a `key`: saved plans find their rows by it. Change the words or
// the numbers and only new plans, and rows no host has edited, get them.
// FOOD_SAFETY_CHECKED says when the health advice was last read. Read both
// pages again before changing it.
//
// Only shared files here.

import type { PlanStarterChoices, TodoPriority } from "./event-planning.ts";
import {
  ACTIVITIES,
  DAY_BOX,
  DECOR,
  FOOD,
  SEATING,
  TABLEWARE,
  activityKey,
  activityRow,
  activityTime,
  dollars,
  fives,
  labelOf,
  people,
  readWords,
  wordsKey,
  hostsField,
  partyHours,
  pickOption,
  readShared,
  storedChoices,
  tuned,
  type Option,
  type ReadyActivity,
  type ReadyActivityRow,
  type ReadyChoices,
  type ReadyNote,
  type ReadyPlan,
  type ReadyPlanKind,
  type ReadyQuestions,
  type ReadyStart,
  type ReadySupply,
  type ReadyTheme,
  type ReadyTime,
  type ReadyTodo,
} from "./ready-plan.ts";
import { lookForScene, lookOf, readLook } from "./plan-looks.ts";

export const FOOD_SAFETY_CHECKED = "2026-12-19";

// ── The choices ──────────────────────────────────────────────

/** Who's hosting. A surprise is hosted by friends or family. */
export type ShowerPlanner = "parents" | "others" | "both" | "surprise";
export type ShowerPlace = "home" | "outdoors" | "hall" | "restaurant";
export type ShowerMenu = "bites" | "brunch" | "meal" | "dessert";
export type ShowerCooking = "make" | "order" | "potluck";
export type ShowerGifts = "open" | "later" | "none";
/** "easy" has fewer to-dos and less to get. */
export type ShowerEffort = "easy" | "full";

export interface ShowerChoices extends ReadyChoices {
  effort: ShowerEffort;
  /** What has to be there and what to skip: ids from MUST_OPTIONS and SKIP_OPTIONS, and words the host typed. */
  must: string[];
  mustWords: string[];
  skip: string[];
  skipWords: string[];
  /** Everyone there, the hosts and the guest of honor included. */
  people: number;
  /** 2 or 3, or the party's own length from 4 up. A longer one only has more time to talk at the end. */
  hours: number;
  planner: ShowerPlanner;
  place: ShowerPlace;
  menu: ShowerMenu;
  cooking: ShowerCooking;
  /** For a potluck: puts the dishes on the sign-up sheet, which guests see. */
  dishSignup: boolean;
  gifts: ShowerGifts;
  /** Activity ids, from SHOWER_ACTIVITIES. */
  activities: string[];
  favors: boolean;
}

export const EFFORT_OPTIONS: Option<ShowerEffort>[] = [
  { value: "easy", label: "Keep it easy" },
  { value: "full", label: "The full plan" },
];
/** Common answers to "What has to be there?". Each puts something on the plan. */
export const MUST_OPTIONS: Option<string>[] = [
  { value: "group-photo", label: "A group photo" },
  { value: "toast", label: "Someone to give a toast" },
  { value: "video", label: "Someone joining by video" },
  { value: "quiet", label: "A quiet spot to rest" },
  { value: "kids", label: "Things for kids to do" },
  { value: "drink", label: "A special drink, no alcohol" },
];
/** Common answers to "What would you skip?". Each takes something off the plan or changes it. Opening gifts is the Gifts choice. */
export const SKIP_OPTIONS: Option<string>[] = [
  { value: "games", label: "Games" },
  { value: "balloons", label: "Balloons" },
  { value: "posting", label: "Photos posted online" },
];
const OPENING_GIFTS = "opening-gifts";

export const SHOWER_PLANNERS: ShowerPlanner[] = ["others", "parents", "both", "surprise"];
export const PLACE_OPTIONS: Option<ShowerPlace>[] = [
  { value: "home", label: "At a home", picture: "place-home" },
  { value: "outdoors", label: "Park or yard", picture: "place-outdoors" },
  { value: "hall", label: "Hall or event space", picture: "place-hall" },
  { value: "restaurant", label: "A restaurant", picture: "place-restaurant" },
];
export const HOURS_OPTIONS = [
  { value: 2, label: "2 hours" },
  { value: 3, label: "3 hours" },
  { value: 4, label: "4+ hours", open: true },
];
export const MENU_OPTIONS: Option<ShowerMenu>[] = [
  { value: "bites", label: "Light bites", picture: "food-bites" },
  { value: "brunch", label: "Brunch", picture: "food-brunch" },
  { value: "meal", label: "A meal", picture: "food-meal" },
  { value: "dessert", label: "Dessert", picture: "food-dessert" },
];
export const COOKING_OPTIONS: Option<ShowerCooking>[] = [
  { value: "make", label: "We make it" },
  { value: "order", label: "Order it" },
  { value: "potluck", label: "Potluck" },
];
export const GIFTS_OPTIONS: Option<ShowerGifts>[] = [
  { value: "open", label: "Open them at the party", picture: "gifts-open" },
  { value: "later", label: "Open them later", picture: "gifts-later", sub: "Guests leave them wrapped" },
  { value: "none", label: "No gifts", picture: "gifts-none", sub: "Say so on the invitation" },
];

/** "20 people · At a home · Light bites · 3 hours" */
export function choicesLine(choices: ShowerChoices): string {
  return [
    `${choices.people} people`,
    labelOf(PLACE_OPTIONS, choices.place),
    choices.place === "restaurant" ? null : choices.cooking === "potluck" ? "Potluck" : labelOf(MENU_OPTIONS, choices.menu),
    choices.hours >= 4 ? "4+ hours" : `${choices.hours} hours`,
  ]
    .filter(Boolean)
    .join(" · ");
}

// ── Themes ───────────────────────────────────────────────────

export const SHOWER_THEMES: ReadyTheme[] = [
  {
    id: "woodland",
    name: "Woodland friends",
    scene: "paper-woodland",
    colors: ["#8fa98f", "#f3ead8", "#c8743c", "#6b4a32"],
    shades: "Sage, cream and rust",
    note: "Foxes, deer and greenery, with wood and wicker.",
    table: { label: "Greenery and pinecones for the tables", estimate: 20 },
    wall: { label: "Paper foxes and deer to hang", estimate: 12 },
    cake: "Paper animals on top",
  },
  {
    id: "moon",
    name: "Sleepy moon",
    scene: "painted-moon",
    colors: ["#929fd4", "#d9c8f0", "#f3ead8", "#e6c66a"],
    shades: "Soft blue, lilac and gold",
    note: "Stars, clouds and a crescent moon, with warm string lights.",
    table: { label: "String lights in glass jars", estimate: 20 },
    wall: { label: "Paper stars and a moon to hang", estimate: 12 },
    cake: "Gold stars on top",
  },
  {
    id: "ducks",
    name: "Duck pond",
    scene: "painted-ducks",
    colors: ["#f6dc5b", "#8cc7c4", "#f7f3e6", "#56989b"],
    shades: "Yellow, aqua and cream",
    note: "Yellow ducks and pond blues. Cheerful, and it suits any baby.",
    table: { label: "Rubber ducks in bowls of water", estimate: 15 },
    wall: { label: "Paper ducks and cattails to hang", estimate: 12 },
    cake: "A row of small ducks on top",
  },
  {
    id: "elephants",
    name: "Little elephants",
    scene: "print-elephants",
    colors: ["#9aa8b5", "#ffd2b3", "#88a27c", "#fdeed2"],
    shades: "Gray, peach and green",
    note: "Elephants and palm leaves, in soft safari colors.",
    table: { label: "Palm leaves for the tables", estimate: 20 },
    wall: { label: "Paper elephants to hang", estimate: 12 },
    cake: "An elephant on top",
  },
  {
    id: "flowers",
    name: "Paper flowers",
    scene: "paper-garden",
    colors: ["#f9b8b9", "#dfb4ac", "#fdeee5", "#8fa98f"],
    shades: "Blush, cream and green",
    note: "Flowers everywhere, real or paper, with linen and glass.",
    table: { label: "Flowers in small jars for the tables", estimate: 35 },
    wall: { label: "Big paper flowers for the wall", estimate: 18 },
    cake: "Fresh flowers on top, ones that are safe on food",
  },
  {
    id: "ocean",
    name: "Under the sea",
    scene: "paper-ocean",
    colors: ["#93c4e8", "#2c6d75", "#cecaa3", "#ff9f8a"],
    shades: "Blue, sand and coral",
    note: "Whales, waves and shells.",
    table: { label: "Shells and sand in glass bowls", estimate: 18 },
    wall: { label: "Paper whales and waves to hang", estimate: 12 },
    cake: "A whale on top",
  },
  {
    id: "brunch",
    name: "Sunday brunch",
    scene: "painted-brunch",
    colors: ["#ffd2b3", "#f9eb80", "#e6efe8", "#8fa98f"],
    shades: "Peach, butter yellow and green",
    note: "A long table, citrus and flowers. More like a nice brunch than a shower.",
    table: { label: "Lemons and flowers for the tables", estimate: 25 },
    wall: { label: "Linen or paper runners", estimate: 15 },
    cake: "Candied citrus on top",
  },
  {
    id: "simple",
    name: "Simple and soft",
    scene: null,
    colors: ["#e6dccf", "#f7f3ec", "#bcd3b5", "#b08d6a"],
    shades: "Cream, sage and tan",
    note: "Just the colors. Use what you have, and add greenery.",
    table: { label: "Greenery or candles for the tables", estimate: 15 },
    wall: { label: "Ribbon or tissue garland", estimate: 8 },
    cake: "Plain frosting",
  },
];

// ── Activities ───────────────────────────────────────────────

const teams = (people: number) => Math.max(2, Math.ceil(people / 4));

export const SHOWER_ACTIVITIES: ReadyActivity[] = [
  {
    id: "wishes",
    name: "Wishes for the baby",
    kind: "easy",
    minutes: 0,
    about: "Guests finish lines like \"I hope you love…\" on a card. The parents keep them.",
    how: ["Put the cards and pens by the door, with a box.", "Guests finish a line or two, like \"I hope you laugh at…\"", "The parents read them after the party."],
    picture: "wishes",
    pens: true,
    needs: (people) => [{ label: "Wish cards and a box", quantity: people, estimate: 12 }],
  },
  {
    id: "stats",
    name: "Guess the birthday",
    kind: "easy",
    minutes: 0,
    about: "Everyone guesses the baby's birth date, time and weight. The closest wins once the baby is here.",
    how: ["Set out the cards, with the due date on them.", "Guests write a birth date, a time and a weight.", "Once the baby is here, the closest guess wins."],
    picture: "stats",
    pens: true,
    needs: (people) => [{ label: "Guess cards", quantity: people, estimate: 5 }],
  },
  {
    id: "books",
    name: "Books instead of cards",
    kind: "easy",
    minutes: 0,
    about: "Guests bring a children's book with a note inside. The baby starts out with a small library.",
    how: ["Ask for a book in place of a card on the invitation.", "Guests write a note inside the cover.", "Put a basket by the gifts for them."],
    picture: "books",
    needs: () => [
      { label: "Basket for the books", quantity: null, source: "have" },
      { label: "Bookplate stickers", quantity: null, estimate: 8 },
    ],
    todo: { label: "Ask for a book instead of a card", daysBefore: 35, note: "Add a line to the invitation before you send it." },
  },
  {
    id: "raffle",
    name: "Diaper raffle",
    kind: "easy",
    minutes: 0,
    about: "A guest who brings a pack of diapers gets a raffle ticket.",
    how: ["Tell guests on the invitation.", "Everyone who brings diapers gets a ticket.", "Draw one at the end."],
    picture: "raffle",
    prize: true,
    needs: () => [{ label: "Raffle tickets and a bowl", quantity: null, estimate: 6 }],
    todo: { label: "Tell guests about the diaper raffle", daysBefore: 35, note: "Add a line to the invitation. Ask for a mix of sizes, not only newborn." },
  },
  {
    id: "photos",
    name: "Photo corner",
    kind: "easy",
    minutes: 0,
    about: "A plain wall or a backdrop, good light and a few props.",
    how: ["Hang the backdrop near a window.", "Leave the props in a basket.", "Ask one person to take the first few, so others join in."],
    picture: "photos",
    needs: () => [{ label: "Backdrop and props", quantity: null, estimate: 20 }],
  },
  {
    id: "onesies",
    name: "Decorate bodysuits",
    kind: "easy",
    minutes: 30,
    about: "Guests draw on plain bodysuits for the baby to wear.",
    how: ["Put cardboard in each bodysuit, so the ink stays on one side.", "Guests draw. Simple shapes look best.", "Set the ink later with an iron, as the markers say to."],
    picture: "onesies",
    needs: (people) => [
      { label: "Plain bodysuits, from 3 to 24 months", quantity: people, estimate: people * 3 },
      { label: "Fabric markers", quantity: teams(people), estimate: teams(people) * 6 },
      { label: "Cardboard to put inside them", quantity: people, source: "have" },
    ],
  },
  {
    id: "alphabet",
    name: "Alphabet book",
    kind: "easy",
    minutes: 20,
    about: "Each guest draws a page for one letter. Bind them into the baby's first ABC book.",
    how: ["Hand out the pages, one letter each.", "Guests draw something that starts with it.", "Bind the pages. Draw any letters left over yourself."],
    picture: "alphabet",
    needs: (people) => [
      { label: "Cardstock pages, one for each letter", quantity: 26, estimate: 8 },
      { label: "Markers", quantity: teams(people), estimate: teams(people) * 4 },
      { label: "Rings or a binder", quantity: null, estimate: 5 },
    ],
  },
  {
    id: "diaper-notes",
    name: "Late-night diaper notes",
    kind: "easy",
    minutes: 15,
    about: "Guests write a note on a diaper for the parents to read at 3 AM.",
    how: ["Give everyone a diaper and share the markers.", "They write a joke or a kind word on the outside.", "Stack them up for the parents to take home."],
    picture: "diaper-notes",
    needs: (people) => [
      { label: "Diapers", quantity: people, estimate: Math.max(10, Math.round(people * 0.4)) },
      { label: "Permanent markers", quantity: teams(people), estimate: teams(people) * 1.5 },
    ],
  },
  {
    id: "bouquets",
    name: "Make a small bouquet",
    kind: "easy",
    minutes: 20,
    about: "Guests fill a jar from buckets of flowers and take it home, so you can skip favors.",
    how: ["Set out buckets of flowers, one kind in each.", "Guests fill a jar and tie a ribbon on it.", "They take it home."],
    picture: "bouquets",
    needs: (people) => [
      { label: "Flower stems", quantity: people * 5, estimate: people * 5 },
      { label: "Jars", quantity: people, estimate: people * 1.5 },
      { label: "Ribbon and scissors", quantity: null, estimate: 8 },
    ],
  },
  {
    id: "clothespins",
    name: "Don't say \"baby\"",
    kind: "game",
    minutes: 0,
    about: "Everyone gets a clothespin. Say \"baby\" and whoever hears it takes yours.",
    how: ["Everyone clips on a clothespin as they arrive.", "Catch someone saying \"baby\" and you take theirs.", "The most clothespins at the end wins."],
    picture: "clothespins",
    prize: true,
    needs: (people) => [{ label: "Clothespins", quantity: people, estimate: 6 }],
  },
  {
    id: "jar",
    name: "How many in the jar?",
    kind: "game",
    minutes: 0,
    about: "Guess how many candies are in the jar. The closest takes it home.",
    how: ["Count the candy as you fill the jar. Write the number down.", "Guests write a guess and their name.", "The closest guess takes the jar home."],
    picture: "jar",
    pens: true,
    needs: () => [{ label: "Big jar, candy to fill it and slips of paper", quantity: null, estimate: 18 }],
    todo: { label: "Count the candy for the jar", daysBefore: 2 },
  },
  {
    id: "bingo",
    name: "Gift bingo",
    kind: "game",
    minutes: 0,
    about: "Guests fill a card with gifts they expect, and mark them off as the gifts are opened.",
    how: ["Guests fill a card with gifts they expect.", "They mark each one as it's opened.", "The first to get a line wins."],
    picture: "bingo",
    pens: true,
    prize: true,
    withGifts: true,
    needs: (people) => [{ label: "Bingo cards", quantity: people, estimate: 8 }],
  },
  {
    id: "price",
    name: "Guess the price",
    kind: "game",
    minutes: 10,
    about: "Show eight baby things, like wipes and a thermometer. The closest total wins.",
    how: ["Hold up eight baby things, one at a time.", "Guests write what they think each one costs.", "Add them up. The closest total wins."],
    picture: "price",
    pens: true,
    prize: true,
    needs: (people) => [
      { label: "Baby things to price, for the parents to keep", quantity: 8, estimate: 45 },
      { label: "Price cards", quantity: people, estimate: 5 },
    ],
  },
  {
    id: "baby-faces",
    name: "Whose baby photo?",
    kind: "game",
    minutes: 15,
    about: "Match each guest to their baby photo.",
    how: ["Ask guests for a baby photo two weeks before.", "Pin the photos up with a number on each.", "Guests match names to numbers. The most right wins."],
    picture: "baby-faces",
    pens: true,
    prize: true,
    needs: (people) => [{ label: "Printed baby photos and answer cards", quantity: people, estimate: 10 }],
    todo: { label: "Ask guests for a baby photo", daysBefore: 14 },
  },
  {
    id: "names",
    name: "Baby name alphabet",
    kind: "game",
    minutes: 10,
    about: "Two minutes to write a baby name for every letter. The most names wins.",
    how: ["Hand out sheets with A to Z down the side.", "Set a timer for two minutes.", "The most names wins. Read out the best ones."],
    picture: "names",
    pens: true,
    prize: true,
    needs: (people) => [{ label: "Name sheets, A to Z", quantity: people, estimate: 5 }],
  },
  {
    id: "songs",
    name: "Name that tune",
    kind: "game",
    minutes: 15,
    about: "Play ten seconds of songs with \"baby\" in them.",
    how: ["Play ten seconds of a song with \"baby\" in it.", "Guests write the title and who sings it.", "Play ten songs. The most right wins."],
    picture: "songs",
    pens: true,
    prize: true,
    needs: (people) => [
      { label: "Speaker", quantity: null, source: "have" },
      { label: "Answer sheets", quantity: people, estimate: 5 },
    ],
    todo: { label: "Make a playlist of 10 \"baby\" songs", daysBefore: 4 },
  },
  {
    id: "baby-food",
    name: "Guess the baby food",
    kind: "game",
    minutes: 15,
    about: "Taste from unlabeled jars and write down each flavor.",
    how: ["Take the labels off and number the jars.", "Guests taste each one with a clean spoon.", "They write down the flavor. The most right wins."],
    picture: "baby-food",
    pens: true,
    prize: true,
    needs: (people) => [
      { label: "Jars of baby food", quantity: 6, estimate: 10 },
      { label: "Tasting spoons", quantity: people * 6, estimate: 6 },
      { label: "Answer cards", quantity: people, estimate: 5 },
    ],
  },
  {
    id: "bottle-race",
    name: "Bottle race",
    kind: "game",
    minutes: 10,
    about: "One person from each team drinks juice from a baby bottle. First to finish wins.",
    how: ["Fill a baby bottle with juice for each team.", "One person from each team drinks on \"go\".", "The first to finish wins for the team."],
    picture: "bottle-race",
    prize: true,
    needs: (people) => [
      { label: "Baby bottles", quantity: teams(people), estimate: teams(people) * 4 },
      { label: "Juice", quantity: 1, estimate: 5 },
    ],
  },
  {
    id: "diaper-race",
    name: "Diaper change race",
    kind: "game",
    minutes: 10,
    about: "Change a doll's diaper against the clock, or blindfolded.",
    how: ["Put a doll, a diaper and wipes on a table.", "Two people race, or go blindfolded.", "The fastest diaper that stays on wins."],
    picture: "diaper-race",
    prize: true,
    needs: () => [
      { label: "Dolls to change", quantity: 2, source: "borrow" },
      { label: "Diapers and wipes for the race", quantity: null, estimate: 10 },
    ],
  },
];

/** An activity's key on the plan. Its supplies' keys add a number: "activity.wishes.1". */
const activityFor = (id: string) => SHOWER_ACTIVITIES.find((activity) => activity.id === id);

/** What a party of each length has time for, with something quiet and something playful. After three hours people just talk. */
export const usualActivities = (hours: number, effort: ShowerEffort = "full"): string[] =>
  // The easy ones only need cards and pens put out.
  effort === "easy" ? ["wishes", "stats"] : (hours < 3 ? ["wishes", "clothespins", "price"] : ["wishes", "clothespins", "price", "diaper-notes"]);

// ── Starting choices and saved ones ──────────────────────────

/** Everything picked already, from what the event knows, so a host can use the plan as it is. */
export function startingChoices({ expected, minutes, scene, hosting }: ReadyStart): ShowerChoices {
  const hours = minutes === null ? 3 : minutes <= 150 ? 2 : minutes <= 210 ? 3 : partyHours(minutes / 60);
  return {
    effort: "full",
    must: [],
    mustWords: [],
    skip: [],
    skipWords: [],
    people: expected >= 5 ? people(expected) : 20,
    hours,
    planner: hosting === "self" ? "parents" : (hosting ?? "others"),
    place: "home",
    menu: "bites",
    cooking: "make",
    dishSignup: false,
    gifts: "open",
    activities: usualActivities(hours),
    favors: false,
    theme: (lookForScene(SHOWER_THEMES, scene) ?? SHOWER_THEMES[0]).id,
  };
}

/** What's saved with the plan (EventPlan.starter). */
export function storeChoices(choices: ShowerChoices): PlanStarterChoices {
  return storedChoices("baby_shower", choices);
}

/** Saved choices, with anything missing or unknown set to the usual, or null for a plan without any. */
export function readChoices(saved: PlanStarterChoices | null): ShowerChoices | null {
  if (!saved || saved.kind !== "baby_shower") return null;
  const usual = startingChoices({ expected: 0, minutes: null, scene: null });
  const known = (picked: unknown, options: Option<string>[]) => options.map((o) => o.value).filter((id) => Array.isArray(picked) && picked.includes(id));
  return {
    // Plans from before this choice are full ones.
    effort: pickOption(saved.effort, EFFORT_OPTIONS, usual.effort),
    must: known(saved.must, MUST_OPTIONS),
    mustWords: readWords(saved.mustWords),
    skip: known(saved.skip, SKIP_OPTIONS),
    skipWords: readWords(saved.skipWords),
    people: typeof saved.people === "number" ? people(saved.people) : usual.people,
    hours: partyHours(saved.hours),
    planner: SHOWER_PLANNERS.find((planner) => planner === saved.planner) ?? usual.planner,
    place: pickOption(saved.place, PLACE_OPTIONS, usual.place),
    menu: pickOption(saved.menu, MENU_OPTIONS, usual.menu),
    cooking: pickOption(saved.cooking, COOKING_OPTIONS, usual.cooking),
    dishSignup: saved.dishSignup === true,
    gifts: pickOption(saved.gifts, GIFTS_OPTIONS, usual.gifts),
    activities: Array.isArray(saved.activities) ? saved.activities.filter((id) => activityFor(id)) : [],
    favors: saved.favors === true,
    theme: readLook(SHOWER_THEMES, saved.theme, usual.theme),
    ...readShared(saved),
  };
}

/** What a plan for a different number of people should change to, or null when it's close enough. */
export function peopleToPlanFor(choices: ShowerChoices, count: { coming: number; waiting: number }): number | null {
  if (count.coming > choices.people) return people(count.coming);
  // Nobody left to answer, and clearly fewer than planned for.
  if (count.waiting === 0 && count.coming >= 2 && count.coming <= choices.people * 0.8) return people(count.coming);
  return null;
}

// ── Making the plan ──────────────────────────────────────────

interface Dish {
  key: string;
  label: string;
  /** How many for this many people. */
  quantity: (people: number) => number | null;
  /** What each costs to make. */
  each: number;
  note?: string;
}

const perPerson = (count: number) => (n: number) => Math.ceil(n * count);
const oneFor = (count: number) => (n: number) => Math.ceil(n / count);

/** What's served. Nothing here is on the pregnancy list in the plan's note. */
const DISHES: Record<ShowerMenu, Dish[]> = {
  // About ten small bites each, which is enough when there's no meal.
  bites: [
    { key: "food.sandwiches", label: "Cucumber and cream cheese sandwiches", quantity: perPerson(2), each: 0.5, note: "Vegetarian. Cut small." },
    { key: "food.quiches", label: "Mini quiches", quantity: perPerson(2), each: 0.75, note: "Cooked through. Half with no meat." },
    { key: "food.skewers", label: "Tomato and mozzarella skewers", quantity: perPerson(2), each: 0.6, note: "Pasteurized mozzarella. No gluten." },
    { key: "food.vegetables", label: "Vegetable and hummus platters", quantity: oneFor(12), each: 14, note: "Vegan." },
    { key: "food.fruit", label: "Fruit platters", quantity: oneFor(12), each: 16 },
  ],
  brunch: [
    { key: "food.egg-bake", label: "Egg and vegetable bakes", quantity: oneFor(10), each: 15, note: "Cooked until set. No gluten." },
    { key: "food.pastries", label: "Bagels and pastries", quantity: perPerson(1.5), each: 1.1, note: "With cream cheese, butter and jam." },
    { key: "food.potatoes", label: "Trays of roast potatoes", quantity: oneFor(12), each: 9, note: "Vegan." },
    { key: "food.yogurt", label: "Yogurt and granola cups", quantity: perPerson(1), each: 1.1 },
    { key: "food.fruit", label: "Fruit platters", quantity: oneFor(12), each: 16 },
  ],
  meal: [
    { key: "food.chicken", label: "Pulled chicken sandwiches", quantity: perPerson(1), each: 2.25, note: "Keep it hot." },
    { key: "food.pasta", label: "Trays of vegetable baked pasta", quantity: oneFor(10), each: 22, note: "Vegetarian." },
    { key: "food.salad", label: "Big bowls of salad", quantity: oneFor(12), each: 14, note: "No raw sprouts. Dressing on the side." },
    { key: "food.fruit", label: "Fruit platters", quantity: oneFor(12), each: 16 },
  ],
  dessert: [
    { key: "food.cookies", label: "Cookies", quantity: perPerson(2), each: 0.5 },
    { key: "food.bars", label: "Lemon bars and brownies", quantity: perPerson(1), each: 0.8 },
    { key: "food.cheese", label: "Cheese and cracker boards", quantity: oneFor(12), each: 22, note: "Hard, pasteurized cheese." },
    { key: "food.fruit", label: "Fruit platters", quantity: oneFor(12), each: 16 },
  ],
};

/** Ordering costs about two and a half times what making it does. */
const ORDERED = 2.5;

const POTLUCK_MAIN: Record<ShowerMenu, string> = { bites: "Finger food to share", brunch: "Brunch dish to share", meal: "Main dish to share", dessert: "Dessert to share" };

/** How long opening this many guests' gifts takes. */
const giftMinutes = (count: number) => Math.min(Math.max(fives(count * 1.25), 20), 60);

/** The minutes each menu takes to eat. Dessert is eaten with the cake. */
const EATING: Record<ShowerMenu, number> = { bites: 30, brunch: 40, meal: 45, dessert: 0 };
const MENU_TIME: Record<ShowerMenu, string> = { bites: "Food", brunch: "Brunch", meal: "Everyone eats", dessert: "Dessert" };

export interface ShowerPlan extends ReadyPlan {
  /** How many minutes the schedule runs past the end, or 0. */
  over: number;
}

/** The whole plan for these choices. */
export function showerPlan(choices: ShowerChoices): ShowerPlan {
  const { people: n, hours, planner, place, menu, cooking, gifts } = choices;
  const restaurant = place === "restaurant";
  const potluck = !restaurant && cooking === "potluck";
  const making = !restaurant && cooking === "make";
  const ordering = !restaurant && cooking === "order";
  const theme = lookOf(SHOWER_THEMES, choices);
  const activities = activitiesFor(choices).filter((a) => choices.activities.includes(a.id));
  // The easy version: one order for the food, one for everything else, and a few helpers.
  const easy = choices.effort === "easy";
  const oneOrder = easy && ordering;
  const must = new Set(choices.must);
  const skip = new Set(choices.skip);
  // The parents are hosting, alone or with others.
  const parents = planner === "parents" || planner === "both";
  const honor = planner === "parents" ? "you" : "the guest of honor";

  const supplies: ReadySupply[] = [];
  const supply = (key: string, group: string, label: string, more: Partial<Omit<ReadySupply, "key" | "group" | "label">> = {}) => {
    supplies.push({ key, group, label, quantity: null, perGuest: false, source: "buy", estimate: null, note: null, askGuests: false, ...more });
    return key;
  };
  const todos: ReadyTodo[] = [];
  const todo = (key: string, daysBefore: number, label: string, more: { note?: string; priority?: TodoPriority; supplies?: string[] } = {}) =>
    todos.push({ key: `todo.${key}`, label, daysBefore, priority: more.priority ?? "medium", note: more.note ?? null, supplies: more.supplies ?? [] });

  // ── Food and drinks ──
  const food: string[] = [];
  if (potluck) {
    // Each is for one guest to bring.
    const bring = (key: string, label: string, per: number) =>
      food.push(supply(key, FOOD, label, { quantity: Math.min(Math.ceil(n / per), 10), source: null, askGuests: choices.dishSignup }));
    bring("food.potluck.main", POTLUCK_MAIN[menu], 6);
    bring("food.potluck.side", "Salad, vegetables or fruit to share", 8);
    if (menu !== "dessert") bring("food.potluck.sweet", "Dessert to share", 12);
  } else if (oneOrder) {
    // One row to order from, with the amounts in its note.
    const dishes = DISHES[menu].map((dish) => ({ ...dish, count: dish.quantity(n) ?? 1 }));
    food.push(
      supply("food.trays", FOOD, `Food to order: ${labelOf(MENU_OPTIONS, menu).toLowerCase()}`, {
        estimate: dollars(dishes.reduce((sum, dish) => sum + dish.count * dish.each * ORDERED, 0)),
        note: `For ${n}: ${dishes.map((dish) => `${dish.count} ${dish.label.charAt(0).toLowerCase()}${dish.label.slice(1)}`).join(", ")}. Or what the store has like it.`,
      }),
    );
  } else if (!restaurant) {
    for (const dish of DISHES[menu]) {
      const quantity = dish.quantity(n);
      const estimate = dollars((quantity ?? 1) * dish.each * (ordering ? ORDERED : 1));
      food.push(supply(dish.key, FOOD, dish.label, { quantity, estimate, note: dish.note ?? null }));
    }
  }
  const slices = Math.ceil(n * 1.1);
  supply("food.cake", FOOD, "Cake or cupcakes", { estimate: dollars(slices * 2.25), note: `For ${slices}. ${theme.cake}.` });
  // Two cups each in the first hour, then one an hour. Sixteen cups to a gallon.
  const cups = n * (hours + 1);
  if (!restaurant) {
    supply("food.drinks", FOOD, "Drinks with no alcohol", {
      estimate: dollars(cups * 0.35),
      note: `About ${Math.ceil(cups / 16)} gallons. Lemonade, iced tea and sparkling water${menu === "brunch" ? ", and coffee" : ""}.`,
    });
    supply("food.ice", FOOD, "Ice", { estimate: dollars(Math.ceil(n / 10) * 4), note: `About ${n} pounds.` });
  } else {
    supply("food.restaurant", FOOD, "Meal at the restaurant", {
      quantity: n,
      estimate: dollars(n * 60),
      note: "Ask for the price for each person with tax and tip.",
    });
  }
  const drinks = restaurant ? [] : ["food.drinks"];
  if (must.has("drink")) drinks.push(supply("food.special", FOOD, "Something special to drink, with no alcohol", { estimate: dollars(n * 1.5), note: `Like berry lemonade in nice glasses. ${planner === "parents" ? "Pick your favorite." : "Ask what they'd like."}` }));

  // ── Plates, tables and chairs ──
  const tableware: string[] = [];
  const seating: string[] = [];
  const tables = Math.ceil(n / 8) + 2;
  if (!restaurant) {
    const extra = Math.ceil(n * 1.1);
    if (easy) {
      tableware.push(supply("ware.all", TABLEWARE, "Party pack of plates, cups, forks and napkins", { estimate: dollars(extra * 1.15), note: `For ${extra}, with two plates each.` }));
    } else tableware.push(
      supply("ware.plates", TABLEWARE, "Plates, for food and for cake", { quantity: extra * 2, estimate: dollars(extra * 2 * 0.25) }),
      supply("ware.cups", TABLEWARE, "Cups", { quantity: n * 2, estimate: dollars(n * 2 * 0.15) }),
      supply("ware.forks", TABLEWARE, "Forks and spoons", { quantity: extra * 2, estimate: dollars(extra * 2 * 0.08) }),
      supply("ware.napkins", TABLEWARE, "Napkins", { quantity: n * 3, estimate: dollars(n * 3 * 0.06) }),
    );
    // Food that's ordered comes on trays.
    if (!oneOrder) supply("ware.serving", TABLEWARE, "Platters and serving spoons", { source: "borrow" });
    const from: Partial<ReadySupply> =
      place === "outdoors"
        ? { source: "rent" }
        : place === "hall"
          ? { source: null, note: "Ask if the hall has them." }
          : { source: "borrow" };
    seating.push(
      supply("seat.chairs", SEATING, "Chairs", { quantity: n, perGuest: true, ...from, estimate: place === "outdoors" ? dollars(n * 3) : null }),
      supply("seat.tables", SEATING, "Folding tables", {
        quantity: tables,
        ...from,
        estimate: place === "outdoors" ? tables * 12 : null,
        note: place === "hall" ? "Ask if the hall has them. One is for food and one for gifts." : "One is for food and one for gifts.",
      }),
    );
    if (place === "outdoors") {
      seating.push(supply("seat.canopy", SEATING, "Pop-up canopies", { quantity: Math.ceil(n / 15), source: "borrow", note: "For shade or rain." }));
      supply("seat.coolers", SEATING, "Coolers", { quantity: Math.max(1, Math.ceil(n / 15)), source: "borrow" });
    }
  }
  if (!easy) supply("seat.honor", SEATING, "Comfortable chair with a back", { quantity: 1, source: "have", note: `For ${honor}.` });

  // ── Decorations ──
  const decor: string[] = [];
  if (!skip.has("balloons")) decor.push(
    supply("decor.balloons", DECOR, `Balloons: ${theme.shades.charAt(0).toLowerCase()}${theme.shades.slice(1)}`, { quantity: 40, estimate: 18 }),
  );
  if (!easy) decor.push(supply("decor.table", DECOR, theme.table.label, { estimate: theme.table.estimate }));
  // One thing says the theme, so it stays when the balloons go.
  if (!easy || skip.has("balloons")) decor.push(supply("decor.wall", DECOR, theme.wall.label, { estimate: theme.wall.estimate }));
  if (!restaurant) decor.push(supply("decor.covers", DECOR, "Table covers", { quantity: tables, estimate: tables * 3 }));

  // ── Activities ──
  const activityKeys: string[] = [];
  const doing: ReadyActivityRow[] = [];
  for (const activity of activities) {
    const keys = activity.needs(n).map((need, i) =>
      supply(`activity.${activity.id}.${i + 1}`, ACTIVITIES, need.label, {
        quantity: need.quantity,
        perGuest: need.perGuest ?? false,
        source: need.source ?? "buy",
        estimate: need.estimate === undefined ? null : dollars(need.estimate),
        note: `For ${activity.name.charAt(0).toUpperCase()}${activity.name.slice(1)}`,
      }),
    );
    doing.push(activityRow(activity, keys));
    activityKeys.push(...keys);
    if (activity.todo) todo(`activity.${activity.id}`, activity.todo.daysBefore, activity.todo.label, { note: activity.todo.note });
  }
  if (activities.some((a) => a.pens)) activityKeys.push(supply("activity.pens", ACTIVITIES, "Pens", { quantity: n, estimate: 6 }));
  const prizes = activities.filter((a) => a.prize).length;
  if (prizes > 0) activityKeys.push(supply("activity.prizes", ACTIVITIES, "Small prizes", { quantity: prizes, estimate: prizes * 8, note: "Candles, chocolate or a plant. Add one for a tie." }));
  if (choices.favors) activityKeys.push(supply("activity.favors", ACTIVITIES, "Favors to take home", { quantity: n, estimate: n * 2, note: "Cookies, tea or seed packets." }));

  if (must.has("kids")) activityKeys.push(supply("activity.kids", ACTIVITIES, "Crayons, paper and a few toys", { estimate: 12, note: "For the kids who come." }));

  // ── For the day ──
  const box: string[] = [];
  if (!easy) box.push(supply("day.kit", DAY_BOX, "Tape, scissors, string and a marker", { source: "have" }));
  box.push(supply("day.labels", DAY_BOX, "Food labels for allergies", { estimate: 4 }));
  if (!restaurant && !easy) box.push(supply("day.bags", DAY_BOX, "Trash and recycling bags", { estimate: 6 }));
  if (!easy) box.push(supply("day.cake", DAY_BOX, "Cake knife and lighter", { source: "have" }));
  if (gifts === "open") box.push(supply("day.gift-log", DAY_BOX, "Notebook and pen for the gift list", { source: "have", note: "Write down who gave what as gifts are opened." }));
  if (!restaurant && !easy) box.push(supply("day.speaker", DAY_BOX, "Speaker and phone charger", { source: "have" }));
  if (place === "outdoors") box.push(supply("day.outside", DAY_BOX, "Sunscreen, bug spray and table clips", { estimate: 15 }));

  // ── To-dos, earliest first ──
  if (planner === "surprise") {
    todo("partner", 56, "Ask their partner or family to help", { priority: "high", note: "For a date that works, the guest list, foods to skip, and getting them there. Check they'd like a surprise." });
  } else if (planner === "others") {
    todo("wishes", 56, "Ask the parents what they'd like", { priority: "high", note: "Who to invite, games or none, when to open gifts, and foods to skip. Some families wait until after the birth to celebrate." });
  }
  todo("date", 56, "Pick the date and time", { priority: "high", note: "At least a month before the due date, in case the baby comes early." });
  if (place === "hall") todo("place.hall", 52, "Book the hall", { priority: "high", supplies: seating, note: "Ask about tables and chairs, the kitchen, outside food, parking, and when you can get in to set up." });
  else if (restaurant) todo("place.restaurant", 52, "Book a private room or a long table", { priority: "high", note: "Ask about the minimum spend, a set menu, bringing a cake, and decorating." });
  else if (place === "outdoors") todo("place.outdoors", 52, "Choose the spot", { priority: "high", note: "Look for shade, power and a bathroom close by. Many parks need a permit for a group." });
  else todo("place.home", 52, "Decide whose home", { priority: "high", note: "Think about steps, parking, the bathroom and room to sit." });
  todo("guests", 49, "Make the guest list", { note: parents ? undefined : "Check it with the parents' families, so nobody is left out." });
  if (!easy) todo("budget", 49, "Agree on a budget and who pays for what", { note: "The Costs part adds it up and splits it." });
  if (gifts === "none") todo("no-gifts", 37, "Say \"No gifts\" on the invitation");
  else if (planner === "surprise") {
    // Linking a registry emails its owners, who'd find out.
    todo("registry", 37, "Put the registry in the gift note", { note: "Paste its link there. Don't link the registry itself: Regibee emails its owners when you do." });
  } else todo("registry", 37, "Put the registry on the invitation");
  todo("diet", 36, "Ask about allergies on the RSVP", { note: "Turn on the food question before you send the invitations." });
  todo("invite", 35, "Send the invitations", { priority: "high", note: "Ask for replies two weeks before the party. Say where to park." });
  if (place === "outdoors") {
    todo("rentals", 28, "Book the tables and chairs", { supplies: ["seat.chairs", "seat.tables"] });
    todo("rain", 10, "Decide what you'll do if it rains", { note: "A canopy, a garage or a home close by." });
  }
  if (potluck) todo("potluck", 28, "Ask guests to bring a dish", { supplies: food, note: choices.dishSignup ? "The dishes are on the sign-up sheet. See who has taken what." : "Open a dish under Supplies and choose \"Ask guests to bring it\"." });
  if (oneOrder) todo("catering", 21, "Order the food, the cake and the drinks", { supplies: [...food, "food.cake", ...drinks], note: "One store can often do all of it. Ask if they deliver, and when they need the final count." });
  else if (ordering) todo("catering", 21, "Order the food", { supplies: food, note: "Ask when they need the final count." });
  if (restaurant) todo("menu", 21, "Choose the menu", { supplies: drinks, note: "Ask them to leave out the foods in the pregnancy note." });
  if (must.has("toast")) todo("toast", 21, "Ask someone to give a toast", { note: "Two minutes is plenty. It goes with the cake." });
  if (easy) todo("shop", 14, "Order everything else at once", { supplies: [...tableware, ...decor, ...activityKeys, ...box], note: "One online order can cover most of it." });
  else todo("decor", 21, "Order the decorations", { supplies: decor });
  if (place === "home" && !easy) todo("borrow", 14, "Borrow tables and chairs", { supplies: seating });
  if (!oneOrder) todo("cake", 14, "Order the cake", { supplies: ["food.cake"] });
  if (!easy) todo("replies", 14, "Remind guests who haven't replied");
  if (activityKeys.length > 0 && !easy) todo("activities", 12, choices.favors ? "Get things for the activities and favors" : "Get things for the activities", { supplies: activityKeys });
  if (easy) todo("helpers", 14, "Ask two people to help on the day", { priority: "high", supplies: place === "home" ? seating : [], note: `${place === "home" ? "One brings extra chairs and a folding table. " : ""}Give one the food and one the setup, so you can sit down.` });
  else todo("helpers", 10, "Ask two people to help on the day", { note: gifts === "open" ? "One writes down who gave what. One takes photos." : "One looks after the food. One takes photos." });
  todo("count", 7, "Check the final count", { priority: "high", note: "Then update the amounts and tell anyone you ordered from." });
  if (!easy && (place === "hall" || restaurant || ordering)) todo("confirm", 6, "Confirm the bookings", { note: "The time, the count and who to call on the day." });
  if (!restaurant && !easy) todo("dry", 6, "Buy plates, cups and napkins", { supplies: tableware });
  if (must.has("video")) todo("video", 3, "Try the video call", { note: "Add its link to the event. Test it with whoever is joining, and pick who holds the phone." });
  if (must.has("kids")) todo("kids", 3, "Pick a corner for the kids");
  if (!easy) todo("playlist", 4, "Make a playlist", { priority: "low" });
  if (!easy) todo("box", 3, "Pack a box for the day", { supplies: box });
  if (!restaurant && !oneOrder) todo("groceries", 2, making ? "Buy the groceries and drinks" : "Buy the drinks", { supplies: making ? [...food, ...drinks, "food.ice"] : [...drinks, "food.ice"] });
  if (making) todo("cook", 1, "Make what you can ahead", { note: menu === "bites" ? "Bake the quiches and cut the vegetables. Make the sandwiches on the day." : menu === "brunch" ? "Put the egg bakes together and bake them on the day. Cut the fruit." : menu === "meal" ? "Cook the chicken and put the pasta together. Dress the salad on the day." : "Bake everything. Put the cheese out on the day." });
  if (must.has("quiet")) todo("quiet", 1, "Set aside a quiet spot to rest", { note: "A chair with a back, water, and away from the music." });
  if (place === "home" && !easy) todo("tidy", 1, "Tidy up and clear a spot for coats and gifts");
  // With no trip for groceries, the ice is all that's left to pick up.
  if (oneOrder) todo("setup", 1, "Pick up ice and set up what you can", { supplies: ["food.ice"] });
  else if (!restaurant && place !== "hall") todo("setup", 1, "Set up tables and decorations", { note: place === "outdoors" ? "Or early on the day, if it can't stay out." : undefined });
  if (gifts === "open" && planner !== "parents" && !easy) todo("gift-log", -1, "Give the parents the list of who gave what");
  if (place === "outdoors") todo("return", -1, "Take back what you rented and borrowed", { supplies: seating });
  else if (place === "home" && !easy) todo("return", -2, "Take back what you borrowed", { supplies: seating });
  if (parents) todo("thanks", -14, gifts === "none" ? "Thank everyone who came" : "Send the thank-yous");
  if (planner === "both") todo("thanks-helpers", -3, "Thank everyone who helped");
  else if (!parents) todo("thanks", -3, "Thank everyone who helped");
  if (skip.has("posting")) todo("posting", 36, "Ask guests not to post photos", { note: "Add a line to the invitation before you send it." });
  // What a host typed is a to-do of its own, so it isn't forgotten.
  for (const words of choices.mustWords) todo(`want.${wordsKey(words)}`, 21, words, { priority: "high", note: "It has to be there." });

  // ── The day ──
  const schedule: ReadyTime[] = [];
  // An activity's supplies come with the activity, so they aren't named again here.
  const at = (key: string, fromStart: number, label: string, uses: string[] = [], playing: ReadyActivity[] = []) =>
    schedule.push({ key: `time.${key}`, fromStart, label, supplies: uses, activities: playing.map((a) => activityKey(a.id)), until: null });
  at("setup", restaurant ? -30 : place === "hall" || easy ? -90 : -150, restaurant ? "Put out the decorations" : "Set up the room, the food table and the gift table", decor);
  if (!restaurant && !oneOrder) at("cake-pickup", place === "hall" ? -75 : -120, "Pick up the cake", ["food.cake"]);
  if (oneOrder) at("food-pickup", -60, "Food and cake arrive, or someone picks them up", [...food, "food.cake"]);
  else if (ordering) at("food-pickup", -60, "Food arrives, or someone picks it up", food);
  if (making && menu !== "dessert") at("heat", -60, "Heat and plate the food", food);
  if (!restaurant) at("food-out", -20, "Put out the food and ice the drinks", ["food.drinks", "food.ice"]);
  at("breathe", -10, "Sit down for ten minutes");

  const end = hours * 60;
  const timed = activities.filter((a) => a.minutes > 0);
  const allParty = activities.filter((a) => a.minutes === 0 && !a.withGifts);
  const arrival = planner === "surprise" ? 40 : 20;
  const cakeTime = menu === "dessert" ? 30 : 10;
  // One to two minutes a gift, and some guests give one together.
  const giftTime = gifts === "open" ? giftMinutes(n) : 0;
  const photoTime = must.has("group-photo") ? 5 : 0;
  const busy = arrival + EATING[menu] + timed.reduce((sum, a) => sum + a.minutes, 0) + photoTime + cakeTime + giftTime + 10;
  // A party of four hours or more runs like one of three, and ends with time to talk.
  const spare = Math.max(Math.min(end, 180) - busy, 0);
  // Time left over goes to arriving and eating first, then to talking.
  const arriving = arrival + (spare >= 30 ? 10 : 0);
  const longerMeal = EATING[menu] > 0 ? fives(Math.min(spare / 2, 15)) : 0;

  at("arrive", 0, planner === "surprise" ? "Guests arrive and hide" : "Guests arrive and get a drink");
  if (planner === "surprise") at("surprise", 30, "The guest of honor arrives");
  schedule.push(...allParty.map((activity) => activityTime(activity, 0)));
  let now = arriving;
  if (EATING[menu] > 0) {
    at("food", now, MENU_TIME[menu], restaurant ? ["food.restaurant"] : food);
    now += EATING[menu] + longerMeal;
  }
  for (const activity of timed) {
    schedule.push(activityTime(activity, now));
    now += activity.minutes;
  }
  // Before the cake, while everyone is still there.
  if (photoTime > 0) at("group-photo", now, "Group photo");
  now += photoTime;
  at("cake", now, menu === "dessert" ? "Dessert, cake and a toast" : "Cake and a toast", menu === "dessert" ? ["food.cake", ...food] : ["food.cake"]);
  now += cakeTime;
  if (gifts === "open") {
    const bingo = activities.find((a) => a.withGifts);
    at("gifts", now, bingo ? `Open gifts and play ${bingo.name}` : "Open gifts", ["day.gift-log"], bingo ? [bingo] : []);
    now += giftTime;
  }
  const goodbye = Math.max(end - 10, now);
  if (goodbye - now >= 15) at("mingle", now, "Time to talk and take photos");
  at("goodbye", goodbye, prizes > 0 ? "Give out prizes and say goodbye" : "Thank everyone and say goodbye");
  at("cleanup", goodbye + 10, restaurant ? "Pack up the gifts and decorations" : "Clean up");

  // ── Notes ──
  const chosen = (options: Option<string>[], picked: Set<string>, words: string[]) => [...options.filter((o) => picked.has(o.value)).map((o) => o.label), ...words];
  const wanted = chosen(MUST_OPTIONS, must, choices.mustWords);
  const skipped = chosen(SKIP_OPTIONS, skip, choices.skipWords);
  const foodSafety = [
    "Skip raw-milk cheese, and soft cheese like queso fresco unless it's cooked. Skip cold cuts, refrigerated smoked fish, raw fish, raw sprouts and store-made deli salads.",
    "Fine: hard cheese, cream cheese, and mozzarella or feta made with pasteurized milk. So are salads you make yourself.",
    "Put food away after 2 hours, or 1 hour when it's hotter than 90°F.",
    "From the CDC and the FDA.",
  ].join("\n");
  const notes: ReadyNote[] = [
    ...(wanted.length > 0 ? [{ key: "note.must", title: "What has to be there", body: wanted.join("\n") }] : []),
    ...(skipped.length > 0 ? [{ key: "note.skip", title: "What to skip", body: skipped.join("\n") }] : []),
    {
      key: "note.food-safety",
      title: "Food to skip in pregnancy",
      body: `${foodSafety} ${planner === "parents" ? "Ask your doctor about anything else." : "Ask the guest of honor what else they skip."}`,
      tell: { part: "food", body: foodSafety },
    },
    {
      key: "note.honor",
      title: planner === "parents" ? "Take it easy on the day" : "Looking after the guest of honor",
      body: "A comfortable chair, water and a snack close by, and a bathroom that's easy to get to. No games about anyone's size or weight. Leave gaps to rest.",
    },
    {
      key: "note.kind",
      title: "Being kind to every guest",
      body: "A shower can be hard for someone who has lost a baby or is trying for one. Let people skip any game, and don't ask guests when they're having kids. A card works for anyone who'd rather not come.",
    },
  ];
  if (gifts === "open") notes.push({ key: "note.gifts", title: "Opening gifts", body: `Plan on one to two minutes each. One person hands gifts over, and one writes down who gave what.${n > 25 ? " With this many guests, open some now and the rest later." : ""}` });
  if (place === "outdoors") notes.push({ key: "note.weather", title: "Heat and rain", body: "Put chairs in the shade, keep food in coolers until it's time to eat, and have water out from the start. Choose the rain plan before the last week, so you can tell guests." });

  return {
    theme: { name: theme.name, colors: theme.colors, note: theme.note },
    groups: [FOOD, TABLEWARE, SEATING, DECOR, ACTIVITIES, DAY_BOX].filter((group) => supplies.some((s) => s.group === group)),
    supplies,
    todos: todos.sort((a, b) => b.daysBefore - a.daysBefore),
    activities: doing,
    schedule: schedule.sort((a, b) => a.fromStart - b.fromStart),
    notes,
    over: Math.max(now + 10 - end, 0),
  };
}

// ── For the Planning tab ─────────────────────────────────────

function activitiesFor(choices: ShowerChoices): ReadyActivity[] {
  return SHOWER_ACTIVITIES.filter((a) => (!a.withGifts || choices.gifts === "open") && (a.kind !== "game" || !choices.skip.includes("games")));
}

const toggled = (list: string[], value: string) => (list.includes(value) ? list.filter((other) => other !== value) : [...list, value]);

/** What changes with how much a host wants to do. What they picked themselves stays. */
function withEffort(choices: ShowerChoices, effort: ShowerEffort): Partial<ShowerChoices> {
  const usual = JSON.stringify(choices.activities) === JSON.stringify(usualActivities(choices.hours, choices.effort));
  const cooking = (much: ShowerEffort): ShowerCooking => (much === "easy" ? "order" : "make");
  return {
    effort,
    ...(usual && { activities: usualActivities(choices.hours, effort) }),
    ...(choices.cooking === cooking(choices.effort) && { cooking: cooking(effort) }),
  };
}

/** What a friend can text the parents, or their partner when it's a surprise. The answers go on the setup screen. */
function questionsFor({ planner }: ShowerChoices): ReadyQuestions | null {
  if (planner === "parents") return null;
  const secret = planner === "surprise";
  const [you, your] = secret ? ["they", "their"] : ["you", "your"];
  return {
    who: secret ? "their partner" : "the parents",
    title: "Baby shower questions",
    text: [
      secret ? "I'm planning a surprise baby shower and want to get it right. Can you help with a few questions?" : "I'm helping plan your baby shower and want it to feel like yours. A few questions:",
      `1. What has to be there? A food, a person, a tradition, anything.`,
      `2. What would ${you} skip? Games, opening gifts in front of everyone, photos online?`,
      `3. Who should be on the guest list?`,
      `4. Any foods to avoid?`,
      `5. Which days work for ${secret ? "them" : you}, at least a month before ${your} due date?`,
      ...(secret ? ["Please keep it a secret!"] : []),
    ].join("\n"),
  };
}

export const SHOWER: ReadyPlanKind<ShowerChoices> = {
  id: "baby_shower",
  title: "Your shower, already planned",
  intro: "Here's a baby shower planned from the invitations to the thank-yous. Use it as a guide. Change anything now, or anytime later.",
  occasion: "baby",
  favorsLabel: "Favors for guests to take home",
  themes: SHOWER_THEMES,
  activities: SHOWER_ACTIVITIES,
  activitiesFor,
  start: startingChoices,
  read: readChoices,
  store: storeChoices,
  plan: (choices) => tuned(showerPlan(choices), choices),
  line: choicesLine,
  questions: questionsFor,
  players: (choices) => choices.people,
  resize: (choices, count) => {
    const next = peopleToPlanFor(choices, count);
    return next === null ? null : { choices: { ...choices, people: next }, coming: String(count.coming), planned: String(choices.people) };
  },
  fields: (choices) => [
    {
      look: "segments",
      step: "basics",
      label: "How much do you want to do?",
      options: EFFORT_OPTIONS.map((option) => {
        const count = showerPlan({ ...choices, ...withEffort(choices, option.value) }).todos.length;
        return { ...option, sub: option.value === "easy" ? `About ${count} to-dos. Order the food, and leave out the extras.` : `About ${count} to-dos, with more to make and decorate.` };
      }),
      value: choices.effort,
      set: (value) => withEffort(choices, value as ShowerEffort),
    },
    { look: "pictures", step: "basics", label: "Where", options: PLACE_OPTIONS, value: choices.place, set: (value) => ({ place: value as ShowerPlace }) },
    { look: "number", step: "basics", label: "About how many people", value: choices.people, min: 2, max: 200, set: (people) => ({ people }) },
    {
      look: "hours",
      step: "basics",
      label: "How long",
      options: HOURS_OPTIONS,
      value: choices.hours,
      // A longer or shorter party gets the usual activities for it, until a host picks their own.
      set: (hours) => {
        const usual = JSON.stringify(choices.activities) === JSON.stringify(usualActivities(choices.hours, choices.effort));
        return { hours, ...(usual && { activities: usualActivities(hours, choices.effort) }) };
      },
    },
    hostsField(choices.planner, { value: "parents", label: "The parents", picture: "host-parents" }, (planner) => ({ planner })),
    {
      look: "words",
      step: "wants",
      label: "What has to be there?",
      options: MUST_OPTIONS.map((option) => ({ ...option, on: choices.must.includes(option.value) })),
      set: (value) => ({ must: toggled(choices.must, value) }),
      words: choices.mustWords,
      setWords: (words) => ({ mustWords: readWords(words) }),
      placeholder: "Grandma's lemon cake",
    },
    {
      look: "words",
      step: "wants",
      label: "What would you skip?",
      // Opening gifts is a choice of its own later on, so this one picks it there.
      options: [...SKIP_OPTIONS.map((option) => ({ ...option, on: choices.skip.includes(option.value) })), { value: OPENING_GIFTS, label: "Opening gifts in front of everyone", on: choices.gifts !== "open" }],
      set: (value) => (value === OPENING_GIFTS ? { gifts: choices.gifts === "open" ? "later" : "open" } : { skip: toggled(choices.skip, value) }),
      words: choices.skipWords,
      setWords: (words) => ({ skipWords: readWords(words) }),
      placeholder: "Pink and blue",
    },
    { look: "pictures", step: "food", label: "Food", options: MENU_OPTIONS, value: choices.menu, set: (value) => ({ menu: value as ShowerMenu }) },
    ...(choices.place === "restaurant"
      ? []
      : [
          {
            look: "segments" as const,
            step: "food" as const,
            label: "Who makes it",
            options: COOKING_OPTIONS,
            value: choices.cooking,
            set: (value: string) => ({ cooking: value as ShowerCooking }),
            check:
              choices.cooking === "potluck"
                ? { label: "Put the dishes on the sign-up sheet", hint: "Guests see it on the invitation.", on: choices.dishSignup, set: (dishSignup: boolean) => ({ dishSignup }) }
                : undefined,
          },
        ]),
    {
      look: "pictures",
      step: "gifts",
      label: "Gifts",
      options: GIFTS_OPTIONS.map((option) => (option.value === "open" ? { ...option, sub: `Takes about ${giftMinutes(choices.people)} minutes` } : option)),
      value: choices.gifts,
      set: (value) => ({ gifts: value as ShowerGifts }),
    },
  ],
};
