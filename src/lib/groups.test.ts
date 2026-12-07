// Run with: node --test src/lib/groups.test.ts
// Node runs TypeScript directly since version 23.6.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  exchangeFinished,
  groupExchanges,
  memberCountLabel,
  newGuestIds,
  newPeople,
  personKey,
  readGroupName,
  type GroupEvent,
} from "./groups.ts";

test("the same email is the same person, whatever the name or case", () => {
  assert.equal(personKey({ name: "Ann", email: "Ann@Example.com " }), personKey({ name: "Annie", email: "ann@example.com" }));
  assert.notEqual(personKey({ name: "Ann", email: null }), personKey({ name: "Ann", email: "ann@example.com" }));
  assert.equal(personKey({ name: " Grandma ", email: null }), personKey({ name: "grandma", email: null }));
});

test("only people not on the list yet are added, once each", () => {
  const existing = [
    { name: "Ann", email: "ann@example.com" },
    { name: "Grandma", email: null },
  ];
  const incoming = [
    { name: "Ann Lee", email: "ANN@example.com" },
    { name: "grandma", email: null },
    { name: " Ben ", email: " Ben@Example.com" },
    { name: "Ben again", email: "ben@example.com" },
    { name: "   ", email: null },
    { name: "Cy", email: null },
  ];
  assert.deepEqual(newPeople(existing, incoming), [
    { name: "Ben", email: "ben@example.com" },
    { name: "Cy", email: null },
  ]);
});

test("group names are trimmed and must fit", () => {
  assert.deepEqual(readGroupName("  The   Chens "), { name: "The Chens" });
  assert.deepEqual(readGroupName(""), { error: "Give the group a name." });
  assert.ok("error" in readGroupName("x".repeat(81)));
});

test("member counts read naturally", () => {
  assert.equal(memberCountLabel(1), "1 person");
  assert.equal(memberCountLabel(4), "4 people");
});

test("drawing names is over once names are drawn, whatever the date", () => {
  const exchange = { exchangeKind: "draw" as const, event_date: "2025-12-20", created_at: "2025-11-01T10:00:00Z" };
  assert.equal(exchangeFinished({ ...exchange, drawn: false }, "2026-11-28"), false);
  assert.equal(exchangeFinished({ ...exchange, drawn: true }, "2025-11-28"), true);
});

test("everyone gives everyone is over once its day has passed", () => {
  const exchange = { exchangeKind: "everyone" as const, drawn: false, created_at: "2025-11-01T10:00:00Z" };
  assert.equal(exchangeFinished({ ...exchange, event_date: "2025-12-20" }, "2025-12-19"), false);
  assert.equal(exchangeFinished({ ...exchange, event_date: "2025-12-20" }, "2025-12-20"), false);
  assert.equal(exchangeFinished({ ...exchange, event_date: "2025-12-20" }, "2025-12-21"), true);
});

test("everyone gives everyone with no date is over once the year it was made in has ended", () => {
  const exchange = { exchangeKind: "everyone" as const, drawn: false, event_date: null, created_at: "2025-11-01T10:00:00Z" };
  assert.equal(exchangeFinished(exchange, "2025-12-31"), false);
  assert.equal(exchangeFinished(exchange, "2026-01-01"), true);
});

test("a group's newest exchange is this year's until it's over", () => {
  const event = (id: string, extra: Partial<GroupEvent>): GroupEvent => ({
    id,
    slug: id,
    title: id,
    event_date: null,
    created_at: "2025-11-01T10:00:00Z",
    hasExchange: true,
    drawn: false,
    exchangeKind: "draw",
    finished: false,
    ...extra,
  });
  const bbq = event("bbq", { hasExchange: false });
  const lastYear = event("2025", { finished: true, exchangeKind: "everyone" });
  const thisYear = event("2026", {});

  assert.deepEqual(groupExchanges([]), { current: null, last: null });
  assert.deepEqual(groupExchanges([bbq, lastYear]), { current: null, last: lastYear });
  assert.deepEqual(groupExchanges([thisYear, bbq, lastYear]), { current: thisYear, last: lastYear });
  // An older one that never finished isn't this year's.
  assert.deepEqual(groupExchanges([lastYear, thisYear]), { current: null, last: lastYear });
});

test("matches each group member to the guest they became", () => {
  const members = [
    { id: "a", name: "Ann", email: "Ann@Example.com" },
    { id: "b", name: "Grandma", email: null },
    // A repeat newPeople skipped: the first Ann got the guest.
    { id: "c", name: "Annie", email: "ann@example.com" },
    // Already on the guest list, so no new guest.
    { id: "d", name: "Ben", email: "ben@example.com" },
  ];
  const ids = newGuestIds(members, [
    { id: "g1", name: "Ann", email: "ann@example.com" },
    { id: "g2", name: "Grandma", email: null },
  ]);
  assert.deepEqual([...ids], [
    ["a", "g1"],
    ["b", "g2"],
  ]);
});
