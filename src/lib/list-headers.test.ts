import { test } from "node:test";
import assert from "node:assert/strict";
import {
  HEADER_COLORS,
  HEADER_PATTERNS,
  headerChoice,
  headerOccasion,
  patternListIcon,
  startingHeader,
  listHeader,
  mergeHeaderChoice,
  parseHeaderChoice,
  patternTile,
  patternsFor,
  profileHeader,
} from "./list-headers.ts";
import { EVENT_ICONS } from "./event-design.ts";
import { LIST_OCCASIONS } from "./occasions.ts";

test("a list with nothing saved gets the light teal with dots", () => {
  assert.equal(headerChoice({}), null);
  assert.equal(headerChoice(null), null);
  const header = listHeader(headerChoice({ payment_methods: {} }));
  assert.equal(header.color.id, "sky");
  assert.equal(header.pattern.id, "dots");
});

test("a saved choice is read back", () => {
  const settings = { header: { color: "blush", pattern: "feet" } };
  assert.deepEqual(headerChoice(settings), { color: "blush", pattern: "feet" });
  const header = listHeader(headerChoice(settings));
  assert.equal(header.color.id, "blush");
  assert.equal(header.pattern.id, "feet");
});

test("an unknown color or pattern falls back for that half only", () => {
  const header = listHeader({ color: "neon", pattern: "hearts" });
  assert.equal(header.color.id, "sky");
  assert.equal(header.pattern.id, "hearts");
  assert.equal(listHeader({ color: "mint", pattern: 4 as unknown as string }).pattern.id, "dots");
});

test("only known colors and patterns can be saved", () => {
  assert.deepEqual(parseHeaderChoice({ color: "mint", pattern: "dreams", extra: 1 }), { color: "mint", pattern: "dreams" });
  assert.equal(parseHeaderChoice({ color: "mint" }), null);
  assert.equal(parseHeaderChoice({ color: "mint", pattern: "<script>" }), null);
  assert.equal(parseHeaderChoice("mint"), null);
  assert.equal(parseHeaderChoice(null), null);
});

test("patterns that suit the list come first, and none go missing", () => {
  const baby = patternsFor(headerOccasion("baby", null));
  assert.deepEqual(
    baby.slice(0, 5).map((p) => p.id),
    ["feet", "animals", "dreams", "baby", "hearts"],
  );
  assert.equal(baby.length, HEADER_PATTERNS.length);
  assert.equal(new Set(baby.map((p) => p.id)).size, HEADER_PATTERNS.length);
  assert.equal(patternsFor(headerOccasion("personal", "wedding"))[0].id, "hearts");
  // A wishlist's occasion doesn't change the picker.
  assert.equal(patternsFor(headerOccasion("personal", "christmas")), HEADER_PATTERNS);
  assert.equal(patternsFor(headerOccasion("personal", "other")), HEADER_PATTERNS);
});

test("a new list starts with a header for its occasion that the picker could save", () => {
  for (const occasion of LIST_OCCASIONS) {
    const header = startingHeader("personal", occasion);
    if (occasion === "other") assert.equal(header, null);
    else assert.deepEqual(parseHeaderChoice(header), header, occasion);
  }
  assert.deepEqual(startingHeader("personal", "christmas"), { color: "mint", pattern: "holiday" });
  assert.equal(startingHeader("personal", null), null);
  // Its guest page keeps the illustrated header until the owner picks a band.
  assert.equal(startingHeader("baby", null), null);
});

test("every pattern's icon is one the cards can draw", () => {
  const icons = new Set(EVENT_ICONS.map((icon) => icon.id));
  for (const pattern of HEADER_PATTERNS) assert.ok(icons.has(patternListIcon(pattern.id)), pattern.id);
  assert.equal(patternListIcon("holiday"), "tree");
  assert.equal(patternListIcon("dots"), "gift");
  assert.equal(patternListIcon(null), "gift");
});

test("every pattern but Plain draws a tile in the color it's given", () => {
  for (const pattern of HEADER_PATTERNS) {
    const tile = patternTile(pattern.id, "#123456");
    if (pattern.id === "plain") {
      assert.equal(tile, null);
      continue;
    }
    assert.ok(tile, pattern.id);
    assert.ok(tile.size > 0);
    assert.ok(tile.body.includes("#123456"), pattern.id);
  }
});

test("a see-through shape carries its own color and opacity, or link previews draw it solid", () => {
  for (const pattern of HEADER_PATTERNS) {
    for (const [tag] of (patternTile(pattern.id, "#123456")?.body ?? "").matchAll(/<[^>]*opacity[^>]*>/g)) {
      assert.doesNotMatch(tag, /^<g/, pattern.id);
      assert.match(tag, / fill='#123456'/, pattern.id);
    }
  }
});

test("colors and patterns have unique ids and every color has hex tones", () => {
  assert.equal(new Set(HEADER_COLORS.map((c) => c.id)).size, HEADER_COLORS.length);
  assert.equal(new Set(HEADER_PATTERNS.map((p) => p.id)).size, HEADER_PATTERNS.length);
  for (const color of HEADER_COLORS) {
    for (const tones of [color.light, color.dark]) {
      for (const value of Object.values(tones)) assert.match(value, /^#[0-9a-f]{6}$/);
    }
  }
});

test("the title's font and the photo's place are saved and read back", () => {
  const choice = { color: "rose", pattern: "dots", font: "script", photo: "cover" };
  assert.deepEqual(parseHeaderChoice(choice), choice);
  const header = listHeader(headerChoice({ header: choice }));
  assert.equal(header.font, "script");
  assert.equal(header.photo, "cover");
  // A list from before them, and values this version doesn't know.
  assert.equal(listHeader(null).font, "modern");
  assert.equal(listHeader(null).photo, "circle");
  assert.deepEqual(parseHeaderChoice({ color: "rose", pattern: "dots", font: "wingdings", photo: "tiled" }), {
    color: "rose",
    pattern: "dots",
  });
});

test("an older app build that sends no font or photo place keeps the saved ones", () => {
  const saved = headerChoice({ header: { color: "rose", pattern: "dots", font: "script", photo: "cover" } });
  assert.deepEqual(mergeHeaderChoice(saved, { color: "mint", pattern: "waves" }), {
    color: "mint",
    pattern: "waves",
    font: "script",
    photo: "cover",
  });
  assert.equal(mergeHeaderChoice(saved, { color: "mint", pattern: "waves", photo: "circle" }).photo, "circle");
});

test("a profile with nothing picked keeps one color, and different people get different ones", () => {
  assert.equal(profileHeader(null, "k7m2p9qx4t").color.id, profileHeader(null, "k7m2p9qx4t").color.id);
  const colors = new Set(["k7m2p9qx4t", "g4n8r2wd6h", "z5t7q3mc9k", "e2h6w9pa4r"].map((id) => profileHeader(null, id).color.id));
  assert.ok(colors.size > 1);
  assert.equal(profileHeader({ color: "iris", pattern: "stars" }, "k7m2p9qx4t").color.id, "iris");
});
