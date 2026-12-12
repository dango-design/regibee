// Run with: node --test src/lib/card-snow.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { cardSnowPath } from "./card-snow.ts";

const points = (path: string) =>
  path
    .slice(1, -1)
    .split("L")
    .map((point) => point.split(",").map(Number));

test("the snow spans the card and lies over its top edge", () => {
  const all = points(cardSnowPath({ width: 320, cornerX: 16, cornerY: 16 }, 14));
  const xs = all.map(([x]) => x);
  assert.ok(Math.min(...xs) <= 3 && Math.max(...xs) >= 314);
  const middle = all.filter(([x]) => x === 159).map(([, y]) => y);
  // Some above the edge (14 down), some below it.
  assert.ok(Math.min(...middle) < 14 && Math.max(...middle) > 14);
});

test("on an arch, it follows the curve and thins out before the sides", () => {
  const all = points(cardSnowPath({ width: 320, cornerX: 160, cornerY: 120, arch: true }, 14));
  const depth = (x: number) => {
    const ys = all.filter(([px]) => px === x).map(([, y]) => y);
    return Math.max(...ys) - Math.min(...ys);
  };
  assert.ok(depth(159) > 5);
  assert.ok(depth(21) < 3);
  // The edge at the side is far below the crown.
  assert.ok(Math.min(...all.filter(([x]) => x === 21).map(([, y]) => y)) > 40);
});

test("it's the same every time", () => {
  const card = { width: 300, cornerX: 0, cornerY: 0 };
  assert.equal(cardSnowPath(card, 14), cardSnowPath(card, 14));
});
