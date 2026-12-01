import { test } from "node:test";
import assert from "node:assert/strict";
import { parseThemeChoice } from "./theme-choice.ts";

test("a saved light or dark is kept, anything else follows the device", () => {
  assert.equal(parseThemeChoice("light"), "light");
  assert.equal(parseThemeChoice("dark"), "dark");
  assert.equal(parseThemeChoice(null), "device");
  assert.equal(parseThemeChoice(undefined), "device");
  assert.equal(parseThemeChoice("Dark"), "device");
  assert.equal(parseThemeChoice("device"), "device");
});
