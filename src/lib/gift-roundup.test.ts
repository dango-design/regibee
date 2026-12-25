// Run with: node --test src/lib/gift-roundup.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import type { GiftHistory, HistoryGift, HistoryPerson } from "./gift-history.ts";
import {
  addedRow,
  answeredRows,
  christmasRoundup,
  eventRoundup,
  eventRoundupIsOpen,
  giftsToThank,
  homeAsksAboutChristmas,
  isInRoundup,
  keepsChristmas,
  openChristmas,
  placeRows,
  readRoundupKey,
  roundupGift,
  roundupLine,
  roundupQuestion,
  roundupRows,
  rowQuestion,
  thanksText,
  withAddedRows,
} from "./gift-roundup.ts";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";

function person(key: string, name: string, more: Partial<HistoryPerson> = {}): HistoryPerson {
  return { key, id: key, name, household: null, position: null, publicId: null, path: null, photoUrl: null, alsoNames: [], isPartner: false, ...more };
}

function gift(id: string, title: string, people: string[], more: Partial<HistoryGift> = {}): HistoryGift {
  return {
    id, source: "noted", way: "in", title, note: null, occasion: "Christmas", year: 2026, month: null, people, ours: "me",
    imageUrl: null, giftArt: null, list: null, eventId: null, thanked: false, thank: null, createdAt: "2026-12-25T10:00:00Z", ...more,
  };
}

const history: GiftHistory = {
  people: [
    person("g", "Glinda Upland", { household: "h", position: 0 }),
    person("f", "Fiyero Tigelaar", { household: "h", position: 1 }),
    person("r", "Aunt Rose"),
    person("o", "Oz Diggs", { publicId: "ozozozozoz" }),
    person("b", "Boq"),
  ],
  gifts: [
    gift("1", "Board game", ["g", "f"], { year: 2025 }),
    gift("2", "Dutch oven", ["g", "f"]),
    gift("3", "Wool socks", ["r"], { way: "out", year: 2025 }),
    gift("4", "Headphones", ["o"], { occasion: "Birthday", month: 5, year: 2026 }),
    gift("5", "Old mug", ["b"], { occasion: "Birthday", month: 5, year: 2020 }),
  ],
  followed: [
    { publicId: "ozozozozoz", name: "Oz Diggs", path: "/u/ozozozozoz", photoUrl: null },
    { publicId: "samsamsams", name: "Sam Lee", path: "/u/samsamsams", photoUrl: null },
  ],
};

test("Christmas opens before it, and Home waits until it's over", () => {
  assert.equal(openChristmas("2026-12-14"), null);
  assert.equal(openChristmas("2026-12-15"), 2026);
  assert.equal(openChristmas("2027-01-31"), 2026);
  assert.equal(openChristmas("2027-02-01"), null);
  assert.equal(homeAsksAboutChristmas("2026-12-25"), false);
  assert.equal(homeAsksAboutChristmas("2026-12-26"), true);
  assert.equal(homeAsksAboutChristmas("2027-01-20"), true);
  assert.equal(homeAsksAboutChristmas("2027-01-21"), false);
});

test("an event's round-up opens the day after", () => {
  assert.equal(eventRoundupIsOpen("2026-11-07", "2026-11-07"), false);
  assert.equal(eventRoundupIsOpen("2026-11-07", "2026-11-08"), true);
  assert.equal(eventRoundupIsOpen("2026-11-07", "2026-11-28"), true);
  assert.equal(eventRoundupIsOpen("2026-11-07", "2026-11-29"), false);
});

test("reads a round-up's address, and nothing else", () => {
  assert.deepEqual(readRoundupKey("christmas-2026"), { christmas: 2026 });
  assert.deepEqual(readRoundupKey(`event-${EVENT_ID}`), { eventId: EVENT_ID });
  assert.equal(readRoundupKey("event-1"), null);
  assert.equal(readRoundupKey("christmas-1999"), null);
  assert.equal(readRoundupKey("christmas-2026,x"), null);
});

