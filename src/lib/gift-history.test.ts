// Run with: node --test src/lib/gift-history.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GIFTS_PATH,
  addPeople,
  asPicked,
  byOccasion,
  entryFor,
  entryName,
  entryOfProfile,
  entryPath,
  findEntry,
  giftCardLines,
  giftInSentence,
  giftPeopleLine,
  giftYears,
  giftsBetween,
  historyEntries,
  knownPeople,
  lastBirthdayGift,
  matchName,
  occasionLine,
  otherPeople,
  parseGift,
  parsePeople,
  peopleEdits,
  readGiftSentence,
  readGiftsPath,
  recentPeople,
  removeEntryText,
  roundupPath,
  samePeople,
  searchEntries,
  shownEntries,
  startingDate,
  suggestPeople,
  typedPeople,
  whenRead,
  whoNames,
  withOccasion,
  type HistoryGift,
  type HistoryPerson,
} from "./gift-history.ts";

const TODAY = "2026-12-23";

function person(key: string, name: string, more: Partial<HistoryPerson> = {}): HistoryPerson {
  return {
    key,
    id: key,
    name,
    household: null,
    position: null,
    publicId: null,
    path: null,
    photoUrl: null,
    alsoNames: [],
    isPartner: false,
    ...more,
  };
}

function gift(id: string, title: string, people: string[], more: Partial<HistoryGift> = {}): HistoryGift {
  return {
    id,
    source: "noted",
    way: "in",
    title,
    note: null,
    occasion: "Christmas",
    year: 2026,
    month: null,
    people,
    ours: "me",
    imageUrl: null,
    giftArt: null,
    list: null,
    eventId: null,
    thanked: false,
    thank: null,
    createdAt: "2026-12-25T10:00:00Z",
    ...more,
  };
}

const read = (text: string, way: "in" | "out" = "in") => readGiftSentence(text, way, TODAY);

test("reads a gift typed in one line", () => {
  assert.deepEqual(read("Dutch oven from Glinda & Fiyero for Christmas"), {
    title: "Dutch oven",
    names: ["Glinda", "Fiyero"],
    way: "in",
    occasion: "Christmas",
    year: null,
    month: null,
  });
  assert.deepEqual(read("We gave Aunt Rose a scented candle for Christmas"), {
    title: "Scented candle",
    names: ["Aunt Rose"],
    way: "out",
    occasion: "Christmas",
    year: null,
    month: null,
  });
  assert.deepEqual(read("Oz gave us tickets to Hamilton"), {
    title: "Tickets to Hamilton",
    names: ["Oz"],
    way: "in",
    occasion: null,
    year: null,
    month: null,
  });
});

test("the words can turn the way around, and only clear ones do", () => {
  assert.equal(read("cookbook to Dorothy for her birthday").way, "out");
  assert.deepEqual(read("cookbook to Dorothy for her birthday").names, ["Dorothy"]);
  assert.equal(read("candle for mom").way, "out");
  assert.equal(read("socks from oz", "out").way, "in");
  // "gift for the house" names nobody in particular when they gave it to you.
  assert.deepEqual(read("something nice for later").names, []);
  assert.deepEqual(read("socks to oz", "out").names, ["Oz"]);
  assert.deepEqual(read("I got Oz a scarf").names, ["Oz"]);
  assert.equal(read("I got Oz a scarf").way, "out");
  assert.deepEqual(read("got a scarf from Oz").title, "Scarf");
});

test("an occasion inside a gift's name stays there", () => {
  assert.equal(read("Christmas ornament from Oz").title, "Christmas ornament");
  assert.equal(read("Christmas ornament from Oz").occasion, null);
  assert.equal(read("birthday cake from Mom").title, "Birthday cake");
  assert.equal(read("Dutch oven from Glinda Christmas").occasion, "Christmas");
  assert.deepEqual(read("Dutch oven from Glinda Christmas").names, ["Glinda"]);
});

