import assert from "node:assert/strict";
import { test } from "node:test";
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
import { sceneForTheme } from "./event-plan-scene.ts";
import { EVENT_SCENES, eventScene } from "./event-scenes.ts";
import { occasionFor } from "./occasions.ts";
import { PLAIN_LOOKS, SCENES_WITH_WORDS, lookOf, sceneLooks } from "./plan-looks.ts";
import { hostingFrom, readyPlanSetup } from "./ready-plans.ts";
import { MOST_WORDS, TODO_TABS, activitiesOn, activityPlan, dayParts, isDoneAlready, readWords, withLength, withMove, withPartAfter, withReadyPlan, withRow, wordsKey } from "./ready-plan.ts";
import { defaultQuestions } from "./rsvp-questions.ts";
import {
  COOKING_OPTIONS,
  EFFORT_OPTIONS,
  GIFTS_OPTIONS,
  MENU_OPTIONS,
  MUST_OPTIONS,
  PLACE_OPTIONS,
  SHOWER,
  SHOWER_ACTIVITIES,
  SHOWER_PLANNERS,
  SHOWER_THEMES,
  SKIP_OPTIONS,
  peopleToPlanFor,
  readChoices,
  showerPlan,
  startingChoices,
  storeChoices,
  usualActivities,
  type ShowerChoices,
} from "./shower-plan.ts";

const TODAY = "2027-01-04";
const usual = startingChoices({ expected: 0, minutes: null, scene: null });
const newId = () => crypto.randomUUID();

/** `plan` with the ready-made plan for `next`, from the choices it has now. */
function use(plan: EventPlan, next: ShowerChoices): EventPlan {
  const had = readChoices(plan.starter);
  return withReadyPlan(plan, showerPlan(next), had && showerPlan(had), { newId, today: TODAY, starter: storeChoices(next) });
}
const byKey = <T extends { key: string | null }>(rows: T[], key: string): T => {
  const found = rows.find((row) => row.key === key);
  assert.ok(found, key);
  return found;
};
const has = (rows: { key: string | null }[], key: string) => rows.some((row) => row.key === key);

/** Every mix of choices that changes what's on the plan. */
function* everyChoice(): Generator<ShowerChoices> {
  for (const planner of SHOWER_PLANNERS)
    for (const { value: place } of PLACE_OPTIONS)
      for (const { value: menu } of MENU_OPTIONS)
        for (const { value: cooking } of COOKING_OPTIONS)
          for (const { value: gifts } of GIFTS_OPTIONS)
            for (const [people, activities] of [[2, []], [20, usual.activities], [200, SHOWER_ACTIVITIES.map((a) => a.id)]] as const)
              yield { ...usual, planner, place, menu, cooking, gifts, people, activities: [...activities], favors: people === 200 };
  // The easy version, alone and with every answer to "What has to be there?" and "What would you skip?".
  const answers = { must: MUST_OPTIONS.map((o) => o.value), mustWords: ["Grandma's lemon cake", "祝福"], skip: SKIP_OPTIONS.map((o) => o.value), skipWords: ["Pink and blue"] };
  for (const { value: effort } of EFFORT_OPTIONS)
    for (const planner of SHOWER_PLANNERS)
      for (const { value: place } of PLACE_OPTIONS)
        for (const { value: menu } of MENU_OPTIONS)
          for (const { value: cooking } of COOKING_OPTIONS)
            for (const said of effort === "easy" ? [{}, answers] : [answers]) yield { ...usual, effort, planner, place, menu, cooking, activities: usualActivities(3, effort), ...said };
}

