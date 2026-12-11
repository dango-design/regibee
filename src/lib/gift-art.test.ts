// Run with: node --test src/lib/gift-art.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { GIFT_ART_KEYS, giftArtFor, giftArtShapes, giftArtSvg, guessGiftArt, readGiftArt, GIFT_ART_CSS_COLORS } from "./gift-art.ts";

test("the item's name picks the picture", () => {
  assert.equal(guessGiftArt({ title: "Ember travel mug" }), "mug");
  assert.equal(guessGiftArt({ title: "Cozy knit sweater, size M" }), "shirt");
  assert.equal(guessGiftArt({ title: "The Wild Robot (hardcover)" }), "book");
  assert.equal(guessGiftArt({ title: "Sony WH-1000XM5 headphones" }), "headphones");
  assert.equal(guessGiftArt({ title: "Wingspan board game" }), "dice");
  assert.equal(guessGiftArt({ title: "Jellycat bunny" }), "teddy");
  assert.equal(guessGiftArt({ title: "UPPAbaby Vista stroller" }), "stroller");
  assert.equal(guessGiftArt({ title: "Dr. Brown's bottles" }), "babybottle");
  assert.equal(guessGiftArt({ title: "Le Creuset Dutch oven" }), "pot");
  assert.equal(guessGiftArt({ title: "Amazon gift card" }), "card");
});

test("a longer phrase beats a single word", () => {
  // "night light" is the nursery's, not the lamp's "light".
  assert.equal(guessGiftArt({ title: "Hatch night light" }), "crib");
  // "travel mug" is a mug, not travel.
  assert.equal(guessGiftArt({ title: "Stanley travel mug" }), "mug");
  // "dog toy" is for pets, not toys.
  assert.equal(guessGiftArt({ title: "Squeaky dog toy" }), "paw");
  // A bedside sleeper is a bassinet, not baby clothes, and a baby monitor is a camera, not a computer screen.
  assert.equal(guessGiftArt({ title: "Halo BassiNest Swivel Sleeper" }), "crib");
  assert.equal(guessGiftArt({ title: "Nanit Pro Smart Baby Monitor" }), "camera");
  assert.equal(guessGiftArt({ title: "Hand-knit Baby Blanket" }), "blanket");
  assert.equal(guessGiftArt({ title: "Cotton footed sleeper" }), "onesie");
});

test("words match whole words only", () => {
  // "hat" isn't in "that", and "top" isn't in "laptop".
  assert.equal(guessGiftArt({ title: "That thing we talked about" }), "gift");
  assert.equal(guessGiftArt({ title: "Laptop stand" }), "laptop");
});

test("the category picks the picture when the name says nothing", () => {
  assert.equal(guessGiftArt({ title: "Something from Etsy", categoryName: "Nursery & Sleep" }), "crib");
  assert.equal(guessGiftArt({ title: "Hatch Rest", categoryName: "Bath" }), "duck");
  assert.equal(guessGiftArt({ title: "4moms MamaRoo", categoryName: "Nursery" }), "crib");
  assert.equal(guessGiftArt({ title: "Something from Etsy", categoryName: "Shoes" }), "shoe");
  assert.equal(guessGiftArt({ title: "Something from Etsy", categoryName: "Electronics" }), "laptop");
  assert.equal(guessGiftArt({ title: "Something from Etsy", categoryName: "Candles" }), "candle");
  assert.equal(guessGiftArt({ title: "Something from Etsy", categoryName: "Home & Kitchen" }), "lamp");
});

test("the name wins over the category", () => {
  assert.equal(guessGiftArt({ title: "Wooden blocks", categoryName: "Nursery & Sleep" }), "blocks");
});

test("nothing that fits gives a present", () => {
  assert.equal(guessGiftArt({ title: "Surprise me" }), "gift");
  assert.equal(guessGiftArt({ title: "Xyz", categoryName: "Other" }), "gift");
  assert.equal(guessGiftArt({ title: "" }), "gift");
});

test("an owner's pick wins, and an unknown pick is guessed again", () => {
  assert.equal(giftArtFor({ gift_art: "plant", title: "Coffee mug" }), "plant");
  assert.equal(giftArtFor({ gift_art: "rocket", title: "Coffee mug" }), "mug");
  assert.equal(giftArtFor({ gift_art: null, title: "Coffee mug" }), "mug");
});

test("readGiftArt only takes our keys", () => {
  assert.equal(readGiftArt("duck"), "duck");
  assert.equal(readGiftArt("toString"), null);
  assert.equal(readGiftArt(""), null);
  assert.equal(readGiftArt(42), null);
});

test("every picture draws", () => {
  for (const key of GIFT_ART_KEYS) {
    const svg = giftArtSvg(key, "light");
    assert.match(svg, /^<svg [^>]*viewBox="0 0 100 100"/);
    assert.ok(!svg.includes("undefined"), key);
    assert.ok(!giftArtShapes(key, GIFT_ART_CSS_COLORS).includes("undefined"), key);
  }
  assert.match(giftArtSvg("gift", "dark", { wide: 2 }), /viewBox="-50 0 200 100"/);
});