test("reads when it was", () => {
  assert.deepEqual([read("puzzle from Oz for Christmas 2024").year, read("puzzle from Oz for Christmas 2024").occasion], [2024, "Christmas"]);
  assert.equal(read("puzzle from Oz last Christmas").year, 2025);
  assert.deepEqual([read("throw to Glinda in June 2025", "out").year, read("throw to Glinda in June 2025", "out").month], [2025, 6]);
  assert.deepEqual([read("throw to Glinda, Jun 2025", "out").year, read("throw to Glinda, Jun 2025", "out").month], [2025, 6]);
  assert.equal(read("puzzle from Oz last year").year, 2025);
  // January's Christmas is the one just past.
  assert.equal(readGiftSentence("puzzle from Oz last Christmas", "in", "2027-01-03").year, 2025);
  assert.deepEqual(startingDate("Christmas", "2027-01-03"), { year: 2026, month: null });
  assert.deepEqual(startingDate("Christmas", TODAY), { year: 2026, month: null });
  assert.deepEqual(startingDate(null, TODAY), { year: 2026, month: 12 });
});

test("works out when a typed gift was", () => {
  const fallback = { occasion: "Christmas", year: 2026, month: null };
  const when = (text: string) => whenRead(read(text), fallback, TODAY);
  assert.deepEqual(when("puzzle from Oz"), fallback);
  assert.deepEqual(when("puzzle from Oz for my birthday"), { occasion: "Birthday", year: 2026, month: 12 });
  assert.deepEqual(when("puzzle from Oz for my birthday 2024"), { occasion: "Birthday", year: 2024, month: null });
  assert.deepEqual(when("puzzle from Oz in 2024"), { occasion: null, year: 2024, month: null });
  assert.deepEqual(when("puzzle from Oz for Easter"), { occasion: "Easter", year: 2026, month: null });
});

test("a person named May or a gift for a wedding isn't misread", () => {
  assert.deepEqual(read("scarf from May").names, ["May"]);
  assert.equal(read("scarf from May").month, null);
  assert.equal(read("linen throw to Glinda & Fiyero for their wedding").occasion, "Wedding");
  assert.deepEqual(read("linen throw to Glinda & Fiyero for their wedding").names, ["Glinda", "Fiyero"]);
});

test("splits a typed couple and tidies names", () => {
  assert.deepEqual(whoNames("Maria and Luis Garcia"), ["Maria Garcia", "Luis Garcia"]);
  assert.deepEqual(whoNames("my aunt rose"), ["Aunt Rose"]);
  assert.deepEqual(whoNames("mom & dad"), ["Mom", "Dad"]);
  assert.deepEqual(whoNames("Oz & oz"), ["Oz"]);
  assert.deepEqual(whoNames("  "), []);
});

test("a name finds the one person it can mean", () => {
  const known = knownPeople({
    people: [person("1", "Glinda Upland", { publicId: "glinda" }), person("2", "Aunt Rose", { alsoNames: ["rose chen"] })],
    followed: [
      { publicId: "glinda", name: "Glinda Upland", path: "/u/glinda", photoUrl: null },
      { publicId: "oz1", name: "Oz Diggs", path: "/u/oz1", photoUrl: null },
      { publicId: "sam1", name: "Sam Lee", path: "/u/sam1", photoUrl: null },
      { publicId: "sam2", name: "Sam Ortiz", path: "/u/sam2", photoUrl: null },
    ],
  });
  assert.equal(known.length, 5);
  assert.equal(matchName("glinda", known).id, "1");
  assert.equal(matchName("Rose Chen", known).id, "2");
  assert.equal(matchName("rose", known).id, "2");
  assert.equal(matchName("Oz", known).publicId, "oz1");
  // Two Sams: nobody is picked.
  assert.deepEqual(matchName("Sam", known), { name: "Sam" });
});

