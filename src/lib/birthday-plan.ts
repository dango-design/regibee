// The ready-made plans for birthdays: a kid's party and an adult's, each made
// from a few choices. src/lib/ready-plan.ts puts one on the event's plan and
// changes it later, the same way as a baby shower's (src/lib/shower-plan.ts).
//
// Where it comes from, read in December 2026.
//
// A kid's party:
// - How long, by age: PBS KIDS (about 90 minutes at 3, two hours at 4 and 5,
//   no more than two and a half at 6 to 8), the American Academy of Pediatrics
//   (under 90 minutes for toddlers, 2 to 3 hours for school age, and 10 to 15
//   minutes a game) and Eventifai (1 to 1.5 hours at 1 to 3, 3 to 4 at 10 to 12).
//   https://www.pbs.org/parents/thrive/age-by-age-birthday-party-guide
//   https://www.healthychildren.org/English/family-life/power-of-play/Pages/playful-birthday-party-ideas-and-tips-for-young-children.aspx
//   https://www.eventifai.com/planning-guides/how-long-should-a-kids-birthday-party-last-by-age-group
// - What to play at each age, and opening gifts after the party at 2 and 3: PBS KIDS, above.
// - Parents staying, and goody bags being optional:
//   https://www.romper.com/life/kids-birthday-party-etiquette-opening-gifts-goody-bags-more
// - When to do what: PBS KIDS and Cozi (place at 4 to 8 weeks, invitations and
//   cake at 2 to 4, food in the last days).
//   https://www.pbs.org/parents/thrive/your-birthday-party-timeline
//   https://www.cozi.com/blog/complete-kids-birthday-party-checklist
// - Slices of pizza by age: https://www.3play.com/how-much-pizza-do-you-really-need-for-a-kids-party/
// - Prices: Chuck E. Cheese's 2026 guide ($100 to $300 for a party at home,
//   $25 to $35 for a sheet cake, $3 to $6 for a goody bag) and Plano Moms
//   ($25 to $50 a child at a venue).
//   https://www.chuckecheese.com/birthday-party-cost/
//   https://planomoms.com/kids-birthday-parties-cost-in-plano/
//
// Safety for kids. Read these again before changing a note, a dish or an
// activity's ages, and move SAFETY_CHECKED:
// - Foods that choke, to keep from children under 4, and the half-inch pieces: the AAP and the CDC.
//   https://www.healthychildren.org/English/health-issues/injuries-emergencies/Pages/Choking-Prevention.aspx
//   https://www.cdc.gov/infant-toddler-nutrition/foods-and-drinks/choking-hazards.html
// - No honey before 12 months, and no added sugar before 24: the CDC.
//   https://www.cdc.gov/infant-toddler-nutrition/foods-and-drinks/foods-and-drinks-to-avoid-or-limit.html
// - Balloons and children under 8: the CPSC. https://www.cpsc.gov/s3fs-public/5087.pdf
// - Allergies: FARE's nine allergens, and the Academy of Nutrition and Dietetics.
//   https://www.foodallergy.org/living-food-allergies/food-allergy-essentials/common-allergens
//   https://www.eatright.org/health/health-conditions/allergies-and-intolerances/easy-ways-to-make-your-childs-birthday-an-allergysafe-bash
// - Watching children near water: the CDC. https://www.cdc.gov/drowning/prevention/index.html
// - Trampolines and children under 6: the AAP.
//   https://www.healthychildren.org/English/safety-prevention/at-play/Pages/Trampolines-What-You-Need-to-Know.aspx
//
// An adult's party:
// - How long: Evite says four hours, party.pro two, and dinners longer. So it starts at three.
//   https://www.evite.com/blog/etiquette/how-long-should-a-party-run/
//   https://party.pro/time/
// - When to do what: Vistaprint (start two months out, buy drinks the week before).
//   https://www.vistaprint.com/hub/birthday-party-planning-checklist
// - Food: the Old Farmer's Almanac (two or three tacos and a quarter pound of
//   filling each). Ten small bites each when there's no meal, as for a shower.
//   https://www.almanac.com/party-planner-cooking-crowd
// - Drinks: America's Test Kitchen. One for each hour and one more, with beer
//   and wine half each, and five glasses to a bottle of wine.
//   https://www.americastestkitchen.com/articles/6701-how-much-alcohol-should-i-buy-for-a-party
// - Getting home after drinking: the CDC. https://www.cdc.gov/impaired-driving/what-you-can-do/index.html
// - Prices: Peerspace's survey of 1,000 adults, with a median of $500.
//   https://www.peerspace.com/resources/birthday-parties-how-to-plan/
//
// For both: how long food can stay out, and burgers cooked to 160°F, from the
// CDC. https://www.cdc.gov/food-safety/prevention/index.html
//
// Each price here is a rough guess fitted to those, so screens always say "about".
//
// Never change a `key`: saved plans find their rows by it. Change the words or
// the numbers and only new plans, and rows no host has edited, get them. A row
// that means the same as one in another kind's plan has the same key.
//
// Only shared files here.

import type { Headcount, PlanStarterChoices, TodoPriority } from "./event-planning.ts";
import { lookForScene, lookOf, readLook } from "./plan-looks.ts";
import {
  ACTIVITIES,
  DAY_BOX,
  DECOR,
  FOOD,
  SEATING,
  TABLEWARE,
  dollars,
  fives,
  hostsField,
  labelOf,
  partyHours,
  people,
  pickOption,
  readShared,
  storedChoices,
  tuned,
  type Option,
  type ReadyActivity,
  type ReadyChoices,
  type ReadyNote,
  type ReadyPlan,
  type ReadyPlanKind,
  type ReadyStart,
  type ReadySupply,
  type ReadyTheme,
  type ReadyTime,
  type ReadyTodo,
} from "./ready-plan.ts";

export const SAFETY_CHECKED = "2026-12-19";

type Gifts = "open" | "later" | "none";

const GIFTS_OPTIONS: Option<Gifts>[] = [
  { value: "open", label: "Open them at the party", picture: "gifts-open" },
  { value: "later", label: "Open them later", picture: "gifts-later", sub: "Guests leave them wrapped" },
  { value: "none", label: "No gifts", picture: "gifts-none", sub: "Say so on the invitation" },
];
/** The same, saying how long opening them there takes. */
const giftsOptions = (minutes: number) => GIFTS_OPTIONS.map((option) => (option.value === "open" ? { ...option, sub: `Takes about ${minutes} minutes` } : option));

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const clamp = (count: number, min: number, max: number) => Math.min(Math.max(Math.round(count), min), max);
const lowerFirst = (text: string) => `${text.charAt(0).toLowerCase()}${text.slice(1)}`;

const FIRST_TEN = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];

/** The age in a title like "Jordan's 6th Birthday", "Max Turns 30" or "Sam's First Birthday", or null. */
export function ageInTitle(title: string | undefined): number | null {
  const text = (title ?? "").toLowerCase();
  const found =
    /\b(?:turns|turning|is)\s+(\d{1,3})\b/.exec(text) ?? /\b(\d{1,3})(?:st|nd|rd|th)\b/.exec(text) ?? /\b(?:big|sweet)\s+(\d{1,3})\b/.exec(text);
  const age = found ? Number(found[1]) : FIRST_TEN.findIndex((word) => new RegExp(`\\b${word} birthday\\b`).test(text)) + 1;
  return age >= 1 && age <= 110 ? age : null;
}

// ── Building either plan ─────────────────────────────────────

/** The rows of a plan being made, and short ways to add each kind. */
function startPlan() {
  const supplies: ReadySupply[] = [];
  const todos: ReadyTodo[] = [];
  const schedule: ReadyTime[] = [];
  const notes: ReadyNote[] = [];
  return {
    supplies,
    todos,
    schedule,
    notes,
    /** Adds a supply and gives back its key. */
    supply: (key: string, group: string, label: string, more: Partial<Omit<ReadySupply, "key" | "group" | "label">> = {}) => {
      supplies.push({ key, group, label, quantity: null, perGuest: false, source: "buy", estimate: null, note: null, askGuests: false, ...more });
      return key;
    },
    todo: (key: string, daysBefore: number, label: string, more: { note?: string; priority?: TodoPriority; supplies?: string[] } = {}) => {
      todos.push({ key: `todo.${key}`, label, daysBefore, priority: more.priority ?? "medium", note: more.note ?? null, supplies: more.supplies ?? [] });
    },
    at: (key: string, fromStart: number, label: string, uses: string[] = []) => {
      schedule.push({ key: `time.${key}`, fromStart, label, supplies: uses });
    },
    note: (key: string, title: string, body: string) => {
      notes.push({ key: `note.${key}`, title, body });
    },
    finish: (theme: ReadyTheme, over: number): ReadyPlan & { over: number } => ({
      theme: { name: theme.name, colors: theme.colors, note: theme.note },
      groups: [FOOD, TABLEWARE, SEATING, DECOR, ACTIVITIES, DAY_BOX].filter((group) => supplies.some((s) => s.group === group)),
      supplies,
      todos: todos.sort((a, b) => b.daysBefore - a.daysBefore),
      schedule: schedule.sort((a, b) => a.fromStart - b.fromStart),
      notes,
      over: Math.max(over, 0),
    }),
  };
}
type Draft = ReturnType<typeof startPlan>;

/** Plates, cups, chairs and tables, for a place that has none of its own. */
function addTable(draft: Draft, place: "home" | "outdoors" | "hall", n: number, tables: number) {
  const { supply } = draft;
  const extra = Math.ceil(n * 1.1);
  const tableware = [
    supply("ware.plates", TABLEWARE, "Plates, for food and for cake", { quantity: extra * 2, estimate: dollars(extra * 2 * 0.2) }),
    supply("ware.cups", TABLEWARE, "Cups", { quantity: n * 2, estimate: dollars(n * 2 * 0.12) }),
    supply("ware.forks", TABLEWARE, "Forks and spoons", { quantity: extra * 2, estimate: dollars(extra * 2 * 0.08) }),
    supply("ware.napkins", TABLEWARE, "Napkins", { quantity: n * 3, estimate: dollars(n * 3 * 0.05) }),
  ];
  supply("ware.serving", TABLEWARE, "Platters and serving spoons", { source: "borrow" });
  const outdoors = place === "outdoors";
  const from: Partial<ReadySupply> = outdoors ? { source: "rent" } : place === "hall" ? { source: null, note: "Ask if the hall has them." } : { source: "borrow" };
  const seating = [
    supply("seat.chairs", SEATING, "Chairs", { quantity: n, perGuest: true, ...from, estimate: outdoors ? dollars(n * 3) : null }),
    supply("seat.tables", SEATING, "Folding tables", {
      quantity: tables,
      ...from,
      estimate: outdoors ? tables * 12 : null,
      note: place === "hall" ? "Ask if the hall has them. One is for food." : "One is for food.",
    }),
  ];
  if (outdoors) {
    seating.push(supply("seat.canopy", SEATING, "Pop-up canopies", { quantity: Math.ceil(n / 15), source: "borrow", note: "For shade or rain." }));
    supply("seat.coolers", SEATING, "Coolers", { quantity: Math.max(1, Math.ceil(n / 15)), source: "borrow" });
  }
  return { tableware, seating };
}

/** What the activities take, and their to-dos. Gives back each one's supplies, by its id. */
function addActivities(draft: Draft, activities: ReadyActivity[], players: number, prizes: string, favors: { label: string; note: string; each: number } | null) {
  const { supply, todo } = draft;
  const needsOf = new Map<string, string[]>();
  for (const activity of activities) {
    needsOf.set(
      activity.id,
      activity.needs(players).map((need, i) =>
        supply(`activity.${activity.id}.${i + 1}`, ACTIVITIES, need.label, {
          quantity: need.quantity,
          perGuest: need.perGuest ?? false,
          source: need.source ?? "buy",
          estimate: need.estimate === undefined ? null : dollars(need.estimate),
          note: `For ${activity.name}`,
        }),
      ),
    );
    if (activity.todo) todo(`activity.${activity.id}`, activity.todo.daysBefore, activity.todo.label, { note: activity.todo.note });
  }
  const keys = [...needsOf.values()].flat();
  if (activities.some((a) => a.pens)) keys.push(supply("activity.pens", ACTIVITIES, "Pens", { quantity: players, estimate: 6 }));
  const winners = activities.filter((a) => a.prize).length;
  if (winners > 0) keys.push(supply("activity.prizes", ACTIVITIES, "Small prizes", { quantity: winners, estimate: winners * 8, note: prizes }));
  if (favors) keys.push(supply("activity.favors", ACTIVITIES, favors.label, { quantity: players, estimate: dollars(players * favors.each), note: favors.note }));
  return { needsOf, keys, winners };
}

