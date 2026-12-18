// Run with: node --test src/lib/edit-event-sections.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { backFromEdit, designerHref } from "./edit-event-sections.ts";

test("the edit page goes back to the tab its link was on", () => {
  assert.equal(backFromEdit("/dashboard/events/1", "overview"), "/dashboard/events/1");
  assert.equal(backFromEdit("/dashboard/events/1", "gifts"), "/dashboard/events/1?tab=gifts");
  assert.equal(backFromEdit("/dashboard/events/1", "settings"), "/dashboard/events/1?tab=settings");
  assert.equal(backFromEdit("/dashboard/events/1", undefined), "/dashboard/events/1?tab=settings");
});

test("the designer opens from Settings and goes back there", () => {
  assert.equal(
    designerHref("/dashboard/events/1/edit", "settings"),
    "/dashboard/events/1/edit?section=invitation&from=settings&design=1",
  );
});
