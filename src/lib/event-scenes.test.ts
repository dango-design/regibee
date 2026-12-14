// Run with: node --test src/lib/event-scenes.test.ts

import { existsSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { contrast } from "./event-colors.ts";
import { TITLE_FONTS, eventPattern } from "./event-design.ts";
import { EVENT_SCENES, SCENE_RATIOS, SCENE_STYLES, eventScene, sceneFloatPicture, sceneOnCard, sceneParts, scenePicture, scenesFor } from "./event-scenes.ts";

const file = (address: string) => new URL(`../../public${address.replace(/\?.*$/, "")}`, import.meta.url);

test("every scene has its pictures, and every balloon its own", () => {
  for (const scene of EVENT_SCENES) {
    for (const picture of ["wide", "tall", "small"] as const) {
      assert.ok(existsSync(file(scenePicture(scene.id, picture))), `${scene.id} has no ${picture} picture. Run npm run scenes.`);
    }
    for (const shape of ["wide", "tall"] as const) {
      for (const float of sceneParts(scene.id, shape).floats) {
        assert.ok(existsSync(file(sceneFloatPicture(float.file))), `${float.file} is missing`);
      }
    }
  }
});

test("every scene uses a style, font and pattern that exist, and ids are unique", () => {
  assert.equal(new Set(EVENT_SCENES.map((scene) => scene.id)).size, EVENT_SCENES.length);
  for (const scene of EVENT_SCENES) {
    assert.ok(SCENE_STYLES.some((style) => style.id === scene.style), scene.id);
    assert.ok(scene.id.startsWith(`${scene.style}-`), scene.id);
    assert.ok(TITLE_FONTS.some((font) => font.id === scene.font), scene.id);
    assert.equal(eventPattern(scene.pattern).id, scene.pattern, scene.id);
    if (scene.motion === "glints") assert.ok(scene.glint, `${scene.id} needs to say where the water is`);
  }
});

test("words on every scene stand out from the shade behind them", () => {
  for (const scene of EVENT_SCENES) {
    const ink = scene.ink === "light" ? "#ffffff" : "#231b18";
    assert.ok(contrast(ink, scene.wash) >= 4.5, `${scene.id}: ${contrast(ink, scene.wash).toFixed(1)}`);
  }
});

test("every scene has a ground color for a list's page, and a cut inside the picture", () => {
  for (const { id, ground, stands } of EVENT_SCENES) {
    assert.match(ground, /^#[0-9a-f]{6}$/, id);
    for (const cut of Object.values(stands ?? {})) assert.ok(cut > 0.5 && cut <= 1, id);
  }
});

test("a scene drawn its own way on a phone is as wide as one, and shows its stork or moon between the words and the card", () => {
  // The space under the words, and how far the picture goes on behind the summary card (DesignedListHero).
  const gap = 160;
  const behindCard = 48;
  // Top and bottom of each in its wide picture, 0 to 1.
  const places: Record<string, [number, number]> = { "print-stork": [0.3, 0.47], "painted-moon": [0.14, 0.33] };
  const scenes = EVENT_SCENES.filter((scene) => scene.phone);
  assert.deepEqual(scenes.map((scene) => scene.id).sort(), Object.keys(places).sort());
  for (const { id, phone, stands } of scenes) {
    assert.ok(stands, id);
    assert.match(phone!.sky, /^#[0-9a-f]{6}$/, id);
    assert.ok(phone!.height * SCENE_RATIOS.wide >= 430, id);
    const [top, bottom] = places[id].map((place) => (phone!.stands - place) * phone!.height - behindCard);
    assert.ok(top <= gap && bottom > 0, `${id}: ${bottom} to ${top} above the card`);
  }
});

test("a card shows the stork and the moon whole, below the countdown, and the low part of every other scene", () => {
  // An event's card on a wide screen. The countdown's pill ends 36 pixels down.
  const card = { width: 398, height: 128 };
  const pill = 36;
  const places: Record<string, [number, number]> = { "print-stork": [0.3, 0.47], "painted-moon": [0.14, 0.33] };
  const picture = card.width / SCENE_RATIOS.wide;
  for (const scene of EVENT_SCENES) {
    const { left, top } = sceneOnCard(scene);
    const place = places[scene.id];
    if (!place) {
      assert.deepEqual([left, top], ["50%", "75%"], scene.id);
      continue;
    }
    const cut = (picture - card.height) * (parseFloat(top) / 100);
    assert.ok(place[0] * picture - cut >= pill - 2, `${scene.id} starts below the pill`);
    assert.ok(place[1] * picture - cut <= card.height, `${scene.id} ends inside the card`);
  }
});

test("the scenes that suit an event come first, and none go missing", () => {
  const christmas = scenesFor("christmas");
  assert.equal(christmas.length, EVENT_SCENES.length);
  assert.ok(christmas[0].suits.includes("christmas"));
  assert.equal(eventScene("nope"), null);
});
