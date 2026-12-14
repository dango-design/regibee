// Draws the invitations' scenes and saves them to public/scenes, with where
// their lights and balloons are in src/lib/event-scene-parts.ts.
//
//   npm run scenes                  draws them all
//   npm run scenes painted-winter   draws the ones named
//
// It uses Playwright's Chromium, which the end-to-end tests already install.
// See README.md.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "../..");
const OUT = join(ROOT, "public/scenes");
const PARTS = join(ROOT, "src/lib/event-scene-parts.ts");

const SCENES = {
  painted: ["winter", "garden", "evening", "meadow", "balloons", "sea", "autumn", "night", "moon", "ducks", "aurora", "lavender", "lanterns", "brunch", "books", "campfire"],
  paper: ["winter", "garden", "sea", "autumn", "balloons", "mobile", "woodland", "party", "space", "ocean", "city", "court", "games", "pizza", "stage", "pool"],
  print: ["winter", "garden", "evening", "sea", "autumn", "stork", "elephants", "desert", "dinosaurs", "haunted", "stadium", "cookout", "movies", "cocktails"],
};
const SHAPES = { wide: [1920, 1200], tall: [860, 1500] };
// Grain doesn't compress well, so the prints are saved a little smaller.
const QUALITY = { painted: 0.8, paper: 0.8, print: 0.5 };
/** The most lights a page animates on one scene. */
const MAX_LIGHTS = 40;

const only = process.argv.slice(2);
const header = readFileSync(PARTS, "utf8").split("// ---")[0];
const parts = JSON.parse(readFileSync(PARTS, "utf8").match(/= (\{[\s\S]*\});/)[1]);
const percent = (n) => Math.round(n * 10000) / 100;
const save = (name, url) => writeFileSync(join(OUT, name), Buffer.from(url.split(",")[1], "base64"));

const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=metal"] });
const page = await browser.newPage();
page.on("pageerror", (error) => {
  throw error;
});
await page.goto(`file://${join(HERE, "page.html")}`);

for (const [style, names] of Object.entries(SCENES)) {
  for (const name of names) {
    const id = `${style}-${name}`;
    if (only.length && !only.includes(id)) continue;
    parts[id] = {};
    for (const [shape, [width, height]] of Object.entries(SHAPES)) {
      const drawn = await page.evaluate(
        (args) => window.drawScene(...args),
        [style, name, width, height, QUALITY[style]],
      );
      save(`${id}-${shape}.webp`, drawn.picture);
      if (shape === "wide") save(`${id}-small.webp`, drawn.small);
      const step = Math.max(1, Math.ceil(drawn.lights.length / MAX_LIGHTS));
      parts[id][shape] = {
        lights: drawn.lights.filter((_, i) => i % step === 0).map((light) => light.map(percent)),
        floats: drawn.sprites.map((sprite, i) => {
          const file = `${id}-${shape}-float-${i}.webp`;
          save(file, sprite.picture);
          return { file, x: percent(sprite.x), y: percent(sprite.y), w: percent(sprite.w), h: percent(sprite.h) };
        }),
      };
    }
    console.log(id);
  }
}
await browser.close();
writeFileSync(
  PARTS,
  `${header}// ---\nexport const SCENE_PARTS: Record<string, Record<SceneShape, SceneParts>> = ${JSON.stringify(parts)};\n`,
);