test("every mix of choices makes a plan that saves as it is", () => {
  for (const choices of everyChoice()) {
    const plan = use(emptyPlan(), choices);
    const name = JSON.stringify(choices);
    const keys = [...plan.supplies, ...plan.todos, ...plan.activities, ...plan.schedule, ...plan.notes].map((row) => row.key);
    assert.equal(new Set(keys).size, keys.length, `${name}: two rows share a key`);
    // The server cleans each row. Nothing is cut short, dropped or changed.
    for (const { kind, data } of planRows(planOnDay(plan, "2027-03-06", "14:00"))) assert.deepEqual(cleanPlanRow(kind, data), data, name);
    assert.deepEqual(cleanPlanFields({ theme: plan.theme, groups: plan.groups, starter: plan.starter }).starter, plan.starter);
    // One save takes it.
    assert.ok(planChanges(emptyPlan(), plan).length <= 300, name);
    // Each link is to a supply that's there.
    const ready = showerPlan(choices);
    const supplies = new Set(ready.supplies.map((s) => s.key));
    const activities = new Set(ready.activities.map((a) => a.key));
    for (const row of ready.schedule) for (const key of row.activities) assert.ok(activities.has(key), `${name}: ${row.key} names ${key}`);
    for (const row of [...ready.todos, ...ready.schedule, ...ready.activities]) for (const key of row.supplies) assert.ok(supplies.has(key), `${name}: ${row.key} names ${key}`);
  }
});

test("the parents are hosting when a host owns the registry or is in the title, and friends when nothing says so", () => {
  const pat = { name: "Pat Parent", isOwner: true };
  const friend = { name: "Jess Friend", isOwner: true };
  const patToo = { name: "Pat Parent", isOwner: false };
  assert.equal(hostingFrom("Our shower", [{ ownedBy: "owner" }], [pat]), "self");
  assert.equal(hostingFrom("Pat & Sam's Baby Shower", [], [pat]), "self");
  assert.equal(hostingFrom("A shower for pat", [], [pat]), "self");
  // A friend made the event and the parent co-hosts.
  assert.equal(hostingFrom("Our shower", [{ ownedBy: "cohost" }], [friend, patToo]), "both");
  assert.equal(hostingFrom("Pat\u2019s Baby Shower", [], [friend, patToo]), "both");
  // A list that belongs to nobody hosting, an older server that doesn't say, and a name that only starts the same.
  assert.equal(hostingFrom("Pat & Sam's Baby Shower", [{ ownedBy: null }, {}], [friend]), null);
  assert.equal(hostingFrom("Patricia's Baby Shower", [], [pat]), null);

  assert.equal(startingChoices({ expected: 0, minutes: null, scene: null, hosting: "self" }).planner, "parents");
  assert.equal(startingChoices({ expected: 0, minutes: null, scene: null, hosting: "both" }).planner, "both");
  assert.equal(startingChoices({ expected: 0, minutes: null, scene: null, hosting: null }).planner, "others");
  // The first thing to do is no longer to ask themselves what they'd like.
  assert.ok(!showerPlan({ ...usual, planner: "parents" }).todos.some((t) => t.key === "todo.wishes"));
  const event = { event_type: "baby_shower", title: "Pat's Baby Shower", event_date: null, start_time: null, end_time: null, location_name: null, gift_note: null };
  assert.equal(readyPlanSetup(event, [], [{ ownedBy: "owner" }], [pat])?.hosting, "self");
  assert.equal(readyPlanSetup(event, [], [{}], [friend])?.facts.gifts, true);
});

test("a new shower's RSVP asks about allergies, so its to-do is done from the start", () => {
  const questions = defaultQuestions(occasionFor("baby_shower").defaults?.questions);
  const event = { event_type: "baby_shower", title: "Shower", event_date: null, start_time: null, end_time: null, location_name: null, gift_note: null, rsvp_questions: questions };
  assert.deepEqual(questions.map((q) => [q.label, q.required]), [["Dietary needs", false]]);
  assert.ok(isDoneAlready("todo.diet", readyPlanSetup(event, [], [], [])!.facts));
});

/** `choices` after a host picks `value` in the choice called `label`. */
function pick(choices: ShowerChoices, label: string, value: string): ShowerChoices {
  const field = SHOWER.fields(choices).find((f) => f.label === label);
  assert.ok(field && field.look !== "number" && field.look !== "hours", label);
  return { ...choices, ...field.set(value) };
}
const HOW_MUCH = "How much do you want to do?";