/** "All party long: Memory jar, Photo corner", when it fits on a row. */
function allPartyLabel(activities: ReadyActivity[]): string {
  const names = `All party long: ${activities.map((a) => a.name).join(", ")}`;
  return names.length <= 100 ? names : "Start the activities that run all party";
}

const ALLERGIES = "Ask every guest. The most common are milk, eggs, peanuts, tree nuts, wheat, soy, fish, shellfish and sesame.";
const KEEP_FOOD = "Put food away after 2 hours, or 1 hour when it's hotter than 90°F.";

// ── A kid's birthday ─────────────────────────────────────────

export type KidAge = "1-2" | "3-5" | "6-8" | "9-12" | "13-17";
export type KidsPlace = "home" | "outdoors" | "hall" | "venue";
export type KidsMenu = "pizza" | "sandwiches" | "cookout" | "snacks";

export interface KidsChoices extends ReadyChoices {
  kids: number;
  /** The hosts included. */
  adults: number;
  age: KidAge;
  /** Whether parents stay or drop their kids off. */
  parents: "stay" | "drop";
  hours: 1.5 | 2 | 2.5 | 3;
  place: KidsPlace;
  menu: KidsMenu;
  gifts: Gifts;
}

export const KID_AGES: Option<KidAge>[] = [
  { value: "1-2", label: "1 to 2" },
  { value: "3-5", label: "3 to 5" },
  { value: "6-8", label: "6 to 8" },
  { value: "9-12", label: "9 to 12" },
  { value: "13-17", label: "Teens" },
];
export const KIDS_PLACES: Option<KidsPlace>[] = [
  { value: "home", label: "At a home", picture: "place-home" },
  { value: "outdoors", label: "Park or yard", picture: "place-outdoors" },
  { value: "hall", label: "Hall or event space", picture: "place-hall" },
  { value: "venue", label: "A party venue", picture: "place-venue" },
];
export const KIDS_MENUS: Option<KidsMenu>[] = [
  { value: "pizza", label: "Pizza", picture: "food-pizza" },
  { value: "sandwiches", label: "Sandwiches", picture: "food-sandwiches" },
  { value: "cookout", label: "Cookout", picture: "food-cookout" },
  { value: "snacks", label: "Cake and snacks", picture: "food-snacks" },
];
export const PARENTS_OPTIONS: Option<KidsChoices["parents"]>[] = [
  { value: "stay", label: "Stay" },
  { value: "drop", label: "Drop off" },
];
const KIDS_HOURS: Option<KidsChoices["hours"]>[] = [
  { value: 1.5, label: "1½ hours" },
  { value: 2, label: "2 hours" },
  { value: 2.5, label: "2½ hours" },
  { value: 3, label: "3 hours" },
];
export { GIFTS_OPTIONS as BIRTHDAY_GIFTS };

export const KIDS_THEMES: ReadyTheme[] = [
  {
    id: "party",
    name: "Cake and bunting",
    scene: "paper-party",
    colors: ["#f9b8b9", "#a0d4cf", "#f6cf6b", "#b79ad6"],
    shades: "Pink, aqua, yellow and purple",
    note: "Bright colors, paper flags and a big cake.",
    table: { label: "Paper streamers for the tables", estimate: 8 },
    wall: { label: "Paper flag banner", estimate: 8 },
    cake: "Sprinkles on top",
  },
  {
    id: "dinosaurs",
    name: "Dinosaur valley",
    scene: "print-dinosaurs",
    colors: ["#548467", "#a0e4d4", "#8d6bb0", "#ff9f5a"],
    shades: "Green, mint and orange",
    note: "Dinosaurs, palm leaves and a volcano.",
    table: { label: "Palm leaves and toy dinosaurs for the tables", estimate: 14 },
    wall: { label: "Paper footprints and dinosaurs to hang", estimate: 8 },
    cake: "A dinosaur on top",
  },
  {
    id: "space",
    name: "Paper planets",
    scene: "paper-space",
    colors: ["#2f3172", "#d9c8f0", "#ff9f5a", "#f6cf6b"],
    shades: "Deep blue, lilac and gold",
    note: "Rockets, planets and stars.",
    table: { label: "Foil stars for the tables", estimate: 8 },
    wall: { label: "Paper planets to hang", estimate: 10 },
    cake: "A rocket on top",
  },
  {
    id: "ocean",
    name: "Under the sea",
    scene: "paper-ocean",
    colors: ["#93c4e8", "#2c6d75", "#cecaa3", "#ff9f8a"],
    shades: "Blue, sand and coral",
    note: "Whales, waves and fish.",
    table: { label: "Blue paper waves for the tables", estimate: 8 },
    wall: { label: "Paper fish and whales to hang", estimate: 10 },
    cake: "A whale on top",
  },
  {
    id: "woodland",
    name: "Woodland friends",
    scene: "paper-woodland",
    colors: ["#8fa98f", "#f3ead8", "#c8743c", "#6b4a32"],
    shades: "Sage, cream and rust",
    note: "Foxes, bears and bunnies in the trees.",
    table: { label: "Greenery for the tables", estimate: 12 },
    wall: { label: "Paper foxes and bears to hang", estimate: 8 },
    cake: "Paper animals on top",
  },
  {
    id: "pool",
    name: "Pool party",
    scene: "paper-pool",
    colors: ["#38a4bb", "#f9b8b9", "#ffd98a", "#ffffff"],
    shades: "Pink, yellow and pool blue",
    note: "Pool floats, palm leaves and stripes. A sprinkler works too.",
    table: { label: "Beach balls and paper umbrellas", estimate: 12 },
    wall: { label: "Paper palm leaves to hang", estimate: 8 },
    cake: "A beach ball on top",
  },
  {
    id: "sports",
    name: "On the court",
    scene: "paper-court",
    colors: ["#348099", "#ff9f5a", "#e2f0ea", "#f6cf6b"],
    shades: "Blue, orange and yellow",
    note: "Balls, nets and team colors. Pick their favorite sport.",
    table: { label: "Balls and cones for the tables", estimate: 10 },
    wall: { label: "Paper pennants to hang", estimate: 8 },
    cake: "Their favorite ball on top",
  },
  {
    id: "movies",
    name: "Movie night",
    scene: "print-movies",
    colors: ["#1f3f60", "#c73e3a", "#f7f3e6", "#f6cf6b"],
    shades: "Red, cream and navy",
    note: "Blankets, pillows and a movie they pick.",
    table: { label: "Striped snack boxes", estimate: 10 },
    wall: { label: "Paper tickets and film reels to hang", estimate: 8 },
    cake: "Tickets and stars on top",
  },
  {
    id: "campfire",
    name: "Around the campfire",
    scene: "painted-campfire",
    colors: ["#1c4260", "#364643", "#ffb37a", "#f3ead8"],
    shades: "Forest green, navy and orange",
    note: "Tents, lanterns and stories, outside or in the living room.",
    table: { label: "Battery lanterns for the tables", estimate: 15 },
    wall: { label: "String lights", estimate: 10 },
    cake: "A little tent on top",
  },
  {
    id: "simple",
    name: "Favorite colors",
    scene: null,
    colors: ["#93c4e8", "#f6cf6b", "#ff9f8a", "#a0e4d4"],
    shades: "Any colors they like",
    note: "Let them pick two or three colors. Use what you have.",
    table: { label: "Streamers for the tables", estimate: 5 },
    wall: { label: "A banner with their name", estimate: 8 },
    cake: "Plain frosting and candles",
  },
];

export interface KidsActivity extends ReadyActivity {
  ages: KidAge[];
}

const teamsOf = (size: number) => (count: number) => Math.max(2, Math.ceil(count / size));
const tablesOf = teamsOf(4);

