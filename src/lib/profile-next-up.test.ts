import { test } from "node:test";
import assert from "node:assert/strict";
import { nextUp } from "./profile-next-up.ts";

const list = (slug: string, event_date: string | null, registry_type = "personal") => ({
  slug,
  title: `List ${slug}`,
  event_date,
  registry_type,
});

test("the soonest of the birthday and the lists' dates shows", () => {
  const lists = [list("a", "2027-01-20"), list("b", null), list("c", "2026-11-30")];
  assert.deepEqual(nextUp({ birthday: { month: 12, day: 24 }, lists }, "2026-12-12"), {
    kind: "birthday",
    date: "2026-12-24",
    text: "Birthday in 12 days · December 24",
  });
  assert.deepEqual(nextUp({ birthday: { month: 3, day: 3 }, lists }, "2026-12-12"), {
    kind: "list",
    date: "2027-01-20",
    text: "List a · 39 days to go",
    slug: "a",
  });
});

test("a birthday today says so without the date", () => {
  assert.equal(nextUp({ birthday: { month: 12, day: 12 }, lists: [] }, "2026-12-12")?.text, "Birthday today");
});

test("a list on the birthday itself wins, since it opens something", () => {
  const next = nextUp({ birthday: { month: 1, day: 5 }, lists: [list("a", "2027-01-05")] }, "2026-12-12");
  assert.equal(next?.kind, "list");
});

test("a baby registry counts down to the due date", () => {
  assert.equal(nextUp({ lists: [list("a", "2026-12-20", "baby")] }, "2026-12-12")?.text, "List a · Due in 8 days");
});

test("nothing shows for dates that are past, missing or far off", () => {
  assert.equal(nextUp({ lists: [list("a", "2026-12-11"), list("b", null)] }, "2026-12-12"), null);
  assert.equal(nextUp({ birthday: { month: 6, day: 1 }, lists: [] }, "2026-12-12"), null);
});