test("couples show as one entry, and a shared gift is on both entries", () => {
  const people = [
    person("g", "Glinda Upland", { household: "h", position: 0 }),
    person("f", "Fiyero Tigelaar", { household: "h", position: 1 }),
    person("o", "Oz Diggs"),
    person("x", "Boq"),
  ];
  const gifts = [
    gift("1", "Dutch oven", ["g", "f"]),
    gift("2", "Stroller", ["g", "o"], { occasion: "Baby shower", month: 11 }),
    gift("3", "Puzzle", ["o"], { way: "out", year: 2025 }),
  ];
  const entries = historyEntries({ people, gifts });
  assert.deepEqual(entries.map((e) => [e.name, e.gifts.map((g) => g.id)]), [
    ["Glinda & Fiyero", ["1", "2"]],
    ["Oz Diggs", ["2", "3"]],
    ["Boq", []],
  ]);
  assert.equal(giftPeopleLine(gifts[0], entries[0], people), null);
  assert.equal(giftPeopleLine(gifts[1], entries[0], people), "From Glinda. With Oz");
  assert.equal(giftPeopleLine(gifts[1], entries[1], people), "With Glinda");
  assert.equal(entryName([{ name: "Aunt Rose" }, { name: "Uncle Henry" }]), "Aunt Rose & Uncle Henry");
});

test("an older address still finds its entry", () => {
  const giftId = "33333333-3333-4333-8333-333333333333";
  const entries = historyEntries({
    people: [person("g", "Glinda", { household: "h", publicId: "glinda" }), person("f", "Fiyero", { household: "h" })],
    gifts: [gift(giftId, "Dutch oven", ["g"])],
  });
  assert.equal(findEntry(entries, "h")?.key, "h");
  assert.equal(findEntry(entries, "f")?.key, "h");
  assert.equal(findEntry(entries, `v-${giftId}`)?.key, "h");
  assert.equal(findEntry(entries, `h-${giftId}`)?.key, "h");
  assert.equal(findEntry(entries, "f-glinda")?.key, "h");
  assert.equal(findEntry(entries, "f-boq"), null);
  assert.equal(findEntry(entries, "nobody"), null);
  assert.equal(entryOfProfile(entries, "glinda")?.key, "h");
});

test("the line about someone's next birthday", () => {
  const people = [person("o", "Oz")];
  const entryWith = (...gifts: HistoryGift[]) => historyEntries({ people, gifts })[0];
  const skillet = gift("1", "Cast iron skillet", ["o"], { way: "out", occasion: "Birthday", year: 2026, month: 1 });
  assert.equal(lastBirthdayGift(entryWith(skillet), "2027-01-04"), "Last year's gift: cast iron skillet");
  assert.equal(lastBirthdayGift(entryWith({ ...skillet, year: 2024 }), "2027-01-04"), "Your gift in 2024: cast iron skillet");
  assert.equal(lastBirthdayGift(entryWith({ ...skillet, year: 2027 }), "2027-01-04"), null);
  assert.equal(lastBirthdayGift(entryWith({ ...skillet, way: "in" }), "2027-01-04"), null);
  assert.equal(lastBirthdayGift(null, "2027-01-04"), null);
});

test("a page goes by occasion, newest first", () => {
  const groups = byOccasion([
    gift("1", "Dutch oven", ["g"]),
    gift("2", "Coffee set", ["g"], { way: "out" }),
    gift("3", "Linen throw", ["g"], { way: "out", occasion: "Wedding", year: 2025, month: 6 }),
    gift("4", "Mug", ["g"], { occasion: null, year: 2026, month: 3 }),
  ]);
  assert.deepEqual(groups.map((g) => [g.title, g.in.length, g.out.length]), [
    ["Christmas 2026", 1, 1],
    ["Mar 2026", 1, 0],
    ["Wedding, Jun 2025", 0, 1],
  ]);
  assert.equal(occasionLine({ occasion: "Birthday", year: 2024, month: null }), "Birthday, 2024");
});