// In the order they go on the schedule: something to sit down to first, the liveliest last.
export const KIDS_ACTIVITIES: KidsActivity[] = [
  {
    id: "toys",
    name: "Open play",
    kind: "easy",
    minutes: 0,
    ages: ["1-2"],
    about: "Blocks, soft balls and a tunnel on a mat. At this age they play side by side.",
    how: ["Put a mat down and set the toys out on it.", "Let them go to what they like.", "Sit on the floor with them, and swap a toy when one gets passed over."],
    picture: "toys",
    needs: () => [{ label: "Blocks, soft balls and a tunnel", quantity: null, source: "have" }],
  },
  {
    id: "sand",
    name: "Sand and water table",
    kind: "easy",
    minutes: 0,
    ages: ["1-2", "3-5"],
    about: "Tubs of sand and water with cups and scoops. An adult stays within reach the whole time.",
    how: ["Set the tubs on a towel or outside, at their height.", "Put in the cups and scoops.", "One adult stays within reach until the water is poured out."],
    picture: "sand",
    needs: () => [{ label: "Two tubs, play sand, cups and scoops", quantity: null, estimate: 15 }],
  },
  {
    id: "capsule",
    name: "Time capsule",
    kind: "easy",
    minutes: 0,
    ages: ["1-2", "3-5"],
    about: "Guests write a note to open on an 18th birthday.",
    how: ["Put the cards, pens and box on a table.", "Guests write a note or a guess about the future.", "Tape the box shut and write the date to open it."],
    picture: "capsule",
    pens: true,
    needs: (kids) => [{ label: "Note cards and a box", quantity: kids, estimate: 8 }],
  },
  {
    id: "coloring",
    name: "Coloring table",
    kind: "easy",
    minutes: 0,
    ages: ["3-5", "6-8"],
    about: "Something to do while everyone arrives.",
    how: ["Cover a table and put the pages and crayons out.", "Kids sit down to it as they arrive.", "They take their page home."],
    picture: "coloring",
    needs: (kids) => [
      { label: "Pages to color", quantity: kids * 2, estimate: 4 },
      { label: "Crayons", quantity: tablesOf(kids), estimate: tablesOf(kids) * 1.5 },
    ],
  },
  {
    id: "photos",
    name: "Photo corner",
    kind: "easy",
    minutes: 0,
    ages: ["3-5", "6-8", "9-12", "13-17"],
    about: "A plain wall, good light and a few props.",
    how: ["Hang the backdrop near a window.", "Leave the props in a basket.", "Take one of the whole group before the cake."],
    picture: "photos",
    needs: () => [{ label: "Backdrop and props", quantity: null, estimate: 15 }],
  },
  {
    id: "board-games",
    name: "Board and card games",
    kind: "easy",
    minutes: 0,
    ages: ["6-8", "9-12", "13-17"],
    about: "A few quick ones on a side table, for anyone who wants a break.",
    how: ["Pick games that take ten minutes or less.", "Set them out on a side table.", "Show one group how to play, and others join in."],
    picture: "board-games",
    needs: () => [{ label: "Board and card games", quantity: 4, source: "have" }],
  },
  {
    id: "crowns",
    name: "Decorate a crown",
    kind: "easy",
    minutes: 15,
    ages: ["3-5", "6-8"],
    about: "Paper crowns, stickers and markers. They wear it and take it home.",
    how: ["Write each name on a crown.", "Put out the stickers and markers to share.", "They decorate it, wear it and take it home."],
    picture: "crowns",
    needs: (kids) => [
      { label: "Paper crowns", quantity: kids, estimate: kids * 0.6 },
      { label: "Packs of stickers and washable markers", quantity: tablesOf(kids), estimate: tablesOf(kids) * 4 },
    ],
  },
  {
    id: "cupcakes",
    name: "Decorate cupcakes",
    kind: "easy",
    minutes: 15,
    ages: ["3-5", "6-8", "9-12", "13-17"],
    about: "Plain cupcakes, frosting and sprinkles. They can be the cake, too.",
    how: ["Give everyone a plain cupcake and a spoon of frosting.", "Put the sprinkles in the middle of the table.", "They spread, sprinkle and eat."],
    picture: "cupcakes",
    needs: (kids) => [
      { label: "Plain cupcakes", quantity: kids, estimate: kids * 1.25 },
      { label: "Frosting and sprinkles", quantity: null, estimate: 14 },
    ],
  },
  {
    id: "bracelets",
    name: "Make a bracelet",
    kind: "easy",
    minutes: 20,
    ages: ["6-8", "9-12"],
    about: "Beads, letters and stretchy cord. Keep the beads away from little brothers and sisters.",
    how: ["Cut the cord and tape one end to the table.", "They string on beads and letters.", "An adult ties the knots."],
    picture: "bracelets",
    needs: (kids) => [{ label: "Bracelet beads and cord", quantity: kids, estimate: kids * 1.5 }],
  },
  {
    id: "shirts",
    name: "Tie-dye shirts",
    kind: "easy",
    minutes: 30,
    ages: ["9-12", "13-17"],
    about: "Messy, so do it outside. They go home in a bag to wash the next day.",
    how: ["Cover the ground and put gloves on.", "Twist the shirts, tie them with bands and squeeze on the dye.", "Put each in a bag with a name on it, to wash the next day."],
    picture: "shirts",
    needs: (kids) => [
      { label: "White shirts, in their sizes", quantity: kids, estimate: kids * 4 },
      { label: "Tie-dye kits, with gloves", quantity: Math.ceil(kids / 8), estimate: Math.ceil(kids / 8) * 18 },
      { label: "Zip bags to take them home", quantity: kids, estimate: 4 },
    ],
    todo: { label: "Ask for shirt sizes", daysBefore: 14 },
  },
  {
    id: "songs",
    name: "Songs and dancing",
    kind: "easy",
    minutes: 10,
    ages: ["1-2", "3-5"],
    about: "A few songs they know, with shakers.",
    how: ["Hand out the shakers.", "Play three or four songs they know.", "Do the moves with them."],
    picture: "kids-songs",
    needs: (kids) => [
      { label: "Shakers", quantity: kids, estimate: dollars(kids * 0.8) },
      { label: "Speaker for the songs", quantity: null, source: "have" },
    ],
  },
  {
    id: "bubbles",
    name: "Bubbles",
    kind: "easy",
    minutes: 10,
    ages: ["1-2", "3-5"],
    about: "An adult blows, and the kids chase and pop.",
    how: ["Go outside, or lay a towel down.", "An adult blows, away from faces.", "Everyone chases and pops."],
    picture: "bubbles",
    needs: () => [{ label: "Bubbles and big wands", quantity: null, estimate: 6 }],
  },
  {
    id: "pin",
    name: "Pin the tail",
    kind: "game",
    minutes: 10,
    ages: ["3-5", "6-8"],
    about: "Draw one to match the theme. Anyone who doesn't like a blindfold can close their eyes.",
    how: ["Tape the poster up at their height.", "Each kid turns around once, eyes closed, with a paper tail.", "The closest tail wins, or just look at where they all ended up."],
    picture: "pin",
    needs: (kids) => [{ label: "Paper tails, with a poster and tape", quantity: kids, estimate: 6 }],
  },
  {
    id: "simon",
    name: "Simon Says",
    kind: "game",
    minutes: 10,
    ages: ["3-5", "6-8"],
    about: "Nobody has to be out. Just keep going.",
    how: ["Stand where everyone can see you.", "Say \"Simon says\" and something to do, like hop.", "Now and then leave out \"Simon says\" and see who still does it."],
    picture: "simon",
    needs: () => [],
  },
  {
    id: "freeze",
    name: "Freeze dance",
    kind: "game",
    minutes: 10,
    ages: ["3-5", "6-8"],
    about: "Dance until the music stops, then hold still.",
    how: ["Clear some floor and turn the music up.", "Everyone dances until you pause it.", "They hold still until it starts again."],
    picture: "freeze",
    needs: () => [{ label: "Speaker for the music", quantity: null, source: "have" }],
  },
  {
    id: "trivia",
    name: "Birthday trivia",
    kind: "game",
    minutes: 15,
    ages: ["9-12", "13-17"],
    about: "Ten questions about the birthday kid, in teams.",
    how: ["Write ten questions about the birthday kid.", "Read them out, and each team writes its answers.", "The birthday kid says who's right. The most right wins."],
    picture: "trivia",
    pens: true,
    prize: true,
    needs: (kids) => [{ label: "Answer sheets", quantity: tablesOf(kids), estimate: 3 }],
    todo: { label: "Write 10 trivia questions", daysBefore: 5 },
  },
  {
    id: "hunt",
    name: "Treasure hunt",
    kind: "game",
    minutes: 15,
    ages: ["3-5", "6-8", "9-12"],
    about: "Picture clues for little ones and riddles for big ones, with a treasure at the end to share.",
    how: ["Hide each clue where the one before it leads.", "Read the first one out to everybody.", "They find the treasure together and share it."],
    picture: "hunt",
    needs: () => [{ label: "Clue cards and a treasure to share", quantity: null, estimate: 12 }],
    todo: { label: "Write the treasure hunt clues", daysBefore: 4 },
  },
  {
    id: "obstacles",
    name: "Obstacle course",
    kind: "game",
    minutes: 15,
    ages: ["3-5", "6-8", "9-12"],
    about: "Crawl under, hop over and run around. Pillows and chairs work inside.",
    how: ["Set out things to crawl under, hop over and run around.", "Walk it once so they see the way.", "They go one at a time. Cheer for everybody."],
    picture: "obstacles",
    needs: () => [{ label: "Cones, hoops and a rope", quantity: null, estimate: 15 }],
  },
  {
    id: "relay",
    name: "Relay races",
    kind: "game",
    minutes: 15,
    ages: ["6-8", "9-12"],
    about: "An egg on a spoon, a sack race and a three-legged race.",
    how: ["Make two even teams and mark a start and a turn.", "Each kid goes there and back, then tags the next.", "Play all three races, so more than one team wins."],
    picture: "relay",
    needs: () => [{ label: "Sacks, spoons and plastic eggs", quantity: null, estimate: 14 }],
  },
  {
    id: "minute",
    name: "One-minute games",
    kind: "game",
    minutes: 25,
    ages: ["9-12", "13-17"],
    about: "Stack cups, bounce a ball into a glass or move a cookie from your forehead to your mouth.",
    how: ["Set out each game at its own spot.", "Set a timer for one minute a turn.", "Keep score for each team across all five."],
    picture: "minute",
    prize: true,
    needs: () => [{ label: "Cups, ping-pong balls, straws and cookies", quantity: null, estimate: 15 }],
    todo: { label: "Pick five one-minute games and try them", daysBefore: 5 },
  },
  {
    id: "photo-hunt",
    name: "Photo scavenger hunt",
    kind: "game",
    minutes: 30,
    ages: ["9-12", "13-17"],
    about: "Teams take a photo of each thing on a list. Set where they can go and when to be back.",
    how: ["Give each team a list and a phone.", "Say where they can go and when to be back.", "Look at the photos together. The most things found wins."],
    picture: "photo-hunt",
    prize: true,
    needs: (kids) => [{ label: "Scavenger hunt lists", quantity: tablesOf(kids), estimate: 2 }],
    todo: { label: "Write the scavenger hunt list", daysBefore: 5 },
  },
  {
    id: "karaoke",
    name: "Karaoke",
    kind: "game",
    minutes: 30,
    ages: ["9-12", "13-17"],
    about: "A microphone and lyrics on the TV. Start with a song everyone knows.",
    how: ["Connect the microphone and find lyric videos.", "Start with a song the whole group knows.", "Put out a list to sign up for a turn."],
    picture: "karaoke",
    needs: () => [{ label: "Karaoke microphone", quantity: null, source: "borrow" }],
  },
  {
    id: "water",
    name: "Water games",
    kind: "game",
    minutes: 20,
    ages: ["3-5", "6-8", "9-12"],
    about: "A sprinkler, wet sponges and a bucket relay, outside on a warm day.",
    how: ["Set up on grass, with towels close by.", "Turn on the sprinkler and hand out the sponges.", "For the relay, teams fill a bucket with wet sponges."],
    picture: "water",
    needs: (kids) => [{ label: "Sponges and buckets", quantity: kids, estimate: dollars(kids * 0.8) }],
    todo: { label: "Tell parents to pack a swimsuit and a towel", daysBefore: 5 },
  },
  {
    id: "pinata",
    name: "Piñata",
    kind: "game",
    minutes: 15,
    ages: ["3-5", "6-8", "9-12"],
    about: "One hits while the rest stand well back behind a line. Fill it with stickers and small toys, not hard candy, when anyone is under 4.",
    how: ["Hang it clear of people, and mark a line to stand behind.", "One at a time, smallest first, with everyone else behind the line.", "Take the stick away before anyone picks things up."],
    picture: "pinata",
    needs: (kids) => [
      { label: "Piñata, stick and rope", quantity: 1, estimate: 25 },
      { label: "Things to fill it", quantity: null, estimate: Math.max(8, kids) },
    ],
  },
];

const kidsActivitiesFor = (choices: Pick<KidsChoices, "age">) => KIDS_ACTIVITIES.filter((a) => a.ages.includes(choices.age));

const KIDS_FAVORITES: Record<KidAge, string[]> = {
  "1-2": ["toys", "songs", "bubbles"],
  "3-5": ["coloring", "freeze", "hunt", "bubbles"],
  "6-8": ["coloring", "hunt", "relay", "freeze"],
  "9-12": ["bracelets", "minute", "hunt", "relay"],
  "13-17": ["board-games", "photos", "minute", "photo-hunt"],
};

/** How long each part of a kid's party takes, in minutes. */
function kidsTimes({ age, hours, place, menu, gifts, kids }: KidsChoices) {
  const arrive = 15;
  const eat = place !== "venue" && menu === "snacks" ? 15 : 25;
  const cake = age === "1-2" ? 10 : 15;
  // About a minute and a half for each gift.
  const open = gifts === "open" ? clamp(fives(kids * 1.5), 10, 40) : 0;
  const goodbye = 10;
  return { end: hours * 60, arrive, eat, cake, open, goodbye, room: hours * 60 - arrive - eat - cake - open - goodbye };
}

/** Takes each activity in turn, as long as it fits in the time there is. */
function thatFit(ids: string[], activities: ReadyActivity[], room: number): string[] {
  let left = room;
  return ids.filter((id) => {
    const minutes = activities.find((a) => a.id === id)!.minutes;
    if (minutes > left) return false;
    left -= minutes;
    return true;
  });
}

/** What most parties do, for the choices a host hasn't made. Each can use the ones before it. */
const KIDS_USUAL = {
  hours: ({ age }: KidsChoices): KidsChoices["hours"] => (age === "1-2" ? 1.5 : age === "9-12" ? 2.5 : age === "13-17" ? 3 : 2),
  parents: ({ age }: KidsChoices): KidsChoices["parents"] => (age === "1-2" || age === "3-5" ? "stay" : "drop"),
  adults: ({ kids, parents }: KidsChoices): number => (parents === "stay" ? kids : Math.max(2, Math.ceil(kids / 4))),
  // A venue has things to play on already.
  activities: (choices: KidsChoices): string[] => (choices.place === "venue" ? [] : thatFit(KIDS_FAVORITES[choices.age], KIDS_ACTIVITIES, kidsTimes(choices).room)),
} as const;

/** `change`, and what usually goes with it, for the choices the host left as they were. */
function withKidsUsual(was: KidsChoices, change: Partial<KidsChoices>): Partial<KidsChoices> {
  const now: KidsChoices = { ...was, ...change };
  const untouched = (name: keyof typeof KIDS_USUAL) => !(name in change) && same(was[name], KIDS_USUAL[name](was));
  if (untouched("hours")) now.hours = KIDS_USUAL.hours(now);
  if (untouched("parents")) now.parents = KIDS_USUAL.parents(now);
  if (untouched("adults")) now.adults = KIDS_USUAL.adults(now);
  if (untouched("activities")) now.activities = KIDS_USUAL.activities(now);
  // Ones for another age are left out of the plan, so don't keep them picked.
  else if (now.age !== was.age) now.activities = now.activities.filter((id) => kidsActivitiesFor(now).some((a) => a.id === id));
  return now;
}

const kidCount = (count: number) => clamp(count, 2, 100);
const adultCount = (count: number) => clamp(count, 1, 100);

