import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_CHECKLIST } from "./checklist-data.ts";
import { CHECKLIST_PICKS, PICKS_CHECKED, pickTitle, picksFor } from "./checklist-picks.ts";

const entries = new Map(DEFAULT_CHECKLIST.flatMap((category) => category.items.map((item) => [item.key, item] as const)));

test("picks belong to checklist entries for things, not gift funds", () => {
  for (const key of Object.keys(CHECKLIST_PICKS)) {
    const entry = entries.get(key);
    assert.ok(entry, `${key} isn't a checklist entry`);
    assert.ok(!entry.fund, `${key} is a gift fund`);
  }
});

test("every entry with picks has a few short points and two or three products", () => {
  for (const [key, { thinkAbout, picks }] of Object.entries(CHECKLIST_PICKS)) {
    assert.ok(thinkAbout.length >= 2 && thinkAbout.length <= 3, `${key}: ${thinkAbout.length} points`);
    for (const point of thinkAbout) assert.ok(point.length <= 75, `${key}: "${point}" is too long for a phone`);
    assert.ok(picks.length >= 2 && picks.length <= 3, `${key}: ${picks.length} picks`);
    for (const pick of picks) {
      assert.ok(pick.brand.trim() && pick.name.trim(), `${key}: a pick has no name`);
      assert.match(pick.price, /^\$\d/, `${key}: ${pick.name} price "${pick.price}"`);
      assert.ok(pick.goodFor.length <= 60, `${key}: "${pick.goodFor}" is too long for a phone`);
    }
  }
});

test("pick links are plain https product pages, each used once", () => {
  const seen = new Set<string>();
  for (const [key, { picks }] of Object.entries(CHECKLIST_PICKS)) {
    for (const pick of picks) {
      const url = new URL(pick.url);
      assert.equal(url.protocol, "https:", `${key}: ${pick.url}`);
      // No query or tracking: a pick's link is the same for every owner.
      assert.equal(url.search + url.hash, "", `${key}: ${pick.url} has a query or hash`);
      assert.ok(!seen.has(pick.url), `${pick.url} is used twice`);
      seen.add(pick.url);
    }
  }
});

test("PICKS_CHECKED is a year and month", () => {
  assert.match(PICKS_CHECKED, /^\d{4}-(0[1-9]|1[0-2])$/);
});

test("picksFor finds an entry's picks, and null for an entry without", () => {
  for (const key of Object.keys(CHECKLIST_PICKS)) assert.equal(picksFor({ key }), CHECKLIST_PICKS[key]);
  assert.equal(picksFor({ key: "washcloths" }), null);
});

test("pickTitle puts the brand first, once", () => {
  assert.equal(pickTitle({ brand: "UPPAbaby", name: "Vista V3" }), "UPPAbaby Vista V3");
  assert.equal(pickTitle({ brand: "Owlet", name: "Owlet Dream Sock" }), "Owlet Dream Sock");
});