test("a December wishlist gift joins that Christmas only when there is one", () => {
  const people = [person("g", "Glinda")];
  const wishlist = gift("r", "Wool blanket", ["g"], {
    source: "regibee",
    occasion: null,
    month: 12,
    list: { title: "My wishlist", href: null, isRegistry: false },
  });
  const alone = historyEntries({ people, gifts: [wishlist] })[0];
  assert.equal(alone.gifts[0].occasion, null);
  const both = historyEntries({ people, gifts: [wishlist, gift("n", "Frame", ["g"], { way: "out" })] })[0];
  assert.deepEqual(both.gifts.map((g) => g.occasion), ["Christmas", "Christmas"]);
  const registry = { ...wishlist, list: { title: "Baby", href: null, isRegistry: true } };
  const baby = historyEntries({ people, gifts: [registry, gift("n", "Frame", ["g"])] })[0];
  assert.equal(baby.gifts.find((g) => g.id === "r")?.occasion, null);
});

test("search finds people, gifts and other names", () => {
  const entries = historyEntries({
    people: [person("g", "Glinda"), person("r", "Aunt Rose", { alsoNames: ["rose chen"] })],
    gifts: [gift("1", "Dutch oven", ["g"]), gift("2", "Beeswax candles", ["r"])],
  });
  assert.deepEqual(searchEntries(entries, "oven").map((e) => e.key), ["g"]);
  assert.deepEqual(searchEntries(entries, "chen").map((e) => e.key), ["r"]);
  assert.equal(searchEntries(entries, "christmas 2026").length, 2);
  assert.equal(searchEntries(entries, " ").length, 2);
});

test("a gift's name inside a sentence", () => {
  assert.equal(giftInSentence("Board game"), "board game");
  assert.equal(giftInSentence("Dutch oven"), "Dutch oven");
  assert.equal(giftInSentence("LEGO set"), "LEGO set");
  assert.equal(giftInSentence("iPad"), "iPad");
  assert.equal(giftInSentence("Sound Machine"), "Sound Machine");
});

test("checks what the browser sends", () => {
  const ok = parseGift({ way: "out", title: "  Wool   socks ", occasion: "Christmas", year: 2026, month: 12, ours: "both" }, TODAY);
  assert.deepEqual(ok, {
    fields: { way: "out", title: "Wool socks", note: null, occasion: "Christmas", year: 2026, month: null, ours: "both" },
  });
  assert.ok("error" in parseGift({ title: " ", year: 2026 }, TODAY));
  assert.ok("error" in parseGift({ title: "Mug", year: 1500 }, TODAY));
  assert.ok("error" in parseGift({ title: "Mug", year: 2030 }, TODAY));
  assert.ok("error" in parseGift({ title: "Mug", year: 2026, month: 13 }, TODAY));
  assert.ok("error" in parseGift(null, TODAY));
  assert.deepEqual(parsePeople([{ name: " Oz " }, { name: "oz" }, { name: "" }, 4, { name: "Glinda", publicId: "g" }]), [
    { name: "Oz" },
    { name: "Glinda", publicId: "g" },
  ]);
  assert.deepEqual(parsePeople("Oz"), []);
});

test("someone followed has a page before their first gift", () => {
  const oz = { publicId: "ozozozozoz", name: "Oz Diggs", path: "/u/ozozozozoz", photoUrl: null };
  const empty = { people: [], gifts: [], followed: [oz] };
  assert.equal(entryFor(empty, "f-ozozozozoz")?.name, "Oz Diggs");
  assert.deepEqual(entryFor(empty, "f-ozozozozoz")?.gifts, []);
  assert.equal(entryFor(empty, "f-samsamsams"), null);
  // Once they have a row, the same address opens it.
  const row = person("o", "Oz", { publicId: "ozozozozoz" });
  assert.equal(entryFor({ people: [row], gifts: [], followed: [oz] }, "f-ozozozozoz")?.key, "o");
});

