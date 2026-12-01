// Run with: node --test src/lib/gift-note-presets.test.ts
// Node runs TypeScript directly since version 23.6.

import { test } from "node:test";
import assert from "node:assert/strict";
import { GIFT_NOTE_PRESETS, giftNoteAfterPreset, giftNotePresetChosen } from "./gift-note-presets.ts";

const [noGifts, book] = GIFT_NOTE_PRESETS;

test("tapping a ready-made note fills in its text", () => {
  assert.equal(giftNoteAfterPreset("", noGifts.text), noGifts.text);
});

test("tapping the chosen note again clears it", () => {
  assert.equal(giftNoteAfterPreset(noGifts.text, noGifts.text), "");
  assert.equal(giftNoteAfterPreset(`${noGifts.text}\n`, noGifts.text), "");
});

test("tapping another note replaces the chosen one", () => {
  assert.equal(giftNoteAfterPreset(noGifts.text, book.text), book.text);
});

test("a note the host edited isn't chosen, so a tap puts the preset back", () => {
  const edited = `${noGifts.text} Really!`;
  assert.equal(giftNotePresetChosen(edited, noGifts.text), false);
  assert.equal(giftNoteAfterPreset(edited, noGifts.text), noGifts.text);
});
