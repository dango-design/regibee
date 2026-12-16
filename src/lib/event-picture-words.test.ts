import assert from "node:assert/strict";
import { test } from "node:test";
import { PICTURE_LINE_HEIGHT, pictureWordsCss, pictureWordsFits, pictureWordsSize } from "./event-picture-words.ts";

test("a square picture breaks a name into more lines than a wide one", () => {
  const title = "Lindaniel's Baby Shower";
  const square = pictureWordsSize(title, "classic", { width: 60, height: 60 }, 40);
  const wide = pictureWordsSize(title, "classic", { width: 320, height: 36 }, 40);
  assert.deepEqual(square.lines, ["Lindaniel's", "Baby Shower"]);
  assert.deepEqual(wide.lines, [title]);
  assert.ok(wide.size > square.size);
});

test("the name never runs past the box, however long it is", () => {
  for (const title of ["Party", "Sandra & Chris's Baby Shower", "Bartholomew-Featherstonehaugh", "A very long name for a party that goes on and on until nobody can read it at all"]) {
    for (const box of [{ width: 60, height: 60 }, { width: 160, height: 100 }, { width: 600, height: 120 }]) {
      const { size, lines } = pictureWordsSize(title, "modern", box, 40);
      assert.equal(lines.join(" "), title);
      assert.ok(size > 0 && size <= 40, title);
      assert.ok(size * lines.length * PICTURE_LINE_HEIGHT <= box.height + 0.001, title);
    }
  }
});

test("no name draws no words", () => {
  assert.deepEqual(pictureWordsFits("  ", null), []);
  assert.equal(pictureWordsCss("", null, { width: 0.8, height: 0.6 }, 30), "0px");
});

test("the CSS size offers each number of lines, under the largest size", () => {
  const css = pictureWordsCss("Game night", null, { width: 0.8, height: 0.6 }, 30);
  assert.match(css, /^min\(30px, max\(min\([\d.]+cqw, [\d.]+cqh\), min\([\d.]+cqw, [\d.]+cqh\)\)\)$/);
});