test("the gifts between the viewer and a friend, for the friend's profile", () => {
  const oz = { publicId: "ozozozozoz", name: "Oz Diggs", path: "/u/ozozozozoz", photoUrl: null };
  assert.deepEqual(giftsBetween({ people: [], gifts: [], followed: [oz] }, "ozozozozoz"), {
    href: "/dashboard/following/gifts/f-ozozozozoz",
    count: 0,
    latest: [],
  });
  assert.equal(giftsBetween({ people: [], gifts: [], followed: [] }, "ozozozozoz"), null);
  const between = giftsBetween(
    {
      people: [person("o", "Oz Diggs", { publicId: "ozozozozoz" })],
      gifts: [
        gift("1", "Wool socks", ["o"], { year: 2023 }),
        gift("2", "Dutch oven", ["o"], { year: 2025 }),
        gift("3", "Jam", ["o"], { year: 2025 }),
        gift("4", "Coffee set", ["o"], { way: "out", year: 2024 }),
      ],
      followed: [oz],
    },
    "ozozozozoz",
  );
  assert.equal(between?.href, "/dashboard/following/gifts/o");
  assert.equal(between?.count, 4);
  assert.deepEqual(
    between?.latest.map((group) => [group.title, group.in?.more ?? null, group.out?.title ?? null]),
    [["Christmas 2025", 1, null], ["Christmas 2024", null, "Coffee set"]],
  );
});

// One of each: a couple, a partner, someone with no gift yet, and someone followed.
const household = {
  people: [
    person("m", "Max", { isPartner: true }),
    person("g", "Glinda Upland", { household: "h", position: 0 }),
    person("f", "Fiyero Tigelaar", { household: "h", position: 1 }),
    person("r", "Aunt Rose", { alsoNames: ["rose chen"] }),
  ],
  gifts: [
    gift("1", "Dutch oven", ["g", "f"], { ours: "both" }),
    gift("2", "Scarf", ["g"], { note: "The green one", year: 2025 }),
    gift("3", "Record player", ["m"], { way: "out", year: 2024 }),
  ],
  followed: [{ publicId: "ozozozozoz", name: "Oz Diggs", path: "/u/ozozozozoz", photoUrl: null }],
};

test("the Gifts view leaves out a partner with no gift", () => {
  const names = (gifts: HistoryGift[], query = "") =>
    shownEntries(historyEntries({ people: household.people, gifts }), query).map((entry) => entry.name);
  assert.ok(names(household.gifts).includes("Max"));
  assert.ok(!names([]).includes("Max"));
  assert.ok(names([]).includes("Aunt Rose"));
  assert.deepEqual(names(household.gifts, "dutch"), ["Glinda & Fiyero"]);
});

test("the form offers the latest people first, a couple as one, and no partner", () => {
  const names = (max: number) => recentPeople(household, max).map((choice) => choice.name);
  // Aunt Rose has no gift, so she isn't likely to be next.
  assert.deepEqual(names(6), ["Glinda & Fiyero", "Oz Diggs"]);
  assert.deepEqual(names(1), ["Glinda & Fiyero"]);
  const [couple] = recentPeople(household, 1);
  assert.equal(couple.people.length, 2);
  assert.ok(samePeople(couple.people, [...couple.people].reverse()));
  assert.ok(!samePeople(couple.people, couple.people.slice(0, 1)));
});

