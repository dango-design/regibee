import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import {
  BIRTHDAY,
  BIRTHDAY_ACTIVITIES,
  BIRTHDAY_COOKING,
  BIRTHDAY_DRINKS,
  BIRTHDAY_GIFTS,
  BIRTHDAY_MENUS,
  BIRTHDAY_PLACES,
  BIRTHDAY_PLANNERS,
  BIRTHDAY_THEMES,
  KIDS_ACTIVITIES,
  KIDS_BIRTHDAY,
  KIDS_MENUS,
  KIDS_PLACES,
  KIDS_THEMES,
  KID_AGES,
  PARENTS_OPTIONS,
  ageInTitle,
  birthdayPlan,
  kidsPlan,
  startingBirthdayChoices,
  startingKidsChoices,
  usualBirthdayActivities,
  type BirthdayChoices,
  type KidsChoices,
} from "./birthday-plan.ts";
import {
  cleanPlanFields,
  cleanPlanRow,
  emptyPlan,
  likelyTotal,
  planChanges,
  planFromSaved,
  planOnDay,
  planRows,
  type EventPlan,
} from "./event-planning.ts";
import { daySheet, daySheetText } from "./event-planning-sheet.ts";
import { sceneForTheme } from "./event-plan-scene.ts";
import { eventScene } from "./event-scenes.ts";
import { activitiesOn, activityPlan, withReadyPlan, type ReadyChoices, type ReadyPlan, type ReadyPlanKind } from "./ready-plan.ts";
import { planFromStarter, readyPlanFor } from "./ready-plans.ts";
import { SHOWER } from "./shower-plan.ts";

const TODAY = "2027-01-04";
const NOTHING_YET = { expected: 0, minutes: null, scene: null };
const usual = startingBirthdayChoices(NOTHING_YET);
const usualKids = startingKidsChoices(NOTHING_YET);
const newId = () => crypto.randomUUID();

/** `plan` with the ready-made plan for `next`, the way the Planning tab puts it on. */
function use<C extends ReadyChoices>(kind: ReadyPlanKind<C>, plan: EventPlan, next: C): EventPlan {
  return withReadyPlan(plan, kind.plan(next), planFromStarter(plan.starter), { newId, today: TODAY, starter: kind.store(next) });
}
const byKey = <T extends { key: string | null }>(rows: T[], key: string): T => {
  const found = rows.find((row) => row.key === key);
  assert.ok(found, key);
  return found;
};
const has = (rows: { key: string | null }[], key: string) => rows.some((row) => row.key === key);
/** Sets one field on the setup screen, as a host would. */
function choose<C extends ReadyChoices>(kind: ReadyPlanKind<C>, choices: C, label: string, value: string | number): C {
  const field = kind.fields(choices).find((f) => f.label === label);
  assert.ok(field, label);
  return { ...choices, ...(field.look === "number" || field.look === "hours" ? field.set(Number(value)) : field.set(String(value))) };
}

/** Every mix of choices that changes what's on an adult's plan. */
function* everyBirthday(): Generator<BirthdayChoices> {
  for (const planner of BIRTHDAY_PLANNERS)
    for (const { value: place } of BIRTHDAY_PLACES)
      for (const { value: menu } of BIRTHDAY_MENUS)
        for (const { value: cooking } of BIRTHDAY_COOKING)
          for (const { value: drinks } of BIRTHDAY_DRINKS)
            for (const { value: gifts } of BIRTHDAY_GIFTS)
              for (const [people, activities] of [[2, []], [20, usual.activities], [200, BIRTHDAY_ACTIVITIES.map((a) => a.id)]] as const)
                yield { ...usual, planner, place, menu, cooking, drinks, gifts, people, activities: [...activities], favors: people === 200 };
}
/** And on a kid's. */
function* everyKids(): Generator<KidsChoices> {
  for (const { value: age } of KID_AGES)
    for (const { value: parents } of PARENTS_OPTIONS)
      for (const { value: place } of KIDS_PLACES)
        for (const { value: menu } of KIDS_MENUS)
          for (const { value: gifts } of BIRTHDAY_GIFTS)
            for (const [kids, adults, activities] of [[2, 1, []], [10, 10, choose(KIDS_BIRTHDAY, usualKids, "How old", age).activities], [100, 100, KIDS_ACTIVITIES.map((a) => a.id)]] as const)
              yield { ...usualKids, age, parents, place, menu, gifts, kids, adults, activities: [...activities], favors: kids !== 2 };
}

