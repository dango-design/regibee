// Run with: node --test src/lib/edit-event-sections.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { backFromEdit, savedEditHref } from "./edit-event-sections.ts";

test("a saved edit goes back to its tab, and a new gift exchange opens its own", () => {
  const back = backFromEdit("/dashboard/events/1", "settings");
  assert.equal(back, "/dashboard/events/1?tab=settings");
  assert.equal(savedEditHref(back, "gifts", true), back);
  assert.equal(savedEditHref(back, "exchange", true), "/dashboard/events/1?tab=exchange");
  // Saved with the exchange off, there's no such tab.
  assert.equal(savedEditHref(back, "exchange", false), back);
  assert.equal(savedEditHref(back, undefined, true), back);
});