test("keeping it easy halves the to-dos and what there is to get, and still covers everything", () => {
  const easy = pick(usual, HOW_MUCH, "easy");
  assert.deepEqual([easy.effort, easy.cooking, easy.activities], ["easy", "order", ["wishes", "stats"]]);
  const [full, less] = [showerPlan(usual), showerPlan(easy)];
  assert.ok(less.todos.length <= full.todos.length * 0.6, `${less.todos.length} of ${full.todos.length} to-dos`);
  assert.ok(less.supplies.length <= full.supplies.length * 0.5, `${less.supplies.length} of ${full.supplies.length} supplies`);
  // Everything to buy or borrow is on someone's to-do, wherever the party is and however it's fed.
  for (const choices of everyChoice()) {
    if (choices.effort !== "easy") continue;
    const { supplies, todos } = showerPlan(choices);
    const covered = new Set(todos.flatMap((t) => t.supplies));
    const left = supplies.filter((s) => s.source === "buy" && !covered.has(s.key)).map((s) => s.key);
    assert.deepEqual(left.filter((key) => !["food.restaurant"].includes(key)), [], JSON.stringify(choices));
  }
  // The amounts to order are still there.
  assert.match(byKey(less.supplies, "food.trays").note ?? "", /40 mini quiches/);
  // Changing back brings the full plan back.
  assert.deepEqual(pick(easy, HOW_MUCH, "full"), usual);
});

test("how much to do leaves alone what a host picked", () => {
  const picked = { ...usual, cooking: "potluck" as const, activities: ["songs"] };
  assert.deepEqual(pick(picked, HOW_MUCH, "easy"), { ...picked, effort: "easy" });
  // A shorter easy party keeps the easy activities.
  const easy = pick(usual, HOW_MUCH, "easy");
  const hours = SHOWER.fields(easy).find((f) => f.label === "How long");
  assert.ok(hours?.look === "hours");
  assert.deepEqual(hours.set(2), { hours: 2, activities: ["wishes", "stats"] });
  // A plan from before this choice is a full one.
  const { effort: _effort, must: _must, mustWords: _mustWords, skip: _skip, skipWords: _skipWords, ...before } = storeChoices(usual);
  assert.deepEqual(readChoices(before), usual);
});

test("making it easy later keeps what a host edited or finished", () => {
  const plan = use(emptyPlan(), usual);
  const edited = {
    ...plan,
    todos: plan.todos.map((t) => (t.key === "todo.playlist" ? { ...t, status: "done" as const } : t)),
    supplies: plan.supplies.map((s) => (s.key === "food.quiches" ? { ...s, who: "Jess" } : s)),
  };
  const easy = use(edited, pick(usual, HOW_MUCH, "easy"));
  assert.ok(has(easy.todos, "todo.playlist") && has(easy.supplies, "food.quiches"));
  assert.ok(!has(easy.todos, "todo.budget") && !has(easy.supplies, "food.sandwiches"));
});

test("what has to be there is on the plan, and what to skip is off it", () => {
  let choices = pick(usual, "What has to be there?", "group-photo");
  choices = pick(choices, "What would you skip?", "games");
  choices = pick(choices, "What would you skip?", "balloons");
  choices = { ...choices, mustWords: ["Grandma's lemon cake"], skipWords: ["Pink and blue"] };
  const plan = showerPlan(choices);
  assert.ok(has(plan.schedule, "time.group-photo"));
  assert.deepEqual([byKey(plan.todos, "todo.want.grandma-s-lemon-cake").label, byKey(plan.todos, "todo.want.grandma-s-lemon-cake").priority], ["Grandma's lemon cake", "high"]);
  assert.equal(byKey(plan.notes, "note.must").body, "A group photo\nGrandma's lemon cake");
  assert.equal(byKey(plan.notes, "note.skip").body, "Games\nBalloons\nPink and blue");
  assert.ok(!has(plan.supplies, "decor.balloons") && !plan.activities.some((a) => a.key === "activity.clothespins"));
  // Games aren't offered either, until it's taken off.
  assert.ok(SHOWER.activitiesFor(choices).every((a) => a.kind === "easy"));
  assert.ok(SHOWER.activitiesFor(pick(choices, "What would you skip?", "games")).some((a) => a.kind === "game"));
  // Not opening gifts in front of everyone is the Gifts choice.
  assert.equal(pick(usual, "What would you skip?", "opening-gifts").gifts, "later");
  assert.equal(pick({ ...usual, gifts: "none" }, "What would you skip?", "opening-gifts").gifts, "open");
});