test("the people field suggests, adds and matches names", () => {
  const known = knownPeople(household);
  const glinda = asPicked(household.people[1]);
  assert.deepEqual(suggestPeople("", [], known, 2).people.map((p) => p.name), ["Max", "Glinda Upland"]);
  assert.deepEqual(suggestPeople("rose", [], known, 6), { people: [{ id: "r", name: "Aunt Rose", photoUrl: null }], add: "Rose" });
  assert.deepEqual(suggestPeople("glinda", [glinda], known, 6).people, []);
  assert.equal(suggestPeople("aunt rose", [], known, 6).add, null);
  assert.equal(suggestPeople("mom & dad", [], known, 6).add, "Mom & Dad");
  assert.deepEqual(typedPeople("mom & rose", known).map((p) => [p.id, p.name]), [[undefined, "Mom"], ["r", "Aunt Rose"]]);
  assert.equal(addPeople([glinda], [glinda, { name: "Mom" }]).length, 2);
  // A partner is only one person.
  assert.deepEqual(addPeople([], [{ name: "Mom" }, { name: "Dad" }], 1), [{ name: "Mom" }]);
  assert.ok(!otherPeople(household, glinda).some((p) => p.id === "g"));
  assert.ok(!otherPeople(household, { name: "oz diggs" }).some((p) => p.name === "Oz Diggs"));
});

test("another occasion takes its own date, and leaves a year someone picked", () => {
  assert.deepEqual(withOccasion({ occasion: null, year: 2026, month: 12 }, "Christmas", TODAY), { occasion: "Christmas", year: 2026, month: null });
  assert.deepEqual(withOccasion({ occasion: "Christmas", year: 2024, month: null }, "Birthday", TODAY), { occasion: "Birthday", year: 2024, month: null });
  assert.deepEqual(withOccasion({ occasion: "Birthday", year: 2026, month: 5 }, null, TODAY), { occasion: null, year: 2026, month: 5 });
  assert.equal(giftYears(TODAY, 2026)[0], 2026);
  assert.equal(giftYears(TODAY, 1950).at(-1), 1950);
});

test("what a gift's card says under its name", () => {
  const [couple] = historyEntries(household);
  const lines = (g: HistoryGift) => giftCardLines(g, couple, household.people);
  assert.deepEqual(lines(household.gifts[0]), []);
  assert.deepEqual(lines(household.gifts[1]), ["The green one", "From Glinda", "Just you"]);
});

test("removing someone says what goes, and leaves gifts someone else was in on", () => {
  const [couple] = historyEntries(household);
  assert.equal(removeEntryText(couple), "This deletes the 2 gifts you wrote down for Glinda & Fiyero. You can't undo this.");
  const shared = { ...couple, gifts: [gift("4", "Tent", ["g", "f", "r"]), gift("5", "Mug", ["g"], { source: "regibee" })] };
  assert.equal(removeEntryText(shared), "You haven't written down any gifts for them. Gifts from Regibee lists stay.");
});

test("a name added to a page can be someone who's already there", () => {
  const edits = peopleEdits(
    [
      { id: "g", name: "Glinda", publicId: "" },
      { was: "Boq", name: "Boq W", publicId: "" },
      { name: "aunt rose", publicId: "" },
      { name: "Oz Diggs", publicId: "" },
      { name: "  ", publicId: "" },
    ],
    knownPeople(household),
  );
  assert.deepEqual(edits, [
    { id: "g", name: "Glinda", publicId: null },
    { id: undefined, was: "Boq", name: "Boq W", publicId: null },
    { id: "r", name: "aunt rose", publicId: null },
    { id: undefined, name: "Oz Diggs", publicId: "ozozozozoz" },
  ]);
});

test("the app can tell which page a gift history link opens", () => {
  assert.deepEqual(readGiftsPath(GIFTS_PATH), { page: "gifts" });
  assert.deepEqual(readGiftsPath(`${entryPath("n-aunt rose")}?add=1`), { page: "entry", key: "n-aunt rose" });
  assert.deepEqual(readGiftsPath(`${roundupPath("christmas-2026")}?step=thanks`), { page: "roundup", key: "christmas-2026" });
  assert.equal(readGiftsPath("/dashboard/following"), null);
  assert.equal(readGiftsPath(`${GIFTS_PATH}/%E0%A4%A`), null);
  assert.equal(readGiftsPath(`${GIFTS_PATH}/a/b`), null);
});
