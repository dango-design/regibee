import { test } from "node:test";
import assert from "node:assert/strict";
import { blockedWord, blockedWordMessage, blockedWordsError, blockedWordsErrorUnlessSaved } from "./content-filter.ts";

test("finds the strongest swear words, inside longer words too", () => {
  assert.equal(blockedWord("what the fuck"), "fuck");
  assert.equal(blockedWord("Motherfucker!"), "Motherfucker");
  assert.equal(blockedWord("FUCKING great"), "FUCKING");
  assert.equal(blockedWord("you cunt"), "cunt");
});

test("finds slurs and sexual words on their own and with endings", () => {
  assert.equal(blockedWord("such a slut"), "slut");
  assert.equal(blockedWord("sluts"), "sluts");
  assert.equal(blockedWord("free porn here"), "porn");
  assert.equal(blockedWord("a retard"), "retard");
  assert.equal(blockedWord("that's retarded"), "retarded");
  assert.equal(blockedWord("faggots"), "faggots");
});

test("sees through look-alike characters, repeated letters and spacing", () => {
  assert.equal(blockedWord("fvck this"), "fvck");
  assert.equal(blockedWord("f0ck"), null);
  assert.equal(blockedWord("sh1t and $lut"), "$lut");
  assert.equal(blockedWord("fuuuuuck"), "fuuuuuck");
  assert.equal(blockedWord("f.u.c.k off"), "fuck");
  assert.equal(blockedWord("f u c k off"), "fuck");
  assert.equal(blockedWord("Fück"), "Fück");
  assert.equal(blockedWord("p0rn"), "p0rn");
});

test("lets milder swearing through", () => {
  for (const fine of ["damn it", "what the hell", "oh crap", "this is shit", "kick ass party", "bloody brilliant"]) {
    assert.equal(blockedWord(fine), null, fine);
  }
});

test("lets through words a gift list needs that hold a blocked word", () => {
  for (const fine of [
    "Flame retardant free crib mattress",
    "Scunthorpe United onesie",
    "Gender and sex reveal party",
    "Boob Design nursing top",
    "Hooker Furniture dresser",
    "Moby Dick ocean primer",
    "Cocktail shaker",
    "Peacock blue blanket",
    "Hancock family reunion",
    "The Owl and the Pussy-cat board book",
    "Pussy willow branches",
    "Cock-a-doodle-doo farm book",
    "Spic and Span cleaner",
    "Van Dyke brown frame",
    "Maine Coon cat tree",
    "Raccoon plush",
    "Cucumber slicer",
    "Document scanner",
    "Assassin's Creed",
    "Shitake mushroom kit",
    "Sniggering hyenas puzzle",
    "Bitcoin wallet",
    "Cumin and spice rack",
    "Kitchen sink",
    "Dickens collection",
    "Grape juice",
    "Analog clock",
    "Spice rack",
    "Faggio scooter",
    "Fiesta con amigos",
    "Niger travel guide",
    "Kids kayak",
    "Cocoon swaddle",
    "Bunny 4 sale 5 for 1",
  ]) {
    assert.equal(blockedWord(fine), null, fine);
  }
});

test("doesn't join words across ordinary spaces", () => {
  assert.equal(blockedWord("wash it"), null);
  assert.equal(blockedWord("I am a big fan"), null);
});

test("returns null for empty text", () => {
  assert.equal(blockedWord(""), null);
  assert.equal(blockedWord(null), null);
  assert.equal(blockedWord(undefined), null);
});

test("the message names the word", () => {
  assert.equal(blockedWordMessage("fuck"), 'Take out "fuck" and try again.');
});

test("blockedWordsError checks each text, and skips one that hasn't changed", () => {
  assert.equal(blockedWordsError(["Baby shower", "Come celebrate"]), null);
  assert.equal(blockedWordsError(["Baby shower", "fuck yes"]), 'Take out "fuck" and try again.');
  assert.equal(blockedWordsError(["Baby shower", "fuck yes"], ["Old name", "fuck yes"]), null);
  assert.equal(blockedWordsError([null, undefined, ""]), null);
});

test("blockedWordsErrorUnlessSaved only reads what's saved when a word is found", async () => {
  let reads = 0;
  const load = async () => {
    reads++;
    return ["slut"];
  };
  assert.equal(await blockedWordsErrorUnlessSaved(["fine"], load), null);
  assert.equal(reads, 0);
  assert.equal(await blockedWordsErrorUnlessSaved(["slut"], load), null);
  assert.equal(reads, 1);
  assert.equal(await blockedWordsErrorUnlessSaved(["slut!"], load), 'Take out "slut" and try again.');
});