test("the people likely to have given something, once each", () => {
  const rows = roundupRows({ history, roundup: christmasRoundup(2026), way: "in", nothing: ["in:r", "out:h"] });
  assert.deepEqual(
    rows.map((row) => [row.name, row.gifts.map((g) => g.title), row.lastTime, row.nothing]),
    [
      ["Aunt Rose", [], null, true],
      ["Glinda & Fiyero", ["Dutch oven"], "board game", false],
      ["Oz Diggs", [], null, false],
      ["Sam Lee", [], null, false],
    ],
  );
  assert.equal(answeredRows(rows), 2);
  assert.equal(rows[1].people.length, 2);
  const gave = roundupRows({ history, roundup: christmasRoundup(2026), way: "out" });
  assert.equal(gave[0].lastTime, "wool socks");
});

test("a December wishlist gift counts for Christmas, a registry's doesn't", () => {
  const wishlist = gift("w", "Blanket", ["r"], {
    source: "regibee", occasion: null, month: 12, list: { title: "Mine", href: null, isRegistry: false },
  });
  assert.equal(isInRoundup(wishlist, christmasRoundup(2026)), true);
  assert.equal(isInRoundup({ ...wishlist, month: 6 }, christmasRoundup(2026)), false);
  assert.equal(isInRoundup({ ...wishlist, list: { title: "Baby", href: null, isRegistry: true } }, christmasRoundup(2026)), false);
  // It isn't a reason to ask someone about Christmas.
  assert.equal(keepsChristmas([wishlist], 2026), false);
  assert.equal(keepsChristmas(history.gifts, 2026), true);
  assert.equal(keepsChristmas(history.gifts, 2028), false);
});

test("an event's round-up starts with the guests who came, a family in one row", () => {
  const roundup = eventRoundup({ id: EVENT_ID, title: "Our baby shower", occasion: "Baby shower", date: "2026-11-07" });
  assert.deepEqual([roundup.year, roundup.month, roundup.occasion, roundup.ways], [2026, 11, "Baby shower", ["in"]]);
  // A Father's Day party's gifts are saved with no month, so it looks for none.
  assert.equal(eventRoundup({ id: EVENT_ID, title: "Lunch", occasion: "Father's Day", date: "2026-06-21" }).month, null);
  const withGift: GiftHistory = {
    ...history,
    gifts: [
      ...history.gifts,
      gift("s", "Stroller", ["o"], { source: "regibee", occasion: "Baby shower", month: 11, eventId: EVENT_ID }),
      gift("t", "Bib", ["r"], { source: "regibee", occasion: "Baby shower", month: 11, eventId: "22222222-2222-4222-8222-222222222222" }),
    ],
  };
  const rows = roundupRows({
    history: withGift,
    roundup,
    way: "in",
    guests: [
      { name: "Glinda Upland", household: "a" },
      { name: "Nessa Thropp", household: "b" },
      { name: "Milla Lee", household: "b" },
      // A shared first name isn't enough to be Boq.
      { name: "Boq Miller", household: "c" },
    ],
  });
  assert.deepEqual(rows.map((row) => [row.name, row.gifts.length]), [
    ["Boq Miller", 0],
    ["Glinda & Fiyero", 0],
    ["Nessa & Milla", 0],
    ["Oz Diggs", 1],
  ]);
});

test("what's left to say thanks for", () => {
  const gifts = [
    gift("1", "Dutch oven", ["g"]),
    gift("2", "Candles", ["r"], { thanked: true }),
    gift("3", "Coffee set", ["g"], { way: "out" }),
    gift("4", "Socks", ["r"], { year: 2025 }),
    gift("5", "Puzzle", ["o"]),
  ];
  assert.deepEqual(giftsToThank(gifts, christmasRoundup(2026), ["5"]).map((g) => g.id), ["1"]);
  assert.equal(thanksText({ title: "Wool socks" }), "Thank you so much for the wool socks!");
});

