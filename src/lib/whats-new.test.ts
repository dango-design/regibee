// Run with: node --test src/lib/whats-new.test.ts
//
// The updates in the What's new box (src/lib/whats-new.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { POPUP_LIMITS, UPDATES, newestUpdateDate, popupUpdates, unseenUpdates, type Update } from "./whats-new.ts";

test("each kind of update is newest first, with a real date", () => {
  for (const size of ["big", "small"] as const) {
    const dates = UPDATES.filter((u) => u.size === size).map((u) => u.date);
    for (const date of dates) {
      assert.match(date, /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, date);
    }
    assert.deepEqual(dates, [...dates].sort().reverse(), `${size} updates out of order`);
  }
});

test("big updates have an icon and a sentence; small ones are one line", () => {
  for (const u of UPDATES) {
    if (u.size === "big") {
      assert.ok(u.icon, u.title);
      assert.ok(u.body, u.title);
    } else {
      assert.equal(u.body, undefined, u.title);
    }
  }
});

const sample: Update[] = [
  { date: "2026-11-30", size: "big", icon: "extension", title: "A", body: "a" },
  { date: "2026-11-29", size: "big", icon: "event", title: "B", body: "b" },
  { date: "2026-11-28", size: "big", icon: "moon", title: "C", body: "c" },
  { date: "2026-11-27", size: "big", icon: "eye", title: "D", body: "d" },
  { date: "2026-11-26", size: "small", title: "e" },
];

test("unseenUpdates leaves out what was seen and what came before the account", () => {
  assert.equal(unseenUpdates(sample, null, null).length, 5);
  assert.deepEqual(unseenUpdates(sample, "2026-11-28", null).map((u) => u.title), ["A", "B"]);
  assert.deepEqual(unseenUpdates(sample, null, "2026-11-29T10:00:00Z").map((u) => u.title), ["A"]);
  assert.deepEqual(unseenUpdates(sample, "2026-11-30", "2026-01-01T00:00:00Z"), []);
});

test("popupUpdates keeps the newest few of each kind", () => {
  const many: Update[] = Array.from({ length: POPUP_LIMITS.big + 2 }, (_, i) => ({
    date: "2026-11-30",
    size: "big",
    icon: "extension",
    title: `big ${i}`,
    body: "b",
  }));
  const { big, small } = popupUpdates([...many, ...sample.filter((u) => u.size === "small")]);
  assert.deepEqual(big.map((u) => u.title), many.slice(0, POPUP_LIMITS.big).map((u) => u.title));
  assert.deepEqual(small.map((u) => u.title), ["e"]);
});

test("newestUpdateDate", () => {
  assert.equal(newestUpdateDate(sample), "2026-11-30");
  assert.equal(newestUpdateDate([]), null);
});