function checkPlan(kind: ReadyPlanKind, choices: ReadyChoices) {
  const name = JSON.stringify(choices);
  const ready = kind.plan(choices);
  const plan = withReadyPlan(emptyPlan(), ready, null, { newId, today: TODAY, starter: kind.store(choices) });
  const keys = [...plan.supplies, ...plan.todos, ...plan.schedule, ...plan.notes].map((row) => row.key);
  assert.equal(new Set(keys).size, keys.length, `${name}: two rows share a key`);
  // The server cleans each row. Nothing is cut short, dropped or changed.
  for (const { kind: row, data } of planRows(planOnDay(plan, "2027-03-06", "14:00"))) assert.deepEqual(cleanPlanRow(row, data), data, name);
  assert.deepEqual(cleanPlanFields({ theme: plan.theme, groups: plan.groups, starter: plan.starter }).starter, plan.starter);
  // One save takes it.
  assert.ok(planChanges(emptyPlan(), plan).length <= 300, name);
  // Each link is to a supply that's there, and no row says "undefined".
  const supplies = new Set(ready.supplies.map((s) => s.key));
  for (const row of [...ready.todos, ...ready.schedule]) for (const key of row.supplies) assert.ok(supplies.has(key), `${name}: ${row.key} names ${key}`);
  assert.doesNotMatch(JSON.stringify(ready), /undefined|NaN/, name);
  // The choices read back as they were saved.
  assert.deepEqual(kind.store(kind.read(plan.starter)!), plan.starter);
}

test("every mix of choices for an adult's birthday makes a plan that saves as it is", () => {
  for (const choices of everyBirthday()) checkPlan(BIRTHDAY, choices);
});

test("every mix of choices for a kid's birthday makes a plan that saves as it is", () => {
  for (const choices of everyKids()) {
    const known = KIDS_BIRTHDAY.activitiesFor(choices).map((a) => a.id);
    checkPlan(KIDS_BIRTHDAY, { ...choices, activities: choices.activities.filter((id) => known.includes(id)) } as KidsChoices);
  }
});

test("a plan reads back the same once it's saved", () => {
  for (const plan of [use(BIRTHDAY, emptyPlan(), usual), use(KIDS_BIRTHDAY, emptyPlan(), usualKids)].map((p) => planOnDay(p, null, null))) {
    const { pictures: _none, ...theme } = plan.theme;
    assert.deepEqual(planFromSaved({ theme, groups: plan.groups, starter: plan.starter }, planRows(plan)), plan);
  }
});

/** The day's times by key, checked to run in order and end with the party. */
function checkDay(plan: ReadyPlan & { over: number }, hours: number, name: string) {
  assert.equal(plan.over, 0, name);
  assert.equal(plan.schedule.find((row) => row.key === "time.cleanup")?.fromStart, hours * 60, name);
  const at = (key: string) => plan.schedule.find((row) => row.key === `time.${key}`)!.fromStart;
  assert.ok(at("arrive") < at("cake") && at("cake") < at("goodbye"), name);
  // No two things at once, besides what runs all party.
  const during = plan.schedule.filter((row) => row.fromStart >= 0 && !["time.all-party", "time.surprise"].includes(row.key)).map((row) => row.fromStart);
  assert.equal(new Set(during).size, during.length, name);
}