/** Everything picked already, from what the event knows, so a host can use the plan as it is. */
export function startingKidsChoices({ expected, count, minutes, scene, title }: ReadyStart): KidsChoices {
  const years = ageInTitle(title);
  const age: KidAge = years === null ? "6-8" : years <= 2 ? "1-2" : years <= 5 ? "3-5" : years <= 8 ? "6-8" : years <= 12 ? "9-12" : "13-17";
  // Each guest on the list is usually one kid, unless the answers so far say who's who.
  const expectedKids = count && count.kids > 0 ? count.kids + count.waiting : expected;
  const choices: KidsChoices = {
    kids: expectedKids >= 5 ? kidCount(expectedKids) : 10,
    adults: 1,
    age,
    parents: "stay",
    hours: 2,
    place: "home",
    menu: "pizza",
    gifts: "later",
    activities: [],
    favors: true,
    theme: (lookForScene(KIDS_THEMES, scene) ?? KIDS_THEMES[0]).id,
  };
  choices.hours = minutes === null ? KIDS_USUAL.hours(choices) : minutes <= 105 ? 1.5 : minutes <= 135 ? 2 : minutes <= 165 ? 2.5 : 3;
  choices.parents = KIDS_USUAL.parents(choices);
  choices.adults = Math.max(KIDS_USUAL.adults(choices), count && count.kids > 0 ? count.coming - count.kids : 0);
  choices.activities = KIDS_USUAL.activities(choices);
  return choices;
}

export function readKidsChoices(saved: PlanStarterChoices | null): KidsChoices | null {
  if (!saved || saved.kind !== "kids_birthday") return null;
  const usual = startingKidsChoices({ expected: 0, minutes: null, scene: null });
  const age = pickOption(saved.age, KID_AGES, usual.age);
  return {
    kids: typeof saved.kids === "number" ? kidCount(saved.kids) : usual.kids,
    adults: typeof saved.adults === "number" ? adultCount(saved.adults) : usual.adults,
    age,
    parents: pickOption(saved.parents, PARENTS_OPTIONS, usual.parents),
    hours: pickOption(saved.hours, KIDS_HOURS, usual.hours),
    place: pickOption(saved.place, KIDS_PLACES, usual.place),
    menu: pickOption(saved.menu, KIDS_MENUS, usual.menu),
    gifts: pickOption(saved.gifts, GIFTS_OPTIONS, usual.gifts),
    activities: Array.isArray(saved.activities) ? saved.activities.filter((id) => kidsActivitiesFor({ age }).some((a) => a.id === id)) : [],
    favors: saved.favors === true,
    theme: readLook(KIDS_THEMES, saved.theme, usual.theme),
    ...readShared(saved),
  };
}

/** "10 kids and 1 adult" */
const kidsAndAdults = (kids: number, adults: number) => `${kids} ${kids === 1 ? "kid" : "kids"} and ${adults} ${adults === 1 ? "adult" : "adults"}`;