test("typed answers are tidied, and each keeps its own row", () => {
  assert.deepEqual(readWords([" Lemon cake ", "lemon cake!", "", 4, "x".repeat(80)]), ["Lemon cake", "x".repeat(60)]);
  assert.equal(readWords(Array.from({ length: 20 }, (_, i) => `Thing ${i}`)).length, MOST_WORDS);
  // Words with no letters a key takes still get one, and it stays the same.
  assert.match(wordsKey("祝福"), /^w\d+$/);
  assert.notEqual(wordsKey("祝福"), wordsKey("音乐"));
  // Taking one away leaves the other's to-do as it is.
  const both = use(emptyPlan(), { ...usual, mustWords: ["Lemon cake", "Aunt Jo's song"] });
  const one = use(both, { ...usual, mustWords: ["Aunt Jo's song"] });
  assert.deepEqual(byKey(one.todos, "todo.want.aunt-jo-s-song"), byKey(both.todos, "todo.want.aunt-jo-s-song"));
  assert.ok(!has(one.todos, "todo.want.lemon-cake"));
});

test("a friend can send the parents the questions, and a surprise asks someone else", () => {
  const ask = (planner: ShowerChoices["planner"]) => SHOWER.questions!({ ...usual, planner });
  assert.equal(ask("parents"), null);
  assert.equal(ask("others")?.who, "the parents");
  assert.match(ask("others")!.text, /What has to be there\?[^]*What would you skip\?/);
  assert.equal(ask("surprise")?.who, "their partner");
  assert.match(ask("surprise")!.text, /What would they skip\?[^]*keep it a secret/);
  // It's sent as a text by hand, so it has no link to the plan.
  for (const planner of SHOWER_PLANNERS) assert.doesNotMatch(ask(planner)?.text ?? "", /http|regibee/i);
});

test("the plan reads back the same once it's saved", () => {
  const plan = planOnDay(use(emptyPlan(), usual), null, null);
  const { pictures: _none, ...theme } = plan.theme;
  const back = planFromSaved({ theme, groups: plan.groups, starter: plan.starter }, planRows(plan));
  assert.deepEqual(back, plan);
  assert.deepEqual(readChoices(back.starter), usual);
});

test("the day runs in order and ends on time with the usual activities", () => {
  for (const hours of [2, 3, 4, 6]) {
    for (const { value: menu } of MENU_OPTIONS) {
      const plan = showerPlan({ ...usual, hours, menu, activities: usualActivities(hours) });
      assert.equal(plan.over, 0, `${hours} hours, ${menu}`);
      assert.equal(plan.schedule.find((row) => row.key === "time.cleanup")?.fromStart, hours * 60);
      const at = (key: string) => plan.schedule.find((row) => row.key === `time.${key}`)!.fromStart;
      assert.ok(at("arrive") < at("cake") && at("cake") < at("gifts") && at("gifts") < at("goodbye"));
    }
  }
});

test("too much for the time says by how much", () => {
  assert.ok(showerPlan({ ...usual, hours: 2, activities: SHOWER_ACTIVITIES.map((a) => a.id) }).over > 60);
});

test("gift bingo is left out when gifts aren't opened at the party", () => {
  const plan = showerPlan({ ...usual, gifts: "later", activities: ["bingo"] });
  assert.ok(!plan.supplies.some((s) => s.key.startsWith("activity.bingo")));
  assert.ok(!plan.schedule.some((row) => row.key === "time.gifts"));
});