test("an adult's day runs in order and ends on time with the usual activities", () => {
  for (const hours of ["2", "3", "4"])
    for (const { value: menu } of BIRTHDAY_MENUS)
      for (const planner of BIRTHDAY_PLANNERS) {
        let choices = choose(BIRTHDAY, usual, "How long", hours);
        choices = { ...choose(BIRTHDAY, choices, "Food", menu), planner };
        choices.activities = usualBirthdayActivities(choices);
        checkDay(birthdayPlan(choices), Number(hours), `${hours} hours, ${menu}, ${planner}`);
      }
});

test("a kid's day runs in order and ends on time at every age, place and length", () => {
  for (const { value: age } of KID_AGES)
    for (const { value: place } of KIDS_PLACES)
      for (const hours of ["1.5", "2", "2.5", "3"])
        for (const gifts of ["later", "open"]) {
          let choices = choose(KIDS_BIRTHDAY, usualKids, "How old", age);
          choices = choose(KIDS_BIRTHDAY, choose(KIDS_BIRTHDAY, choices, "Where", place), "How long", hours);
          choices = choose(KIDS_BIRTHDAY, choices, "Gifts", gifts);
          checkDay(kidsPlan(choices), Number(hours), `${age}, ${place}, ${hours} hours, gifts ${gifts}`);
        }
});

test("too much for the time says by how much", () => {
  assert.ok(birthdayPlan({ ...usual, hours: 2, activities: BIRTHDAY_ACTIVITIES.map((a) => a.id) }).over > 60);
  assert.ok(kidsPlan({ ...usualKids, hours: 1.5, activities: ["hunt", "relay", "pinata"] }).over > 0);
});

test("the age in the title is read, and nothing else is", () => {
  const ages = ["Jordan's 6th Birthday", "Max Turns 30", "Sam's First Birthday", "Ada is 4!", "The Big 50", "Lily's 2nd birthday party", "Sweet 16 for Dorothy"].map(ageInTitle);
  assert.deepEqual(ages, [6, 30, 1, 4, 50, 2, 16]);
  for (const title of [undefined, "", "Max's Birthday", "Birthday at 123 Main", "Our first party", "Party 2027"]) assert.equal(ageInTitle(title), null, title);
});

test("a kid's plan starts from the age, the guests and the end time the event has", () => {
  const little = startingKidsChoices({ ...NOTHING_YET, title: "Sam's First Birthday" });
  assert.deepEqual([little.age, little.hours, little.parents, little.kids, little.adults], ["1-2", 1.5, "stay", 10, 10]);
  const older = startingKidsChoices({ expected: 14, count: { coming: 12, kids: 8, waiting: 2 }, minutes: 180, scene: "paper-space", title: "Jordan's 10th Birthday" });
  assert.deepEqual([older.age, older.hours, older.parents, older.kids, older.adults, older.theme], ["9-12", 3, "drop", 10, 4, "space"]);
});

test("an adult's plan starts from what the event knows, with no alcohol for someone under 21", () => {
  const choices = startingBirthdayChoices({ expected: 34, minutes: 120, scene: "paper-city", title: "Max Turns 30" });
  assert.deepEqual([choices.people, choices.hours, choices.theme, choices.drinks], [34, 2, "city", "beer-wine"]);
  assert.equal(startingBirthdayChoices({ ...NOTHING_YET, title: "Dorothy Turns 18" }).drinks, "none");
});

test("changing the age changes what goes with it, until a host picks their own", () => {
  const teens = choose(KIDS_BIRTHDAY, usualKids, "How old", "13-17");
  assert.deepEqual([teens.hours, teens.parents, teens.adults], [3, "drop", 3]);
  const little = choose(KIDS_BIRTHDAY, teens, "How old", "1-2");
  assert.deepEqual([little.hours, little.parents, little.adults], [1.5, "stay", 10]);
  assert.ok(little.activities.includes("toys"));
  // A host's own number of adults stays. So do activities they picked that suit the age.
  const own = choose(KIDS_BIRTHDAY, choose(KIDS_BIRTHDAY, usualKids, "About how many adults", 6), "How old", "9-12");
  assert.equal(own.adults, 6);
  const picked = choose(KIDS_BIRTHDAY, { ...usualKids, activities: ["hunt", "simon"] }, "How old", "9-12");
  assert.deepEqual(picked.activities, ["hunt"]);
});

