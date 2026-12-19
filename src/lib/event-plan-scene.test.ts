import assert from "node:assert/strict";
import { test } from "node:test";
import { sceneForTheme } from "./event-plan-scene.ts";

test("a theme finds the scene that shares a word with it", () => {
  assert.equal(sceneForTheme("Forest woodland")?.id, "paper-woodland");
  assert.equal(sceneForTheme("Dinosaurs")?.id, "print-dinosaurs");
  assert.equal(sceneForTheme("Outer space")?.id, "paper-space");
});

test("no theme, or one no scene suits, finds none", () => {
  assert.equal(sceneForTheme(""), null);
  assert.equal(sceneForTheme("Roaring twenties"), null);
  // Words many scenes share say nothing.
  assert.equal(sceneForTheme("Baby shower party"), null);
});