function kidsLine({ kids, adults, age, place, menu, hours }: KidsChoices): string {
  return [
    kidsAndAdults(kids, adults),
    age === "13-17" ? "Teens" : `Ages ${labelOf(KID_AGES, age)}`,
    labelOf(KIDS_PLACES, place),
    place === "venue" ? null : labelOf(KIDS_MENUS, menu),
    labelOf(KIDS_HOURS, hours),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** What a plan should change to once the answers say more or clearly fewer are coming, or null when it's close enough. */
function resizeKids(choices: KidsChoices, count: Headcount): { choices: KidsChoices; coming: string; planned: string } | null {
  const { kids, adults } = choices;
  const everyone = kids + adults;
  // Nobody has said who's a kid, so only the total can be compared.
  if (count.kids === 0) {
    const more = count.coming > everyone;
    const fewer = count.waiting === 0 && count.coming >= 3 && count.coming <= everyone * 0.8 && count.coming <= kids * 0.8;
    if (!more && !fewer) return null;
    const next = more ? { kids: kidCount(count.coming - adults), adults } : { kids: kidCount(count.coming), adults };
    return { choices: { ...choices, ...next }, coming: String(count.coming), planned: String(everyone) };
  }
  const cameAdults = count.coming - count.kids;
  const all = count.waiting === 0;
  const more = count.kids > kids || cameAdults > adults;
  const fewer = all && (count.kids <= kids * 0.8 || (choices.parents === "stay" && cameAdults <= adults * 0.8));
  if (!more && !fewer) return null;
  return {
    choices: {
      ...choices,
      kids: all ? kidCount(count.kids) : Math.max(kids, count.kids),
      // Hosts and helpers at a drop-off party usually aren't on the guest list.
      adults: all && choices.parents === "stay" ? adultCount(cameAdults) : Math.max(adults, cameAdults),
    },
    coming: kidsAndAdults(count.kids, cameAdults),
    planned: kidsAndAdults(kids, adults),
  };
}

/** Slices of pizza for each kid. An adult or a teenager has three. */
const SLICES: Record<KidAge, number> = { "1-2": 1, "3-5": 1, "6-8": 2, "9-12": 2.5, "13-17": 3 };
const CUT_SMALL = "Cut it into pieces half an inch or smaller for anyone under 4.";

/** The whole plan for these choices. */
export function kidsPlan(choices: KidsChoices): ReadyPlan & { over: number } {
  const { kids, adults, age, parents, place, menu, gifts } = choices;
  const draft = startPlan();
  const { supply, todo, at, note } = draft;
  const n = kids + adults;
  const venue = place === "venue";
  // Someone under 4 could be there, so no food that chokes.
  const tiny = age === "1-2" || age === "3-5";
  const big = age === "9-12" || age === "13-17";
  const theme = lookOf(KIDS_THEMES, choices);
  const activities = kidsActivitiesFor(choices).filter((a) => choices.activities.includes(a.id));

  // ── Food and drinks ──
  const food: string[] = [];
  if (venue) {
    supply("food.venue", FOOD, "Party package at the venue", {
      quantity: kids,
      estimate: kids * 30,
      note: "A price for each kid. Ask if it includes food, drinks, plates and a host.",
    });
  } else {
    if (menu === "pizza") {
      const pizzas = Math.ceil((kids * SLICES[age] + adults * 3) / 8);
      supply("food.pizza", FOOD, "Large pizzas", { quantity: pizzas, estimate: pizzas * 16, note: "Eight slices each. Make at least half plain cheese." });
    } else if (menu === "sandwiches") {
      const halves = kids * (big ? 4 : 3) + adults * 4;
      food.push(supply("food.sandwiches", FOOD, "Small sandwiches", { quantity: halves, estimate: dollars(halves * 0.6), note: "Cut in quarters. Half with no meat, and none with nuts." }));
    } else if (menu === "cookout") {
      const burgers = adults + (tiny ? kids : big ? Math.ceil(kids / 2) : 0);
      food.push(
        supply("food.burgers", FOOD, "Burgers and buns", {
          quantity: burgers,
          estimate: dollars(burgers * 2),
          note: `Cook them to 160°F. Have a few with no meat.${tiny ? " Cut up small for anyone under 4." : ""}`,
        }),
      );
      // Hot dogs are one of the foods most likely to choke a child under 4.
      if (!tiny) food.push(supply("food.hot-dogs", FOOD, "Hot dogs and buns", { quantity: kids, estimate: dollars(kids * 1.1) }));
    } else {
      food.push(
        supply("food.cheese", FOOD, "Cheese and cracker plates", {
          quantity: Math.ceil(n / 10),
          estimate: Math.ceil(n / 10) * 14,
          note: tiny ? "Slice the cheese thin. Chunks can choke a small child." : null,
        }),
      );
    }
    food.push(supply("food.fruit", FOOD, "Fruit platters", { quantity: Math.ceil(n / 14), estimate: Math.ceil(n / 14) * 15, note: tiny ? CUT_SMALL : null }));
    food.push(
      tiny
        ? supply("food.pouches", FOOD, "Applesauce or yogurt pouches", { quantity: kids, estimate: dollars(kids * 1) })
        : supply("food.chips", FOOD, "Big bags of chips and popcorn", { quantity: Math.ceil(n / 6), estimate: Math.ceil(n / 6) * 4, note: "Not for anyone under 4." }),
    );
    // Two each for two hours, and one more for a longer party.
    const drinks = kids * (choices.hours > 2 ? 3 : 2);
    supply("food.drinks", FOOD, age === "1-2" ? "Milk and water" : "Juice boxes and water", {
      quantity: drinks,
      estimate: dollars(drinks * 0.45),
      note: age === "1-2" ? "No juice or soda for anyone under 2: the CDC says no added sugar." : null,
    });
    if (adults >= 4) supply("food.coffee", FOOD, "Coffee and sparkling water for the adults", { estimate: dollars(adults * 0.8) });
    if (place === "outdoors") supply("food.ice", FOOD, "Ice", { estimate: dollars(Math.ceil(n / 10) * 4), note: `About ${n} pounds.` });
  }
  const slices = Math.ceil(n * 1.1);
  supply("food.cake", FOOD, "Cake or cupcakes", { estimate: dollars(slices * 1.6), note: `For ${slices}. ${theme.cake}.` });

  // ── Plates, tables and chairs ──
  const tables = Math.ceil(kids / 8) + 1;
  const { tableware, seating } = venue ? { tableware: [], seating: [] } : addTable(draft, place, n, tables);

  // ── Decorations ──
  const under8 = !big;
  const decor = [
    under8
      ? supply("decor.balloons", DECOR, `Foil balloons: ${lowerFirst(theme.shades)}`, { quantity: 6, estimate: 14, note: "Latex ones can choke a child under 8 when they pop." })
      : supply("decor.balloons", DECOR, `Balloons: ${lowerFirst(theme.shades)}`, { quantity: 30, estimate: 12 }),
    supply("decor.table", DECOR, theme.table.label, { estimate: theme.table.estimate, note: tiny ? "Nothing small enough to swallow." : null }),
  ];
  if (!venue) {
    decor.push(supply("decor.wall", DECOR, theme.wall.label, { estimate: theme.wall.estimate }));
    decor.push(supply("decor.covers", DECOR, "Table covers", { quantity: tables, estimate: tables * 2 }));
  }

  // ── Activities ──
  const { needsOf, keys: activityKeys } = addActivities(draft, activities, kids, "Stickers, pens or a small game.", null);
  const bags: string[] = choices.favors
    ? [
        supply("activity.favors", ACTIVITIES, "Goody bags", {
          quantity: kids,
          estimate: kids * 4,
          note: tiny ? "Bubbles, crayons and stickers. No candy or small toys for anyone under 4." : "One good thing beats five small ones: a book, a ball or a craft.",
        }),
      ]
    : [];

  // ── For the day ──
  const box = [
    supply("day.candles", DAY_BOX, "Candles, lighter and cake knife", { estimate: 4 }),
    supply("day.first-aid", DAY_BOX, "First aid kit", { source: "have" }),
    supply("day.wipes", DAY_BOX, "Wipes and paper towels", { estimate: 5 }),
    supply("day.kit", DAY_BOX, "Tape, scissors, string and a marker", { source: "have" }),
  ];
  if (!venue) {
    box.push(supply("day.labels", DAY_BOX, "Food labels for allergies", { source: "have", note: "Cards and a marker work." }));
    box.push(supply("day.bags", DAY_BOX, "Trash and recycling bags", { source: "have" }));
  }
  if (parents === "drop") box.push(supply("day.sign-in", DAY_BOX, "Sheet for parents' phone numbers", { source: "have", note: "With allergies, where any medicine is, and who's picking up." }));
  if (gifts === "open") box.push(supply("day.gift-log", DAY_BOX, "Notebook and pen for the gift list", { source: "have", note: "Write down who gave what as gifts are opened." }));
  if (place === "outdoors") box.push(supply("day.outside", DAY_BOX, "Sunscreen, bug spray and table clips", { estimate: 12 }));

  // ── To-dos ──
  todo("date", 49, "Pick the date and time", { priority: "high", note: tiny ? "Not at nap time. Late morning works for most." : "Check for school events and other birthdays that day." });
  if (venue) todo("place.venue", 47, "Book the venue", { priority: "high", note: "Ask what's included, how many kids, the age and height rules, bringing a cake, and how long you have the room." });
  else if (place === "hall") todo("place.hall", 47, "Book the hall", { priority: "high", supplies: seating, note: "Ask about tables and chairs, outside food, parking, and when you can get in to set up." });
  else if (place === "outdoors") todo("place.outdoors", 47, "Choose the spot", { priority: "high", note: "Look for shade, a bathroom close by and a fence or no road. Many parks need a permit for a group." });
  else todo("place.home", 47, "Decide which rooms to use", { priority: "high", note: "Close the doors to the rest. Put away anything that breaks or that a small child could swallow." });
  todo("theme", 45, age === "1-2" ? "Pick a theme" : "Let the birthday kid help pick the theme", { priority: "low" });
  todo("guests", 42, "Make the guest list", {
    note: tiny ? "For little ones, many families invite their age plus one." : "To invite only part of a class, send the invitations outside school.",
  });
  todo("budget", 42, "Agree on a budget");
  if (gifts === "none") todo("no-gifts", 30, "Say \"No gifts\" on the invitation");
  else todo("registry", 30, "Put the wishlist on the invitation");
  todo("diet", 29, "Ask about allergies on the RSVP", { priority: "high" });
  todo("invite", 28, "Send the invitations", {
    priority: "high",
    note: `Say when it ends, ${parents === "stay" ? "that parents stay" : "that parents can drop off"}, and whether brothers and sisters can come.${!venue && menu === "snacks" ? " Say there's cake and snacks, not a meal." : ""}`,
  });
  if (place === "outdoors") {
    todo("rentals", 21, "Book the tables and chairs", { supplies: ["seat.chairs", "seat.tables"] });
    todo("rain", 7, "Decide what you'll do if it rains", { note: "A canopy, a garage or a home close by." });
  }
  todo("decor", 18, "Order the decorations", { supplies: decor });
  todo("cake", 14, "Order the cake, or plan to bake it", { supplies: ["food.cake"], note: "Ask a bakery for the ingredients if a guest has an allergy." });
  if (place === "home") todo("borrow", 12, "Borrow tables and chairs", { supplies: seating });
  todo("helpers", 12, "Ask two people to help on the day", { note: "One runs the games. One looks after the food and takes photos." });
  if (activityKeys.length + bags.length > 0)
    todo("activities", 10, activityKeys.length === 0 ? "Get things for the goody bags" : bags.length > 0 ? "Get things for the games and goody bags" : "Get things for the games", { supplies: [...activityKeys, ...bags] });
  todo("replies", 9, "Remind guests who haven't replied");
  todo("count", 7, "Check the final count", { priority: "high", note: venue ? "Then tell the venue." : "Then update the amounts." });
  todo("allergies", 6, "Check the food against guests' allergies", { priority: "high", note: "Read the label on each thing, the cake too. Call the parents if you aren't sure." });
  if (venue || place === "hall") todo("confirm", 6, "Confirm the booking", { note: "The time, the count and who to call on the day." });
  if (!venue) todo("dry", 6, "Buy plates, cups and napkins", { supplies: tableware });
  if (!venue && menu === "pizza") todo("catering", 3, "Order the pizza", { supplies: ["food.pizza"], note: "Ask for it 10 minutes before you eat." });
  if (bags.length > 0) todo("favors", 3, "Fill the goody bags", { supplies: bags });
  todo("box", 2, "Pack a box for the day", { supplies: box });
  if (!venue) todo("groceries", 2, "Buy the food and drinks", { supplies: [...food, "food.drinks", ...(place === "outdoors" ? ["food.ice"] : [])] });
  todo("cake-pickup", 1, "Pick up or bake the cake", { supplies: ["food.cake"] });
  if (place === "home") todo("setup", 1, "Tidy up, then set up the tables and decorations");
  else if (place === "outdoors") todo("setup", 1, "Pack the car", { note: "Set up early on the day if it can't stay out." });
  if (place === "outdoors") todo("return", -1, "Take back what you rented and borrowed", { supplies: seating });
  else if (place === "home") todo("return", -2, "Take back what you borrowed", { supplies: seating });
  todo("thanks", -7, gifts === "none" ? "Thank everyone who came" : "Send the thank-yous", {
    note: gifts === "none" ? undefined : age === "1-2" ? undefined : "Let the birthday kid sign them or draw something.",
  });

  // ── The day ──
  const times = kidsTimes(choices);
  at("setup", venue ? -15 : place === "home" ? -120 : -75, venue ? "Put out the cake and decorations" : "Set up the tables, decorations and games", decor);
  if (!venue) at("food-out", -20, menu === "pizza" ? "Put out the fruit and drinks" : "Put out the food and drinks", [...food, "food.drinks"]);
  const timed = activities.filter((a) => a.minutes > 0);
  const allParty = activities.filter((a) => a.minutes === 0);
  at("arrive", 0, parents === "drop" ? "Kids arrive, and parents leave a phone number" : "Guests arrive", parents === "drop" ? ["day.sign-in"] : []);
  if (allParty.length > 0) at("all-party", 5, allPartyLabel(allParty), allParty.flatMap((a) => needsOf.get(a.id) ?? []));
  let now = times.arrive;
  const spare = Math.max(times.room - timed.reduce((sum, a) => sum + a.minutes, 0), 0);
  if (venue && spare > 0) {
    at("play", now, "Play");
    now += spare;
  }
  for (const activity of timed) {
    at(`activity.${activity.id}`, now, activity.name, needsOf.get(activity.id));
    now += activity.minutes;
  }
  at("food", now, venue ? "Everyone eats" : menu === "pizza" ? "Pizza" : menu === "snacks" ? "Snacks" : menu === "cookout" ? "Burgers" : "Sandwiches", venue ? ["food.venue"] : menu === "pizza" ? ["food.pizza", ...food] : food);
  now += times.eat;
  at("cake", now, "Cake, candles and a song", ["food.cake", "day.candles"]);
  now += times.cake;
  if (gifts === "open") {
    at("gifts", now, "Open gifts", ["day.gift-log"]);
    now += times.open;
  }
  const goodbye = Math.max(times.end - times.goodbye, now);
  if (goodbye - now >= 10) at("mingle", now, "Free play");
  at("goodbye", goodbye, bags.length > 0 ? "Hand out goody bags and say goodbye" : "Say goodbye", bags);
  at("cleanup", goodbye + times.goodbye, venue ? "Pack up the gifts and cake" : "Clean up");

  // ── Notes ──
  note(
    "choking",
    tiny ? "Keeping little ones safe" : "If a little brother or sister comes",
    [
      "Under 4: no whole grapes, hot dogs, nuts, popcorn, chips, marshmallows, raw carrots or chunks of cheese or meat. No hard or gummy candy or gum. Cut food into pieces half an inch or smaller.",
      "Under 1: no honey.",
      "Under 8: a popped or empty balloon can choke them. Throw the pieces away at once.",
      "From the AAP, the CDC and the Consumer Product Safety Commission.",
    ].join("\n"),
  );
  note(
    "allergies",
    "Allergies",
    `${ALLERGIES} Keep the packages so parents can read them. Put safe food out first, with its own spoons, away from the rest.${parents === "drop" ? " If a child has an allergy, ask the parent what to do in a reaction and where the medicine is." : ""}`,
  );
  if (!venue) note("food-safety", "Keeping food safe", `${KEEP_FOOD}${menu === "cookout" ? " Cook burgers to 160°F and check with a food thermometer. Use a clean plate for cooked meat." : ""} From the CDC.`);
  else note("venue", "At the venue", "Ask about the rules for each age. The AAP says children under 6 shouldn't use a trampoline. Count the kids when you arrive, before you eat and before you leave.");
  if (place === "outdoors" || activities.some((a) => a.id === "water" || a.id === "sand"))
    note("water", "Near water", "If there's a pool, a pond or a tub of water, one adult watches the kids in and near it and does nothing else. No phone and no drinks. Take turns.");
  note("break", "When it gets to be too much", `Have a quiet spot with a book or a few toys. Let any child skip a game.${tiny ? " Short is good: end while they're still happy." : ""}`);
  if (gifts !== "none")
    note(
      "gifts",
      "Opening gifts",
      gifts === "open"
        ? `Plan on a minute or two each, near the end. One adult writes down who gave what.${kids > 15 ? " With this many, open some now and the rest later." : ""}`
        : "With young kids it's easier after everyone goes home. Write down who gave what, for the thank-yous.",
    );
  if (place === "outdoors") note("weather", "Heat and rain", "Put the tables in the shade, and have water out from the start. Choose the rain plan before the last week, so you can tell guests.");

  return draft.finish(theme, now + times.goodbye - times.end);
}

export const KIDS_BIRTHDAY: ReadyPlanKind<KidsChoices> = {
  id: "kids_birthday",
  title: "Your party, already planned",
  intro: "Here's a birthday party planned from the invitations to the thank-yous. Use it as a guide. Change anything now, or anytime later.",
  occasion: "birthday",
  favorsLabel: "Goody bags to take home",
  themes: KIDS_THEMES,
  activities: KIDS_ACTIVITIES,
  activitiesFor: kidsActivitiesFor,
  start: startingKidsChoices,
  read: readKidsChoices,
  store: (choices) => storedChoices("kids_birthday", choices),
  plan: (choices) => tuned(kidsPlan(choices), choices),
  line: kidsLine,
  players: (choices) => choices.kids,
  resize: resizeKids,
  fields: (choices) => {
    const set = (change: Partial<KidsChoices>) => withKidsUsual(choices, change);
    return [
      { look: "pictures", step: "basics", label: "Where", options: KIDS_PLACES, value: choices.place, set: (value) => set({ place: value as KidsPlace }) },
      { look: "chips", step: "basics", label: "How old", options: KID_AGES, value: choices.age, set: (value) => set({ age: value as KidAge }) },
      { look: "number", step: "basics", label: "About how many kids", value: choices.kids, min: 2, max: 100, set: (kids) => set({ kids }) },
      { look: "number", step: "basics", label: "About how many adults", value: choices.adults, min: 1, max: 100, set: (adults) => set({ adults }) },
      { look: "segments", step: "basics", label: "Parents", options: PARENTS_OPTIONS, value: choices.parents, set: (value) => set({ parents: value as KidsChoices["parents"] }) },
      { look: "hours", step: "basics", label: "How long", options: KIDS_HOURS, value: choices.hours, set: (hours) => set({ hours: hours as KidsChoices["hours"] }) },
      ...(choices.place === "venue"
        ? []
        : [{ look: "pictures" as const, step: "food" as const, label: "Food", options: KIDS_MENUS, value: choices.menu, set: (value: string) => set({ menu: value as KidsMenu }) }]),
      {
        look: "pictures",
        step: "gifts",
        label: "Gifts",
        options: giftsOptions(kidsTimes({ ...choices, gifts: "open" }).open),
        value: choices.gifts,
        set: (value) => set({ gifts: value as Gifts }),
      },
    ];
  },
};

// ── An adult's birthday ──────────────────────────────────────

/** Who's hosting. "me" is the birthday person, and a surprise is hosted by friends or family. */
export type BirthdayPlanner = "me" | "others" | "both" | "surprise";
export type BirthdayPlace = "home" | "outdoors" | "hall" | "restaurant";
export type BirthdayMenu = "bites" | "brunch" | "meal" | "dessert";
export type BirthdayCooking = "make" | "order" | "potluck";
export type BirthdayDrinks = "beer-wine" | "bring" | "none";

export interface BirthdayChoices extends ReadyChoices {
  /** Everyone there, the hosts and the birthday person included. */
  people: number;
  /** 2 or 3, or the party's own length from 4 up. */
  hours: number;
  planner: BirthdayPlanner;
  place: BirthdayPlace;
  menu: BirthdayMenu;
  cooking: BirthdayCooking;
  /** For a potluck: puts the dishes on the sign-up sheet, which guests see. */
  dishSignup: boolean;
  drinks: BirthdayDrinks;
  gifts: Gifts;
}

export const BIRTHDAY_PLANNERS: BirthdayPlanner[] = ["others", "me", "both", "surprise"];
export const BIRTHDAY_PLACES: Option<BirthdayPlace>[] = [
  { value: "home", label: "At a home", picture: "place-home" },
  { value: "outdoors", label: "Park or yard", picture: "place-outdoors" },
  { value: "hall", label: "Hall or event space", picture: "place-hall" },
  { value: "restaurant", label: "A restaurant", picture: "place-restaurant" },
];
export const BIRTHDAY_MENUS: Option<BirthdayMenu>[] = [
  { value: "bites", label: "Light bites", picture: "food-bites" },
  { value: "brunch", label: "Brunch", picture: "food-brunch" },
  { value: "meal", label: "A meal", picture: "food-meal" },
  { value: "dessert", label: "Dessert", picture: "food-dessert" },
];
export const BIRTHDAY_COOKING: Option<BirthdayCooking>[] = [
  { value: "make", label: "We make it" },
  { value: "order", label: "Order it" },
  { value: "potluck", label: "Potluck" },
];
export const BIRTHDAY_DRINKS: Option<BirthdayDrinks>[] = [
  { value: "beer-wine", label: "Beer and wine" },
  { value: "bring", label: "Guests bring some" },
  { value: "none", label: "No alcohol" },
];
const BIRTHDAY_HOURS = [
  { value: 2, label: "2 hours" },
  { value: 3, label: "3 hours" },
  { value: 4, label: "4+ hours", open: true },
];

export const BIRTHDAY_THEMES: ReadyTheme[] = [
  {
    id: "lights",
    name: "Dinner under the lights",
    scene: "painted-evening",
    colors: ["#2a2a55", "#f6cf8a", "#e6dccf", "#8fa98f"],
    shades: "Navy, gold and cream",
    note: "String lights, candles and one long table.",
    table: { label: "Candles and greenery for the tables", estimate: 25 },
    wall: { label: "String lights", estimate: 20 },
    cake: "Fresh fruit on top",
  },
  {
    id: "cocktails",
    name: "Cocktail hour",
    scene: "print-cocktails",
    colors: ["#1c564e", "#d6a860", "#f9b8b9", "#f7f3e6"],
    shades: "Emerald, gold and blush",
    note: "A bar cart, good glasses and small plates. It works with no alcohol too.",
    table: { label: "Votive candles and citrus for the tables", estimate: 20 },
    wall: { label: "Gold foil curtain for behind the bar", estimate: 12 },
    cake: "Gold leaf or citrus on top",
  },
  {
    id: "lanterns",
    name: "Floating lanterns",
    scene: "painted-lanterns",
    colors: ["#4a3470", "#ffb37a", "#ffd2b3", "#231c46"],
    shades: "Plum, peach and gold",
    note: "Paper lanterns and sunset colors.",
    table: { label: "Tea lights in jars for the tables", estimate: 18 },
    wall: { label: "Paper lanterns to hang", estimate: 20 },
    cake: "Ombre frosting",
  },
  {
    id: "city",
    name: "City lights",
    scene: "paper-city",
    colors: ["#4a3a7c", "#f9b8b9", "#f6cf6b", "#1c1e4a"],
    shades: "Violet, pink and gold",
    note: "Dress up a little, turn the lamps low and play good music.",
    table: { label: "Mirrored trays and candles for the tables", estimate: 25 },
    wall: { label: "Paper stars and lights to hang", estimate: 15 },
    cake: "Gold stars on top",
  },
  {
    id: "stage",
    name: "Karaoke night",
    scene: "paper-stage",
    colors: ["#8a2451", "#4a2f70", "#f6cf6b", "#eeb2d1"],
    shades: "Magenta, purple and gold",
    note: "A small stage, colored lights and a song list.",
    table: { label: "Mini disco balls for the tables", estimate: 18 },
    wall: { label: "Shiny foil curtain for the stage", estimate: 12 },
    cake: "A disco ball on top",
  },
  {
    id: "cookout",
    name: "Backyard cookout",
    scene: "print-cookout",
    colors: ["#5c9a68", "#ff9f8a", "#ffffff", "#f6cf6b"],
    shades: "Green, red and white",
    note: "Checked cloths, cold drinks and games on the grass.",
    table: { label: "Checked runners and flowers in jars", estimate: 20 },
    wall: { label: "Paper flag banner", estimate: 10 },
    cake: "Berries on top",
  },
  {
    id: "flowers",
    name: "Paper flowers",
    scene: "paper-garden",
    colors: ["#f9b8b9", "#b79ad6", "#f6cf6b", "#8fa98f"],
    shades: "Pink, lilac and green",
    note: "Flowers everywhere, real or paper.",
    table: { label: "Flowers in small jars for the tables", estimate: 35 },
    wall: { label: "Big paper flowers for the wall", estimate: 18 },
    cake: "Fresh flowers on top, ones that are safe on food",
  },
  {
    id: "simple",
    name: "Simple and warm",
    scene: null,
    colors: ["#e6dccf", "#b08d6a", "#f7f3ec", "#8fa98f"],
    shades: "Cream, tan and green",
    note: "Candles, greenery and what you have already.",
    table: { label: "Candles or greenery for the tables", estimate: 15 },
    wall: { label: "Ribbon or tissue garland", estimate: 8 },
    cake: "Plain frosting and candles",
  },
];

// In the order they go on the schedule. Toasts come right before the cake.
export const BIRTHDAY_ACTIVITIES: ReadyActivity[] = [
  {
    id: "memories",
    name: "Memory jar",
    kind: "easy",
    minutes: 0,
    about: "Guests write down a favorite memory. Read a few out loud, or keep them for later.",
    how: ["Put the cards, pens and jar near the food.", "Guests write a memory with the birthday person in it.", "Read a few out before the cake, or save them all."],
    picture: "memories",
    pens: true,
    needs: (count) => [{ label: "Memory cards and a jar", quantity: count, estimate: 10 }],
  },
  {
    id: "photo-wall",
    name: "Photos through the years",
    kind: "easy",
    minutes: 0,
    about: "One photo from each year or so, on a string or a wall.",
    how: ["Ask family and old friends for photos.", "Clip them up in order, with the year on each.", "Guests find themselves and tell the stories."],
    picture: "photo-wall",
    needs: () => [{ label: "Photo prints, string and clips", quantity: null, estimate: 15 }],
    todo: { label: "Collect old photos", daysBefore: 21, note: "Family and old friends have the good ones." },
  },
  {
    id: "photos",
    name: "Photo corner",
    kind: "easy",
    minutes: 0,
    about: "A plain wall or a backdrop, good light and a few props.",
    how: ["Hang the backdrop near a lamp or a window.", "Leave the props in a basket.", "Ask one person to take the first few, so others join in."],
    picture: "photos",
    needs: () => [{ label: "Backdrop and props", quantity: null, estimate: 20 }],
  },
  {
    id: "lawn-games",
    name: "Lawn games",
    kind: "easy",
    minutes: 0,
    about: "Cornhole, bocce or ring toss, set up to play whenever.",
    how: ["Set up two games on flat ground.", "Write the rules on a card by each one.", "Guests play whenever they like."],
    picture: "lawn-games",
    needs: () => [{ label: "Lawn games", quantity: 2, source: "borrow" }],
  },
  {
    id: "board-games",
    name: "Board and card games",
    kind: "easy",
    minutes: 0,
    about: "A few quick ones on a side table.",
    how: ["Pick games that take 15 minutes or less.", "Set them out on a side table.", "Start one yourself, and others join in."],
    picture: "board-games",
    needs: () => [{ label: "Board and card games", quantity: 4, source: "have" }],
  },
  {
    id: "tasting",
    name: "Blind tasting",
    kind: "game",
    minutes: 25,
    about: "Wrap five of one thing, like chocolate, hot sauce or wine. Guests rank them and guess which is which.",
    how: ["Cover the labels and number each one.", "Guests taste all five and rank them.", "Show which is which, and see what everyone liked best."],
    picture: "tasting",
    pens: true,
    needs: (count) => [
      { label: "Five of one thing to taste", quantity: 5, estimate: 40 },
      { label: "Tasting cards", quantity: count, estimate: 5 },
    ],
  },
  {
    id: "trivia",
    name: "How well do you know them?",
    kind: "game",
    minutes: 15,
    about: "Ten questions about the birthday person, in teams. They say who's right.",
    how: ["Write ten questions about the birthday person.", "Read them out, and each team writes its answers.", "The birthday person says who's right. The most right wins."],
    picture: "trivia",
    pens: true,
    prize: true,
    needs: (count) => [{ label: "Answer sheets", quantity: tablesOf(count), estimate: 3 }],
    todo: { label: "Write 10 questions about the birthday person", daysBefore: 7 },
  },
  {
    id: "years",
    name: "Guess the year",
    kind: "game",
    minutes: 15,
    about: "Read out news, songs and prices from their life so far. The closest guess wins.",
    how: ["Pick ten moments from their life so far.", "Read each one out, and teams guess the year.", "The closest guess gets the point."],
    picture: "years",
    pens: true,
    prize: true,
    needs: (count) => [{ label: "Year cards", quantity: tablesOf(count), estimate: 3 }],
    todo: { label: "Pick 10 moments for Guess the year", daysBefore: 7 },
  },
  {
    id: "two-truths",
    name: "Two truths and a lie",
    kind: "game",
    minutes: 15,
    about: "Good when guests don't all know each other.",
    how: ["Everyone thinks of two true things and one that isn't.", "They say all three.", "The rest guess which one is the lie."],
    picture: "two-truths",
    needs: () => [],
  },
  {
    id: "charades",
    name: "Charades",
    kind: "game",
    minutes: 20,
    about: "Use movies and songs from the years they grew up.",
    how: ["Write movies and songs on slips of paper.", "Make two teams, with a minute for each turn.", "Act it out with no words. The most guessed wins."],
    picture: "charades",
    needs: () => [{ label: "Slips of paper and a bowl", quantity: null, source: "have" }],
  },
  {
    id: "karaoke",
    name: "Karaoke",
    kind: "game",
    minutes: 40,
    about: "A microphone and lyrics on the TV. Hosts go first.",
    how: ["Connect the microphone and find lyric videos.", "Put out a list to sign up for a turn.", "A host sings first."],
    picture: "karaoke",
    needs: () => [{ label: "Karaoke microphone", quantity: null, source: "borrow" }],
  },
  {
    id: "dancing",
    name: "Dancing",
    kind: "easy",
    minutes: 30,
    about: "Clear some floor, turn the lights down and play songs from every decade of their life.",
    how: ["Clear some floor and turn the lights down.", "Start with songs everybody knows.", "Save the slow one for last."],
    picture: "dancing",
    needs: () => [{ label: "Good speaker", quantity: null, source: "borrow" }],
  },
  {
    id: "video",
    name: "Video messages",
    kind: "easy",
    minutes: 10,
    about: "Short clips from people who can't be there, played on the TV.",
    how: ["Ask for clips of 20 seconds or so, two weeks before.", "Put them in one file and try it on the TV.", "Play it while everyone is sitting down."],
    picture: "video",
    needs: () => [{ label: "TV or projector, and a cable", quantity: null, source: "have" }],
    todo: { label: "Ask faraway friends for a short video", daysBefore: 21, note: "Give them a date a week before the party." },
  },
  {
    id: "toasts",
    name: "Toasts",
    kind: "easy",
    minutes: 10,
    about: "Two or three people say a few words, right before the cake.",
    how: ["Ask two or three people two weeks before.", "Fill everyone's glass.", "Keep each one to two minutes, then bring out the cake."],
    picture: "toasts",
    needs: () => [],
    todo: { label: "Ask two people to give a toast", daysBefore: 14, note: "Two minutes each is plenty." },
  },
];

const BIRTHDAY_FAVORITES = ["memories", "photo-wall", "toasts", "trivia", "dancing"];

/** The minutes each menu takes to eat. Dessert is eaten with the cake. */
const EATING: Record<BirthdayMenu, number> = { bites: 30, brunch: 45, meal: 50, dessert: 0 };
const MENU_TIME: Record<BirthdayMenu, string> = { bites: "Food", brunch: "Brunch", meal: "Everyone eats", dessert: "Dessert" };

function birthdayTimes({ hours, planner, menu, gifts, people: n }: BirthdayChoices) {
  // Adults come a little late. A surprise needs everyone there before it starts.
  const arrive = planner === "surprise" ? 35 : hours === 2 ? 20 : 30;
  const cake = menu === "dessert" ? 30 : 15;
  const open = gifts === "open" ? clamp(fives(n), 15, 45) : 0;
  const goodbye = 10;
  return { end: hours * 60, arrive, eat: EATING[menu], cake, open, goodbye, room: hours * 60 - arrive - EATING[menu] - cake - open - goodbye };
}

/** What a party of this length has time for. A two-hour one is for talking, with a toast. */
export const usualBirthdayActivities = (choices: BirthdayChoices): string[] =>
  thatFit(BIRTHDAY_FAVORITES.slice(0, Math.min(choices.hours, 4) + 1), BIRTHDAY_ACTIVITIES, birthdayTimes(choices).room);

function withBirthdayUsual(was: BirthdayChoices, change: Partial<BirthdayChoices>): Partial<BirthdayChoices> {
  const now: BirthdayChoices = { ...was, ...change };
  if (same(was.activities, usualBirthdayActivities(was))) now.activities = usualBirthdayActivities(now);
  return now;
}

/** Everything picked already, from what the event knows, so a host can use the plan as it is. */
export function startingBirthdayChoices({ expected, minutes, scene, title }: ReadyStart): BirthdayChoices {
  const age = ageInTitle(title);
  const choices: BirthdayChoices = {
    people: expected >= 5 ? people(expected) : 20,
    hours: minutes === null ? 3 : partyHours(minutes / 60),
    planner: "others",
    place: "home",
    menu: "bites",
    cooking: "make",
    dishSignup: false,
    drinks: age !== null && age < 21 ? "none" : "beer-wine",
    gifts: "later",
    activities: [],
    favors: false,
    theme: (lookForScene(BIRTHDAY_THEMES, scene) ?? BIRTHDAY_THEMES[0]).id,
  };
  return { ...choices, activities: usualBirthdayActivities(choices) };
}

export function readBirthdayChoices(saved: PlanStarterChoices | null): BirthdayChoices | null {
  if (!saved || saved.kind !== "birthday") return null;
  const usual = startingBirthdayChoices({ expected: 0, minutes: null, scene: null });
  return {
    people: typeof saved.people === "number" ? people(saved.people) : usual.people,
    hours: partyHours(saved.hours),
    planner: BIRTHDAY_PLANNERS.find((planner) => planner === saved.planner) ?? usual.planner,
    place: pickOption(saved.place, BIRTHDAY_PLACES, usual.place),
    menu: pickOption(saved.menu, BIRTHDAY_MENUS, usual.menu),
    cooking: pickOption(saved.cooking, BIRTHDAY_COOKING, usual.cooking),
    dishSignup: saved.dishSignup === true,
    drinks: pickOption(saved.drinks, BIRTHDAY_DRINKS, usual.drinks),
    gifts: pickOption(saved.gifts, GIFTS_OPTIONS, usual.gifts),
    activities: Array.isArray(saved.activities) ? saved.activities.filter((id) => BIRTHDAY_ACTIVITIES.some((a) => a.id === id)) : [],
    favors: saved.favors === true,
    theme: readLook(BIRTHDAY_THEMES, saved.theme, usual.theme),
    ...readShared(saved),
  };
}

interface Dish {
  key: string;
  label: string;
  /** One for this many people, or with `perPerson`, this many each. */
  count: number;
  perPerson?: boolean;
  /** What each costs to make. */
  each: number;
  note?: string;
}

const DISHES: Record<BirthdayMenu, Dish[]> = {
  // About ten small bites each, which is enough when there's no meal.
  bites: [
    { key: "food.meatballs", label: "Meatballs", count: 3, perPerson: true, each: 0.4, note: "Keep them hot in a slow cooker." },
    { key: "food.toasts", label: "Tomato toasts", count: 2, perPerson: true, each: 0.45, note: "Vegan." },
    { key: "food.skewers", label: "Tomato and mozzarella skewers", count: 2, perPerson: true, each: 0.6, note: "Vegetarian. No gluten." },
    { key: "food.vegetables", label: "Vegetable and hummus platters", count: 12, each: 14, note: "Vegan." },
    { key: "food.cheese", label: "Cheese and cracker boards", count: 12, each: 26 },
  ],
  brunch: [
    { key: "food.egg-bake", label: "Egg and vegetable bakes", count: 10, each: 15, note: "No gluten." },
    { key: "food.pastries", label: "Bagels and pastries", count: 1.5, perPerson: true, each: 1.1, note: "With cream cheese, butter and jam." },
    { key: "food.potatoes", label: "Trays of roast potatoes", count: 12, each: 9, note: "Vegan." },
    { key: "food.fruit", label: "Fruit platters", count: 12, each: 16 },
  ],
  meal: [
    { key: "food.tacos", label: "Tacos, with chicken and with beans", count: 3, perPerson: true, each: 1.2, note: "About a quarter pound of filling each. Corn tortillas have no gluten." },
    { key: "food.rice", label: "Trays of rice and beans", count: 12, each: 11, note: "Vegan." },
    { key: "food.salad", label: "Big bowls of salad", count: 12, each: 14, note: "Dressing on the side." },
    { key: "food.chips", label: "Chips, salsa and guacamole", count: 8, each: 13 },
  ],
  dessert: [
    { key: "food.cookies", label: "Cookies", count: 2, perPerson: true, each: 0.5 },
    { key: "food.bars", label: "Lemon bars and brownies", count: 1, perPerson: true, each: 0.8 },
    { key: "food.cheese", label: "Cheese and cracker boards", count: 12, each: 26 },
    { key: "food.fruit", label: "Fruit platters", count: 12, each: 16 },
  ],
};
/** Ordering costs about two and a half times what making it does. */
const ORDERED = 2.5;
const POTLUCK_MAIN: Record<BirthdayMenu, string> = { bites: "Finger food to share", brunch: "Brunch dish to share", meal: "Main dish to share", dessert: "Dessert to share" };
const MAKE_AHEAD: Record<BirthdayMenu, string> = {
  bites: "Cook the meatballs and cut the vegetables. Put the toasts together on the day.",
  brunch: "Put the egg bakes together and bake them on the day. Cut the fruit.",
  meal: "Cook the taco fillings, the rice and the beans. Make the guacamole on the day.",
  dessert: "Bake everything. Put the cheese out on the day.",
};

/** The whole plan for these choices. */
export function birthdayPlan(choices: BirthdayChoices): ReadyPlan & { over: number } {
  const { people: n, hours, planner, place, menu, cooking, gifts } = choices;
  const draft = startPlan();
  const { supply, todo, at, note } = draft;
  const restaurant = place === "restaurant";
  const potluck = !restaurant && cooking === "potluck";
  const making = !restaurant && cooking === "make";
  const ordering = !restaurant && cooking === "order";
  // A restaurant serves its own.
  const drinks = restaurant ? "none" : choices.drinks;
  // They're hosting, alone or with others.
  const mine = planner === "me" || planner === "both";
  const theme = lookOf(BIRTHDAY_THEMES, choices);
  const activities = BIRTHDAY_ACTIVITIES.filter((a) => choices.activities.includes(a.id));

  // ── Food and drinks ──
  const food: string[] = [];
  if (potluck) {
    // Each is for one guest to bring.
    const bring = (key: string, label: string, per: number) =>
      food.push(supply(key, FOOD, label, { quantity: Math.min(Math.ceil(n / per), 10), source: null, askGuests: choices.dishSignup }));
    bring("food.potluck.main", POTLUCK_MAIN[menu], 6);
    bring("food.potluck.side", "Salad, vegetables or fruit to share", 8);
    if (menu !== "dessert") bring("food.potluck.sweet", "Dessert to share", 12);
  } else if (restaurant) {
    supply("food.restaurant", FOOD, "Meal at the restaurant", { quantity: n, estimate: n * 60, note: "Ask for the price for each person with tax and tip, and how drinks are paid for." });
  } else {
    for (const dish of DISHES[menu]) {
      const quantity = Math.ceil(dish.perPerson ? n * dish.count : n / dish.count);
      food.push(supply(dish.key, FOOD, dish.label, { quantity, estimate: dollars(quantity * dish.each * (ordering ? ORDERED : 1)), note: dish.note ?? null }));
    }
  }
  const slices = Math.ceil(n * 1.1);
  supply("food.cake", FOOD, "Cake or cupcakes", { estimate: dollars(slices * 2.25), note: `For ${slices}. ${theme.cake}.` });
  const cold: string[] = [];
  if (!restaurant) {
    // One drink for each hour and one more. About a third of guests have none with alcohol.
    const each = hours + 1;
    if (drinks === "beer-wine") {
      const glasses = Math.ceil(n * 0.7) * each;
      const beers = Math.ceil(glasses / 2);
      const bottles = Math.ceil(glasses / 2 / 5);
      cold.push(
        supply("food.beer", FOOD, "Beer, in cans or bottles", { quantity: beers, estimate: dollars(beers * 1.5) }),
        supply("food.wine", FOOD, "Bottles of wine", { quantity: bottles, estimate: bottles * 13, note: "Five glasses each." }),
      );
    }
    const cups = Math.ceil(n * each * (drinks === "none" ? 1 : 0.6));
    cold.push(
      supply("food.drinks", FOOD, "Drinks with no alcohol", {
        estimate: dollars(cups * 0.35),
        note: `About ${Math.ceil(cups / 16)} gallons. Sparkling water, lemonade and something special${menu === "brunch" ? ", and coffee" : ""}.`,
      }),
      supply("food.ice", FOOD, "Ice", { estimate: dollars(Math.ceil(n / 10) * 4), note: `About ${n} pounds.` }),
    );
  }

  // ── Plates, tables and chairs ──
  const tables = Math.ceil(n / 8) + 2;
  const { tableware, seating } = place === "restaurant" ? { tableware: [], seating: [] } : addTable(draft, place, n, tables);

  // ── Decorations ──
  const decor = [
    supply("decor.balloons", DECOR, `Balloons: ${lowerFirst(theme.shades)}`, { quantity: 30, estimate: 14 }),
    supply("decor.table", DECOR, theme.table.label, { estimate: theme.table.estimate }),
  ];
  if (!restaurant) {
    decor.push(supply("decor.wall", DECOR, theme.wall.label, { estimate: theme.wall.estimate }));
    decor.push(supply("decor.covers", DECOR, "Table covers", { quantity: tables, estimate: tables * 3 }));
  }

  // ── Activities ──
  const { needsOf, keys: activityKeys, winners } = addActivities(
    draft,
    activities,
    n,
    "Chocolate, a candle or a bottle of something.",
    choices.favors ? { label: "Favors to take home", note: "Cookies, hot sauce or a playlist on a card.", each: 2.5 } : null,
  );

  // ── For the day ──
  const box = [
    supply("day.candles", DAY_BOX, "Candles, lighter and cake knife", { estimate: 4 }),
    supply("day.kit", DAY_BOX, "Tape, scissors, string and a marker", { source: "have" }),
  ];
  if (!restaurant) {
    box.push(
      supply("day.labels", DAY_BOX, "Food labels for allergies", { source: "have", note: "Cards and a marker work." }),
      supply("day.bags", DAY_BOX, "Trash and recycling bags", { estimate: 6 }),
      supply("day.speaker", DAY_BOX, "Speaker and phone charger", { source: "have" }),
      supply("day.openers", DAY_BOX, "Bottle opener and corkscrew", { source: "have" }),
    );
  }
  if (gifts === "open") box.push(supply("day.gift-log", DAY_BOX, "Notebook and pen for the gift list", { source: "have", note: "Write down who gave what as gifts are opened." }));
  if (place === "outdoors") box.push(supply("day.outside", DAY_BOX, "Sunscreen, bug spray and table clips", { estimate: 15 }));

  // ── To-dos ──
  if (planner === "surprise") {
    todo("partner", 56, "Ask someone close to them to help", { priority: "high", note: "For a date they're free, the guest list, and a reason to get them there. Check they'd like a surprise." });
  } else if (planner === "others") {
    todo("wishes", 56, "Ask what kind of party they'd like", { priority: "high", note: "Big or small, who to invite, and what to skip. Not everyone wants their age on the cake." });
  }
  todo("date", 56, "Pick the date and time", { priority: "high", note: "It doesn't have to be the day itself. Ask the people who have to be there first." });
  if (place === "hall") todo("place.hall", 52, "Book the hall", { priority: "high", supplies: seating, note: "Ask about tables and chairs, outside food, alcohol, music, and when you can get in to set up." });
  else if (restaurant) todo("place.restaurant", 45, "Book a private room or a long table", { priority: "high", note: "Ask about the minimum spend, a set menu, bringing a cake, and one bill or several." });
  else if (place === "outdoors") todo("place.outdoors", 52, "Choose the spot", { priority: "high", note: "Look for shade, power and a bathroom close by. Many parks need a permit for a group, and some don't allow alcohol." });
  else todo("place.home", 52, "Decide whose home", { priority: "high", note: "Think about parking, steps, the bathroom and room to sit." });
  todo("guests", 49, "Make the guest list", { note: mine ? undefined : "Friends, family, and people from work if they'd like that. Check it with someone who knows them well." });
  todo("budget", 49, "Agree on a budget and who pays for what", { note: restaurant ? "If guests pay for their own meal, say so on the invitation." : "The Costs part adds it up and splits it." });
  if (gifts === "none") todo("no-gifts", 37, "Say \"No gifts\" on the invitation");
  else if (planner === "surprise") {
    // Linking a list emails its owners, who'd find out.
    todo("registry", 37, "Put the wishlist in the gift note", { note: "Paste its link there. Don't link the wishlist itself: Regibee emails its owners when you do." });
  } else todo("registry", 37, "Put the wishlist on the invitation");
  todo("diet", 36, "Ask about allergies on the RSVP", { note: "Turn on the food question before you send the invitations." });
  todo("invite", 35, "Send the invitations", {
    priority: "high",
    note: [
      planner === "surprise" ? "Say it's a surprise, and ask guests to come 25 minutes before the birthday person." : "Ask for replies two weeks before the party.",
      drinks === "bring" ? "Ask guests to bring something to drink." : "",
      menu === "dessert" && !restaurant ? "Say it's dessert, not dinner." : "",
    ]
      .filter(Boolean)
      .join(" "),
  });
  if (planner === "surprise") todo("decoy", 14, "Plan how to get them there", { priority: "high", note: "One person brings them and texts when they're five minutes away. Choose where guests park, so they don't see the cars." });
  if (place === "outdoors") {
    todo("rentals", 28, "Book the tables and chairs", { supplies: ["seat.chairs", "seat.tables"] });
    todo("rain", 10, "Decide what you'll do if it rains", { note: "A canopy, a garage or a home close by." });
  }
  if (potluck) todo("potluck", 28, "Ask guests to bring a dish", { supplies: food, note: choices.dishSignup ? "The dishes are on the sign-up sheet. See who has taken what." : "Open a dish under Supplies and choose \"Ask guests to bring it\"." });
  if (ordering) todo("catering", 21, "Order the food", { supplies: food, note: "Ask when they need the final count." });
  if (restaurant) todo("menu", 21, "Choose the menu", { note: "Tell them about any allergies." });
  todo("decor", 21, "Order the decorations", { supplies: decor });
  if (place === "home") todo("borrow", 14, "Borrow tables and chairs", { supplies: seating });
  todo("cake", 14, "Order the cake", { supplies: ["food.cake"] });
  todo("replies", 14, "Remind guests who haven't replied");
  if (activityKeys.length > 0) todo("activities", 12, choices.favors ? "Get things for the activities and favors" : "Get things for the activities", { supplies: activityKeys });
  todo("helpers", 10, "Ask two people to help on the day", { note: "One keeps the food and drinks filled. One takes photos." });
  todo("count", 7, "Check the final count", { priority: "high", note: "Then update the amounts and tell anyone you ordered from." });
  if (place === "hall" || restaurant || ordering) todo("confirm", 6, "Confirm the bookings", { note: "The time, the count and who to call on the day." });
  if (!restaurant) todo("dry", 6, "Buy plates, cups and napkins", { supplies: tableware });
  if (drinks === "beer-wine") todo("drinks", 6, "Buy the beer and wine", { supplies: ["food.beer", "food.wine"] });
  if (drinks !== "none") todo("rides", 5, "Plan how guests get home", { priority: "high", note: "Remind everyone to bring a driver who isn't drinking, or to take a taxi." });
  if (place === "home" || place === "outdoors") todo("neighbors", 5, "Tell the neighbors", { priority: "low", note: "When it starts and ends, and where guests will park. Or invite them." });
  todo("playlist", 4, "Make a playlist", { priority: "low", note: "Include the songs from when they were 16." });
  todo("box", 3, "Pack a box for the day", { supplies: box });
  if (!restaurant) todo("groceries", 2, making ? "Buy the groceries and drinks" : "Buy the drinks", { supplies: making ? [...food, "food.drinks", "food.ice"] : ["food.drinks", "food.ice"] });
  if (making) todo("cook", 1, "Make what you can ahead", { note: MAKE_AHEAD[menu] });
  if (place === "home") todo("tidy", 1, "Tidy up and clear a spot for coats");
  if (!restaurant && place !== "hall") todo("setup", 1, "Set up tables and decorations", { note: place === "outdoors" ? "Or early on the day, if it can't stay out." : undefined });
  if (gifts === "open" && !mine) todo("gift-log", -1, "Give the birthday person the list of who gave what");
  if (place === "outdoors") todo("return", -1, "Take back what you rented and borrowed", { supplies: seating });
  else if (place === "home") todo("return", -2, "Take back what you borrowed", { supplies: seating });
  todo("thanks", -7, mine ? (gifts === "none" ? "Thank everyone who came" : "Send the thank-yous") : "Thank everyone who helped");
  if (planner === "both") todo("thanks-helpers", -3, "Thank everyone who helped");

  // ── The day ──
  const times = birthdayTimes(choices);
  at("setup", restaurant ? -30 : place === "hall" ? -90 : -150, restaurant ? "Put out the decorations" : "Set up the tables, the drinks and the decorations", decor);
  if (!restaurant) at("cake-pickup", place === "hall" ? -75 : -120, "Pick up the cake", ["food.cake"]);
  if (ordering) at("food-pickup", -60, "Food arrives, or someone picks it up", food);
  if (making && menu !== "dessert") at("heat", -45, "Heat and plate the food", food);
  if (!restaurant) at("food-out", -20, "Ice the drinks and put out the first snacks", cold);
  at("breathe", -10, "Sit down for ten minutes");

  const timed = activities.filter((a) => a.minutes > 0);
  const allParty = activities.filter((a) => a.minutes === 0);
  const spare = Math.max(times.room - timed.reduce((sum, a) => sum + a.minutes, 0), 0);
  // Time left over goes to the meal first, then to talking.
  const longerMeal = times.eat > 0 ? fives(Math.min(spare / 2, 15)) : 0;
  at("arrive", 0, planner === "surprise" ? "Guests arrive and hide" : "Guests arrive and get a drink", cold);
  if (planner === "surprise") at("surprise", 25, "The birthday person arrives");
  if (allParty.length > 0) at("all-party", times.arrive - 10, allPartyLabel(allParty), allParty.flatMap((a) => needsOf.get(a.id) ?? []));
  let now = times.arrive;
  if (times.eat > 0) {
    at("food", now, MENU_TIME[menu], restaurant ? ["food.restaurant"] : food);
    now += times.eat + longerMeal;
  }
  for (const activity of timed) {
    at(`activity.${activity.id}`, now, activity.name, needsOf.get(activity.id));
    now += activity.minutes;
  }
  const dessert = menu === "dessert";
  at("cake", now, dessert ? "Dessert, cake and a song" : "Cake, candles and a song", dessert ? ["food.cake", "day.candles", ...food] : ["food.cake", "day.candles"]);
  now += times.cake;
  if (gifts === "open") {
    at("gifts", now, "Open gifts", ["day.gift-log"]);
    now += times.open;
  }
  const goodbye = Math.max(times.end - times.goodbye, now);
  if (goodbye - now >= 15) at("mingle", now, "Music and time to talk");
  at("goodbye", goodbye, winners > 0 ? "Give out prizes and say goodbye" : "Thank everyone and say goodbye");
  at("cleanup", goodbye + times.goodbye, restaurant ? "Pay, and pack up the gifts and decorations" : "Clean up");

  // ── Notes ──
  if (drinks !== "none")
    note("rides", "If there's alcohol", "Have plenty without it, and make sure everyone leaves with a driver who hasn't been drinking. That's the CDC's advice for hosts. Serve food the whole time, and no alcohol to anyone under 21.");
  note("allergies", "Allergies", `${ALLERGIES} Label what's in each dish, and give each its own spoon.`);
  if (!restaurant) note("food-safety", "Keeping food safe", `${KEEP_FOOD} That's from the CDC. Put out small plates and refill them.`);
  if (planner === "surprise")
    note("surprise", "Keeping the secret", "Send invitations to an address they don't see, and don't put it on a shared calendar. Have a story ready for why they're busy that day. Give them a minute to themselves once they've walked in.");
  if (activities.some((a) => a.id === "toasts")) note("toast", "A good toast", "Two minutes, one story and a wish. Skip anything they wouldn't tell their family. Make sure everyone has a drink first.");
  note("milestone", "For a big birthday", "Invite one person from each part of their life, and give guests a way to say how they know them. Keep jokes about age to ones they'd make themselves.");
  if (gifts === "open") note("gifts", "Opening gifts", `Plan on a minute each. One person writes down who gave what.${n > 25 ? " With this many guests, open some now and the rest later." : ""}`);
  if (place === "outdoors") note("weather", "Heat and rain", "Put chairs in the shade, keep food in coolers until it's time to eat, and have water out from the start. Choose the rain plan before the last week, so you can tell guests.");

  return draft.finish(theme, now + times.goodbye - times.end);
}

export const BIRTHDAY: ReadyPlanKind<BirthdayChoices> = {
  id: "birthday",
  title: "Your party, already planned",
  intro: "Here's a birthday party planned from the invitations to the thank-yous. Use it as a guide. Change anything now, or anytime later.",
  occasion: "birthday",
  favorsLabel: "Favors for guests to take home",
  themes: BIRTHDAY_THEMES,
  activities: BIRTHDAY_ACTIVITIES,
  activitiesFor: () => BIRTHDAY_ACTIVITIES,
  start: startingBirthdayChoices,
  read: readBirthdayChoices,
  store: (choices) => storedChoices("birthday", choices),
  plan: (choices) => tuned(birthdayPlan(choices), choices),
  line: (choices) =>
    [
      `${choices.people} people`,
      labelOf(BIRTHDAY_PLACES, choices.place),
      choices.place === "restaurant" ? null : choices.cooking === "potluck" ? "Potluck" : labelOf(BIRTHDAY_MENUS, choices.menu),
      choices.hours >= 4 ? "4+ hours" : `${choices.hours} hours`,
    ]
      .filter(Boolean)
      .join(" · "),
  players: (choices) => choices.people,
  resize: (choices, count) => {
    const { coming, waiting } = count;
    // More than planned for, or clearly fewer with nobody left to answer.
    const off = coming > choices.people || (waiting === 0 && coming >= 2 && coming <= choices.people * 0.8);
    return off ? { choices: { ...choices, people: people(coming) }, coming: String(coming), planned: String(choices.people) } : null;
  },
  fields: (choices) => {
    const set = (change: Partial<BirthdayChoices>) => withBirthdayUsual(choices, change);
    const eatingIn = choices.place !== "restaurant";
    return [
      { look: "pictures", step: "basics", label: "Where", options: BIRTHDAY_PLACES, value: choices.place, set: (value) => set({ place: value as BirthdayPlace }) },
      { look: "number", step: "basics", label: "About how many people", value: choices.people, min: 2, max: 200, set: (count) => set({ people: count }) },
      { look: "hours", step: "basics", label: "How long", options: BIRTHDAY_HOURS, value: choices.hours, set: (hours) => set({ hours }) },
      hostsField(choices.planner, { value: "me", label: "The birthday person", picture: "host-birthday" }, (planner) => set({ planner })),
      { look: "pictures", step: "food", label: "Food", options: BIRTHDAY_MENUS, value: choices.menu, set: (value) => set({ menu: value as BirthdayMenu }) },
      ...(eatingIn
        ? [
            {
              look: "segments" as const,
              step: "food" as const,
              label: "Who makes it",
              options: BIRTHDAY_COOKING,
              value: choices.cooking,
              set: (value: string) => set({ cooking: value as BirthdayCooking }),
              check:
                choices.cooking === "potluck"
                  ? { label: "Put the dishes on the sign-up sheet", hint: "Guests see it on the invitation.", on: choices.dishSignup, set: (dishSignup: boolean) => set({ dishSignup }) }
                  : undefined,
            },
            { look: "chips" as const, step: "food" as const, label: "Drinks", options: BIRTHDAY_DRINKS, value: choices.drinks, set: (value: string) => set({ drinks: value as BirthdayDrinks }) },
          ]
        : []),
      {
        look: "pictures",
        step: "gifts",
        label: "Gifts",
        options: giftsOptions(birthdayTimes({ ...choices, gifts: "open" }).open),
        value: choices.gifts,
        set: (value) => set({ gifts: value as Gifts }),
      },
    ];
  },
};