test("nothing that chokes is on the plan when someone under 4 could be there", () => {
  for (const choices of everyKids()) {
    if (choices.age !== "1-2" && choices.age !== "3-5") continue;
    const plan = kidsPlan(choices);
    const things = plan.supplies.map((s) => s.label).join("\n");
    assert.doesNotMatch(things, /hot dog|popcorn|chips|grape|nuts|marshmallow|gumm|raisin|\bbeads\b/i, JSON.stringify(choices));
    const fruit = plan.supplies.find((s) => s.key === "food.fruit");
    if (fruit) assert.match(fruit.note!, /half an inch or smaller/);
  }
});

test("latex balloons wait until everyone is 8 or older", () => {
  for (const { value: age } of KID_AGES) {
    const balloons = kidsPlan({ ...usualKids, age }).supplies.find((s) => s.key === "decor.balloons")!;
    assert.equal(/^Foil/.test(balloons.label), !["9-12", "13-17"].includes(age), age);
  }
});

test("every kid's plan covers allergies and choking, and one near water says who watches", () => {
  for (const choices of everyKids()) {
    const plan = kidsPlan(choices);
    for (const key of ["note.choking", "note.allergies"]) assert.ok(has(plan.notes, key), key);
    assert.ok(has(plan.todos, "todo.diet") && has(plan.todos, "todo.allergies"));
    if (choices.place === "outdoors") assert.ok(has(plan.notes, "note.water"));
  }
});

test("a plan with alcohol has a plan for getting home, and one without never mentions it", () => {
  for (const { value: drinks } of BIRTHDAY_DRINKS) {
    const plan = birthdayPlan({ ...usual, drinks });
    assert.equal(has(plan.notes, "note.rides"), drinks !== "none", drinks);
    assert.equal(has(plan.todos, "todo.rides"), drinks !== "none", drinks);
    assert.equal(has(plan.supplies, "food.wine"), drinks === "beer-wine", drinks);
    // There's always something else to drink.
    assert.ok(has(plan.supplies, "food.drinks"));
  }
});