test("a surprise never says to link the registry, since that emails its owners", () => {
  const plan = showerPlan({ ...usual, planner: "surprise" });
  assert.match(plan.todos.find((t) => t.key === "todo.registry")!.note!, /Don't link the registry/);
});

test("changing the number of people changes the amounts, and not what a host wrote", () => {
  const first = use(emptyPlan(), usual);
  const chairs = byKey(first.supplies, "seat.chairs");
  const plates = byKey(first.supplies, "ware.plates");
  const edited: EventPlan = {
    ...first,
    supplies: first.supplies
      .filter((s) => s.key !== "decor.wall")
      .map((s) => (s.id === chairs.id ? { ...s, label: "Grandma's chairs" } : s.id === plates.id ? { ...s, quantity: 100 } : s)),
  };
  const next = use(edited, { ...usual, people: 30 });
  // Renamed: it keeps the name and gets the new amount.
  assert.deepEqual([byKey(next.supplies, "seat.chairs").label, byKey(next.supplies, "seat.chairs").quantity], ["Grandma's chairs", 30]);
  // An amount a host set stays.
  assert.equal(byKey(next.supplies, "ware.plates").quantity, 100);
  // One a host removed stays gone.
  assert.ok(!has(next.supplies, "decor.wall"));
  assert.equal(byKey(next.supplies, "seat.chairs").id, chairs.id);
});

test("a new place swaps what it needs, and keeps what someone has started on", () => {
  const first = use(emptyPlan(), { ...usual, place: "outdoors" });
  const canopy = byKey(first.supplies, "seat.canopy");
  const started: EventPlan = { ...first, supplies: first.supplies.map((s) => (s.id === canopy.id ? { ...s, got: true } : s)) };
  const next = use(started, { ...usual, place: "home" });
  assert.ok(has(next.supplies, "seat.canopy"));
  assert.ok(!has(next.supplies, "seat.coolers"));
  assert.ok(!has(next.todos, "todo.place.outdoors"));
  assert.ok(has(next.todos, "todo.place.home"));
  // And back again is the plan it was.
  const back = use(next, { ...usual, place: "outdoors" });
  assert.ok(has(back.supplies, "seat.coolers"));
});

test("something guests were asked for is never changed or taken away", () => {
  const first = use(emptyPlan(), { ...usual, cooking: "potluck", dishSignup: true });
  // The server gives each one its row on the sheet.
  const asked: EventPlan = { ...first, supplies: first.supplies.map((s) => (s.askGuests ? { ...s, signupItemId: newId() } : s)) };
  const dishes = asked.supplies.filter((s) => s.askGuests);
  assert.ok(dishes.length >= 3);
  const next = use(asked, { ...usual, people: 60, cooking: "order" });
  assert.deepEqual(next.supplies.filter((s) => s.askGuests), dishes);
});

test("a change made before the sign-up rows' ids reach the page keeps what guests were asked for", () => {
  // Just used: the server has put the dishes on the sheet, and the page doesn't know their rows yet.
  const first = use(emptyPlan(), { ...usual, cooking: "potluck", dishSignup: true });
  const asked: EventPlan = { ...first, todos: first.todos.map((t) => (t.key === "todo.potluck" ? { ...t, askGuests: true } : t)) };
  const dishes = asked.supplies.filter((s) => s.askGuests);
  assert.ok(dishes.length >= 3 && dishes.every((s) => s.signupItemId === null));
  const next = use(asked, { ...usual, people: 60, cooking: "order" });
  assert.deepEqual(next.supplies.filter((s) => s.askGuests), dishes);
  assert.deepEqual(byKey(next.todos, "todo.potluck"), byKey(asked.todos, "todo.potluck"));
});

test("using it again with the same choices changes nothing", () => {
  const plan = use(emptyPlan(), usual);
  assert.deepEqual(planChanges(plan, use(plan, usual)), []);
});

test("the hosts' own rows and theme stay", () => {
  const own = emptyPlan();
  own.theme = { name: "Bees", colors: ["#f9d94f"], note: "", pictures: [] };
  own.notes = [{ id: newId(), title: "Parking", body: "On the street", onSheet: false, key: null }];
  const next = use(use(own, usual), { ...usual, theme: "ocean" });
  assert.equal(next.theme.name, "Bees");
  assert.deepEqual(next.theme.colors, ["#f9d94f"]);
  assert.ok(next.notes.some((note) => note.title === "Parking"));
});

test("a theme it picked changes with the choice", () => {
  const next = use(use(emptyPlan(), usual), { ...usual, theme: "ocean" });
  assert.equal(next.theme.name, "Under the sea");
  assert.match(byKey(next.supplies, "decor.wall").label, /whales/);
});

test("each theme with a scene is the one the Theme part offers", () => {
  for (const theme of SHOWER_THEMES) {
    if (!theme.scene) continue;
    assert.ok(eventScene(theme.scene), theme.scene);
    assert.equal(sceneForTheme(theme.name)?.id, theme.scene, theme.name);
  }
});

test("one activity goes on a plan that wasn't made from choices", () => {
  const plan = withReadyPlan(emptyPlan(), activityPlan(SHOWER_ACTIVITIES.find((a) => a.id === "baby-food"), 12, 45), null, { newId, today: TODAY, starter: null });
  assert.deepEqual(activitiesOn(plan), ["baby-food"]);
  assert.equal(plan.starter, null);
  assert.equal(plan.schedule[0].fromStart, 45);
  assert.equal(plan.todos[0].supplyIds.length, 3);
  assert.equal(plan.activities[0].supplyIds.length, 3);
  assert.deepEqual(plan.schedule[0].activityIds, [plan.activities[0].id]);
});

test("the choices start from what the event knows", () => {
  const choices = startingChoices({ expected: 34, minutes: 120, scene: "paper-ocean" });
  assert.deepEqual([choices.people, choices.hours, choices.theme], [34, 2, "ocean"]);
});

test("saved choices this version doesn't know read as the usual", () => {
  const read = readChoices({ kind: "baby_shower", people: 9999, place: "moon base", activities: ["wishes", "gone"] });
  assert.deepEqual([read?.people, read?.place, read?.activities], [200, "home", ["wishes"]]);
  assert.equal(readChoices({ kind: "wedding" }), null);
});

test("it offers new amounts when more come than planned, or clearly fewer once everyone has answered", () => {
  assert.equal(peopleToPlanFor(usual, { coming: 26, waiting: 3 }), 26);
  assert.equal(peopleToPlanFor(usual, { coming: 12, waiting: 4 }), null);
  assert.equal(peopleToPlanFor(usual, { coming: 12, waiting: 0 }), 12);
  assert.equal(peopleToPlanFor(usual, { coming: 18, waiting: 0 }), null);
});

test("a to-do the event has done already needs no tick", () => {
  const facts = { date: true, place: false, guests: true, invited: false, gifts: false, diet: false };
  assert.equal(isDoneAlready("todo.date", facts), true);
  assert.equal(isDoneAlready("todo.invite", facts), false);
  assert.equal(isDoneAlready("toString", facts), false);
  assert.equal(isDoneAlready(null, facts), false);
});

test("each to-do with a link to the page is one the plan can have", () => {
  const keys = new Set([...everyChoice()].flatMap((choices) => showerPlan(choices).todos.map((t) => t.key)));
  for (const key of Object.keys(TODO_TABS)) assert.ok(keys.has(key), key);
});

test("the guess stays within what guides say a shower costs", () => {
  const cost = (choices: Partial<ShowerChoices>) => likelyTotal(use(emptyPlan(), { ...usual, ...choices }));
  // WebBabyShower's 2026 guide: about $550 for a typical one, and $5 to $10 a person for snacks made at home.
  assert.ok(cost({}) >= 250 && cost({}) <= 550, String(cost({})));
  assert.ok(cost({ cooking: "potluck" }) < cost({}));
  assert.ok(cost({ cooking: "order" }) > cost({}));
});

test("taking an activity off counts the shared prizes again, and it can come back", () => {
  const first = use(emptyPlan(), { ...usual, activities: ["clothespins", "price"] });
  assert.equal(byKey(first.supplies, "activity.prizes").quantity, 2);
  const without = use(first, { ...usual, activities: ["price"] });
  assert.deepEqual(activitiesOn(without), ["price"]);
  assert.equal(byKey(without.supplies, "activity.prizes").quantity, 1);
  assert.ok(!has(without.supplies, "activity.clothespins.1"));
  assert.deepEqual(activitiesOn(use(without, { ...usual, activities: ["price", "clothespins"] })).sort(), ["clothespins", "price"]);
});

test("each activity that runs all party goes out as guests arrive, on a row of its own, until the end", () => {
  const plan = use(emptyPlan(), { ...usual, gifts: "open", activities: ["wishes", "clothespins", "photos", "price", "bingo"] });
  const left = plan.schedule.filter((row) => row.until !== null);
  assert.deepEqual(left.map((row) => [row.label, row.fromStart, row.until]), [["Wishes for the baby", 0, "end"], ["Photo corner", 0, "end"], ["Don't say \"baby\"", 0, "end"]]);
  for (const row of left) assert.deepEqual(row.activityIds, [plan.activities.find((a) => a.label === row.label)!.id]);
  // Gift bingo is played while gifts are opened, so it isn't left out.
  assert.equal(plan.schedule.filter((row) => /bingo/i.test(row.label)).length, 1);
});

test("a party of four hours or more runs like one of three, with more time to talk at the end", () => {
  const during = (hours: number) => dayParts(showerPlan({ ...usual, hours })).filter((part) => !["time.mingle", "time.goodbye"].includes(part.key));
  assert.deepEqual(during(4), during(3));
  assert.deepEqual(during(7), during(3));
  assert.deepEqual(usualActivities(4), usualActivities(3));
  const long = dayParts(showerPlan({ ...usual, hours: 5 }));
  assert.equal(long.at(-2)?.key, "time.mingle");
  // The invitation says six hours, so the goodbyes are at the end of those.
  assert.equal(startingChoices({ expected: 0, minutes: 360, scene: null }).hours, 6);
  assert.equal(readChoices({ kind: "baby_shower", hours: 6 })?.hours, 6);
});

test("the parents and their friends can both host, and only friends can keep it a surprise", () => {
  const hosting = (planner: ShowerChoices["planner"]) => {
    const field = SHOWER.fields({ ...usual, planner }).find((f) => f.label === "Who's hosting");
    assert.ok(field?.look === "many");
    return field;
  };
  assert.deepEqual(hosting("others").set("parents"), { planner: "both" });
  assert.deepEqual(hosting("both").set("others"), { planner: "parents" });
  assert.deepEqual(hosting("both").set("parents"), { planner: "others" });
  // Someone always is.
  assert.deepEqual(hosting("others").set("others"), { planner: "parents" });
  assert.deepEqual(hosting("parents").set("parents"), { planner: "others" });
  assert.deepEqual(hosting("surprise").set("parents"), { planner: "both" });
  assert.equal(hosting("both").check, undefined);
  assert.deepEqual(hosting("others").check?.set(true), { planner: "surprise" });

  const todos = showerPlan({ ...usual, planner: "both" }).todos.map((t) => t.key);
  assert.ok(todos.includes("todo.thanks") && todos.includes("todo.thanks-helpers"));
  assert.ok(!todos.includes("todo.wishes"));
});

test("every invitation picture is a look, with words of its own", () => {
  assert.equal(SCENES_WITH_WORDS, EVENT_SCENES.length);
  const looks = sceneLooks(SHOWER_THEMES, "baby");
  assert.equal(looks.length, EVENT_SCENES.length);
  for (const look of [...looks, ...PLAIN_LOOKS]) {
    assert.equal(lookOf(SHOWER_THEMES, { theme: look.id }).name, look.name);
    assert.equal(readChoices({ kind: "baby_shower", theme: look.id })?.theme, look.id);
    const plan = use(emptyPlan(), { ...usual, theme: look.id });
    for (const { kind, data } of planRows(planOnDay(plan, null, null))) assert.deepEqual(cleanPlanRow(kind, data), data, look.name);
    if (look.scene) assert.equal(sceneForTheme(look.name)?.id, look.scene, look.name);
    // A kid's party can have any of them.
    assert.doesNotMatch(`${look.table.label} ${look.wall.label}`, /candle|votive|tea light/i, look.name);
  }
  assert.equal(startingChoices({ expected: 0, minutes: null, scene: "print-desert" }).theme, "print-desert");
  const own = lookOf(SHOWER_THEMES, { theme: "own", ownName: "Wildflowers", ownColors: ["#112233"] });
  assert.deepEqual([own.name, own.colors], ["Wildflowers", ["#112233"]]);
});

test("a host can change how long things take, and the time left over goes to talking", () => {
  const before = dayParts(SHOWER.plan(usual));
  const talk = (parts: typeof before) => parts.find((part) => part.key === "time.mingle")?.minutes ?? 0;
  const cake = before.find((part) => part.key === "time.cake")!;
  const longer = withLength(usual, "time.cake", cake.minutes + 10);
  const after = dayParts(SHOWER.plan(longer));
  assert.equal(after.find((part) => part.key === "time.cake")?.minutes, cake.minutes + 10);
  assert.equal(talk(after), Math.max(talk(before) - 10, 0));
  // It still ends when it did, until there's no time left to take.
  assert.equal(SHOWER.plan(longer).schedule.find((row) => row.key === "time.cleanup")?.fromStart, 180);
  assert.ok(SHOWER.plan(withLength(usual, "time.food", 150)).over > 60);
});

test("a host can move a part of the day, and add one between two others", () => {
  const parts = dayParts(SHOWER.plan(usual));
  const keys = (choices: ShowerChoices) => dayParts(SHOWER.plan(choices)).map((part) => part.key);
  const i = parts.findIndex((part) => part.key === "time.gifts");
  const moved = keys(withMove(usual, parts, "time.gifts", -1));
  assert.equal(moved[i - 1], "time.gifts");
  assert.equal(moved[0], "time.arrive");
  assert.equal(moved.at(-1), "time.goodbye");
  // The first one that moves has nowhere earlier to go.
  assert.equal(withMove(usual, parts, "time.food", -1), usual);
  const added = keys(withPartAfter({ ...usual, activities: [...usual.activities, "songs"] }, parts, "time.activity.songs", "time.cake"));
  assert.equal(added[added.indexOf("time.cake") + 1], "time.activity.songs");
});

test("what a host leaves out is gone from the plan and its links, and comes back", () => {
  const without = withRow(withRow(usual, "food.cake", false), "todo.playlist", false);
  const plan = SHOWER.plan(without);
  assert.ok(!has(plan.supplies, "food.cake") && !has(plan.todos, "todo.playlist"));
  for (const row of [...plan.todos, ...plan.schedule]) assert.ok(!row.supplies.includes("food.cake"), row.key);
  // Saved, read back and put on the event.
  const saved = cleanPlanFields({ starter: storeChoices(withLength(without, "time.cake", 25)) }).starter!;
  const read = readChoices(saved)!;
  assert.deepEqual([read.off, read.lengths], [["food.cake", "todo.playlist"], ["time.cake:25"]]);
  assert.deepEqual(storeChoices(withRow(withRow(without, "food.cake", true), "todo.playlist", true)), storeChoices(usual));
});

test("every activity says how it goes", () => {
  for (const activity of SHOWER_ACTIVITIES) assert.ok(activity.how.length === 3 && activity.picture, activity.id);
});

test("what stays out all party is no part of the day to time or move, and stays out when the day changes", () => {
  const all = (choices: ShowerChoices) => SHOWER.plan(choices).schedule.filter((row) => row.until !== null).map((row) => [row.key, row.fromStart, row.until]);
  const parts = dayParts(SHOWER.plan(usual));
  assert.equal(all(usual).length, 2);
  assert.ok(!parts.some((part) => all(usual).some(([key]) => key === part.key)));
  assert.ok(parts.every((part) => part.minutes > 0));
  for (const choices of [withLength(usual, "time.cake", 30), withMove(usual, parts, "time.gifts", -1)]) assert.deepEqual(all(choices), all(usual));
  // A supply the host leaves out comes off the activity that needs it too.
  const without = SHOWER.plan(withRow(usual, "activity.wishes.1", false));
  assert.ok(!without.activities.some((activity) => activity.supplies.includes("activity.wishes.1")));
});