test("the words on Home", () => {
  const roundup = christmasRoundup(2026);
  assert.equal(roundupQuestion(roundup, false), "Who gave you what this Christmas?");
  assert.equal(roundupQuestion(roundup, true), "Who gave you both what this Christmas?");
  const rows = roundupRows({ history, roundup, way: "in" });
  assert.equal(roundupLine(rows), "3 people are ready to fill in. Already there: Dutch oven.");
  assert.equal(roundupLine([]), "0 people are ready to fill in.");
});

test("a row stays in its place when a gift gives it a new key", () => {
  const rowOf = (key: string, name: string, id?: string) => ({
    key, name, people: [{ id, name }], gifts: [], lastTime: null, nothing: false,
  });
  const first = placeRows([rowOf("n-aunt rose", "Aunt Rose"), rowOf("n-priya shah", "Priya Shah")], []);
  assert.deepEqual(first.rows.map(({ place, row }) => [place, row.name]), [[0, "Aunt Rose"], [1, "Priya Shah"]]);
  // Priya has a row in the history now, and the server lists her first.
  const second = placeRows([rowOf("p", "Priya Shah", "p"), rowOf("n-aunt rose", "Aunt Rose")], first.places);
  assert.deepEqual(second.rows.map(({ place, row }) => [place, row.key]), [[0, "n-aunt rose"], [1, "p"]]);
  // Two people with one name keep a row each, and new people go last.
  const third = placeRows([rowOf("p", "Priya Shah", "p"), rowOf("p2", "Priya Shah", "p2"), rowOf("n-aunt rose", "Aunt Rose")], second.places);
  assert.deepEqual(third.rows.map(({ place, row }) => [place, row.key]), [[0, "n-aunt rose"], [1, "p"], [2, "p2"]]);
});

test("what an empty row asks", () => {
  const one = { name: "Oz Diggs", people: [{ name: "Oz Diggs" }] };
  const two = { name: "Glinda & Fiyero", people: [{ name: "Glinda Upland" }, { name: "Fiyero Tigelaar" }] };
  assert.equal(rowQuestion("in", one), "What did Oz give you?");
  assert.equal(rowQuestion("out", one), "What did you give Oz?");
  assert.equal(rowQuestion("in", two), "What did they give you?");
  assert.equal(rowQuestion("out", two), "What did you give them?");
});

test("someone added by hand gives way to their own row", () => {
  const roundup = christmasRoundup(2026);
  const mom = addedRow([{ name: "Mom" }]);
  assert.equal(mom.name, "Mom");
  const before = roundupRows({ history, roundup, way: "in", guests: [], nothing: [] });
  assert.deepEqual(withAddedRows(before, [mom]).slice(-1), [mom]);
  // The gift gave her a row.
  const after = roundupRows({
    history: { ...history, people: [...history.people, person("m", "Mom")], gifts: [...history.gifts, gift("9", "Jam", ["m"])] },
    roundup,
    way: "in",
    guests: [],
    nothing: [],
  });
  assert.equal(withAddedRows(after, [mom]).filter((row) => row.name === "Mom").length, 1);
});

test("a row's gift is for the round-up's occasion, and from both with a partner", () => {
  const roundup = christmasRoundup(2026);
  const max = { id: "m", name: "Max" };
  const save = (people: { id?: string; name: string }[], partner: { id: string; name: string } | null) =>
    roundupGift({ title: "Jam", way: "in", row: { people }, roundup, partner });
  const saved = save([{ id: "r", name: "Aunt Rose" }], max);
  assert.deepEqual([saved.occasion, saved.year, saved.month, saved.ours], ["Christmas", 2026, null, "both"]);
  assert.equal(save([{ id: "r", name: "Aunt Rose" }], null).ours, "me");
  assert.equal(save([max], max).ours, "me");
});