test("a surprise never says to link the wishlist, since that emails its owners", () => {
  const plan = birthdayPlan({ ...usual, planner: "surprise" });
  assert.match(byKey(plan.todos, "todo.registry").note!, /Don't link the wishlist/);
});

test("more people changes the amounts, and not what a host wrote", () => {
  const first = use(KIDS_BIRTHDAY, emptyPlan(), usualKids);
  const pizzas = byKey(first.supplies, "food.pizza");
  const edited: EventPlan = {
    ...first,
    supplies: first.supplies.filter((s) => s.key !== "decor.wall").map((s) => (s.id === pizzas.id ? { ...s, label: "Pizza from Oz's" } : s)),
  };
  const next = use(KIDS_BIRTHDAY, edited, choose(KIDS_BIRTHDAY, usualKids, "About how many kids", 20));
  assert.equal(byKey(next.supplies, "food.pizza").label, "Pizza from Oz's");
  assert.ok(byKey(next.supplies, "food.pizza").quantity! > pizzas.quantity!);
  assert.equal(byKey(next.supplies, "activity.favors").quantity, 20);
  assert.ok(!has(next.supplies, "decor.wall"));
});

test("using it again with the same choices changes nothing", () => {
  const plan = use(BIRTHDAY, emptyPlan(), usual);
  assert.deepEqual(planChanges(plan, use(BIRTHDAY, plan, usual)), []);
  const kids = use(KIDS_BIRTHDAY, emptyPlan(), usualKids);
  assert.deepEqual(planChanges(kids, use(KIDS_BIRTHDAY, kids, usualKids)), []);
});

test("an event that changes its type gets the new kind's plan in place of the old one", () => {
  const before = use(BIRTHDAY, emptyPlan(), usual);
  const chairs = byKey(before.supplies, "seat.chairs");
  const ticked: EventPlan = { ...before, supplies: before.supplies.map((s) => (s.key === "food.wine" ? { ...s, got: true } : s)) };
  const after = use(KIDS_BIRTHDAY, ticked, usualKids);
  // What both have is the same row. What only the old one had goes, unless someone has started on it.
  assert.equal(byKey(after.supplies, "seat.chairs").id, chairs.id);
  assert.ok(!has(after.supplies, "food.meatballs"));
  assert.ok(has(after.supplies, "food.wine"));
  assert.ok(has(after.supplies, "food.pizza"));
  assert.equal(after.theme.name, "Cake and bunting");
  const keys = after.supplies.map((s) => s.key);
  assert.equal(new Set(keys).size, keys.length);
});

test("saved choices this version doesn't know read as the usual", () => {
  const read = KIDS_BIRTHDAY.read({ kind: "kids_birthday", kids: 9999, age: "40", hours: 7, activities: ["hunt", "karaoke", "gone"] });
  assert.deepEqual([read?.kids, read?.age, read?.hours, read?.activities], [100, "6-8", 2, ["hunt"]]);
  assert.equal(BIRTHDAY.read({ kind: "kids_birthday" }), null);
  assert.equal(KIDS_BIRTHDAY.read({ kind: "birthday" }), null);
  assert.equal(planFromStarter({ kind: "wedding" }), null);
  assert.equal(planFromStarter(null), null);
});

test("each kind of event gets its own plan", () => {
  assert.equal(readyPlanFor("birthday")?.id, "birthday");
  assert.equal(readyPlanFor("kids_birthday")?.id, "kids_birthday");
  assert.equal(readyPlanFor("baby_shower"), SHOWER);
  assert.equal(readyPlanFor("wedding"), null);
});

test("an adult's plan offers new amounts when more come, or clearly fewer once everyone has answered", () => {
  const next = (coming: number, waiting: number) => BIRTHDAY.resize(usual, { coming, kids: 0, waiting })?.choices.people ?? null;
  assert.deepEqual([next(26, 3), next(12, 4), next(12, 0), next(18, 0)], [26, null, 12, null]);
});

test("a kid's plan counts kids and adults apart, and stops asking once it's updated", () => {
  const stay = startingKidsChoices({ ...NOTHING_YET, title: "Ada is 4" });
  const more = { coming: 22, kids: 14, waiting: 3 };
  const first = KIDS_BIRTHDAY.resize(stay, more)!;
  assert.deepEqual([first.choices.kids, first.choices.adults], [14, 10]);
  assert.deepEqual([first.coming, first.planned], ["14 kids and 8 adults", "10 kids and 10 adults"]);
  assert.equal(KIDS_BIRTHDAY.resize(first.choices, more), null);
  const fewer = { coming: 11, kids: 6, waiting: 0 };
  const second = KIDS_BIRTHDAY.resize(stay, fewer)!;
  assert.deepEqual([second.choices.kids, second.choices.adults], [6, 5]);
  assert.equal(KIDS_BIRTHDAY.resize(second.choices, fewer), null);
  // At a drop-off party, hosts and helpers aren't on the guest list.
  assert.equal(KIDS_BIRTHDAY.resize(usualKids, { coming: 9, kids: 9, waiting: 0 }), null);
  // Nobody said who's a kid.
  for (const count of [{ coming: 18, kids: 0, waiting: 0 }, { coming: 7, kids: 0, waiting: 0 }]) {
    const next = KIDS_BIRTHDAY.resize(usualKids, count)!;
    assert.equal(KIDS_BIRTHDAY.resize(next.choices, count), null, JSON.stringify(next));
  }
});

test("one activity goes on a plan that wasn't made from choices, even one that takes nothing", () => {
  const add = (id: string) => withReadyPlan(emptyPlan(), activityPlan(KIDS_ACTIVITIES.find((a) => a.id === id), 12, 45), null, { newId, today: TODAY, starter: null });
  const simon = add("simon");
  assert.deepEqual([simon.supplies, simon.todos, simon.groups], [[], [], []]);
  assert.deepEqual(activitiesOn(simon, KIDS_ACTIVITIES), ["simon"]);
  assert.equal(add("hunt").todos[0].supplyIds.length, 1);
});

test("the day-of sheet has a birthday's whole schedule and the notes a host picked, and no money", () => {
  for (const ready of [use(BIRTHDAY, emptyPlan(), usual), use(KIDS_BIRTHDAY, emptyPlan(), usualKids)]) {
    const planned = planOnDay(ready, "2027-03-06", "14:00");
    const plan: EventPlan = {
      ...planned,
      supplies: planned.supplies.map((s) => ({ ...s, who: "Oz" })),
      notes: planned.notes.map((n) => ({ ...n, onSheet: n.key === "note.allergies" })),
    };
    const sheet = daySheet({ plan, title: "Party", when: null, eventDate: "2027-03-06", eventPlace: { name: "Home", address: null }, signupRows: [], nameOf: (key) => key });
    assert.equal(sheet.times.length, plan.schedule.length);
    assert.ok(sheet.times.some((row) => row.time === "2:00 PM" && /^(Guests|Kids) arrive/.test(row.label)));
    assert.deepEqual(sheet.notes.map((n) => n.title), ["Allergies"]);
    assert.equal(sheet.people[0].brings.length, plan.supplies.length);
    assert.doesNotMatch(daySheetText(sheet), /\$|\bcost|price|about \d/i);
  }
});

test("each theme with a scene is the one the Theme part offers", () => {
  for (const theme of [...BIRTHDAY_THEMES, ...KIDS_THEMES]) {
    if (!theme.scene) continue;
    assert.ok(eventScene(theme.scene), theme.scene);
    assert.equal(sceneForTheme(theme.name)?.id, theme.scene, theme.name);
  }
});

test("each age has quiet things and games to pick from", () => {
  for (const { value: age } of KID_AGES) {
    const offered = KIDS_BIRTHDAY.activitiesFor({ ...usualKids, age });
    assert.ok(offered.filter((a) => a.kind === "easy").length >= 3, age);
    if (age !== "1-2") assert.ok(offered.filter((a) => a.kind === "game").length >= 3, age);
  }
});

test("the guess stays within what guides say a birthday costs", () => {
  // Chuck E. Cheese's 2026 guide: $100 to $300 at home, and $150 to $350 in a backyard.
  const kids = (change: Partial<KidsChoices>) => likelyTotal(use(KIDS_BIRTHDAY, emptyPlan(), { ...usualKids, ...change }));
  assert.ok(kids({}) >= 150 && kids({}) <= 300, String(kids({})));
  assert.ok(kids({ place: "venue", activities: [] }) > kids({}));
  // Peerspace's survey: a median of $500.
  const adult = (change: Partial<BirthdayChoices>) => likelyTotal(use(BIRTHDAY, emptyPlan(), { ...usual, ...change }));
  assert.ok(adult({}) >= 350 && adult({}) <= 600, String(adult({})));
  assert.ok(adult({ cooking: "potluck" }) < adult({}));
  assert.ok(adult({ cooking: "order" }) > adult({}));
});

test("every activity says how it goes and has a picture that's been drawn", () => {
  for (const activity of [...SHOWER.activities, ...BIRTHDAY_ACTIVITIES, ...KIDS_ACTIVITIES]) {
    assert.equal(activity.how.length, 3, activity.id);
    assert.ok(existsSync(new URL(`../../public/planning/${activity.picture}.webp`, import.meta.url)), activity.picture);
  }
  for (const kind of [SHOWER, BIRTHDAY, KIDS_BIRTHDAY] as ReadyPlanKind[])
    for (const field of kind.fields(kind.start(NOTHING_YET)))
      if (field.look === "pictures" || field.look === "many")
        for (const { picture } of field.options) assert.ok(picture && existsSync(new URL(`../../public/planning/${picture}.webp`, import.meta.url)), `${field.label}: ${picture}`);
});
