// Run with: node --test src/lib/gifts-given.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emailLikePattern,
  givenGiftLine,
  isGiftGivenBy,
  sameEmail,
  sortGivenLists,
  type GivenGift,
  type GivenPurchaseRow,
} from "./gifts-given.ts";

const NOW = Date.parse("2026-12-08T12:00:00Z");

function row(overrides: Partial<GivenPurchaseRow> = {}): GivenPurchaseRow {
  return {
    id: "p1",
    buyer_email: "Sam@Example.com",
    status: "purchased",
    reserved_until: null,
    recorded_by: null,
    ...overrides,
  };
}

function gift(id: string, createdAt: string, overrides: Partial<GivenGift> = {}): GivenGift {
  return {
    id,
    kind: "item",
    title: `Gift ${id}`,
    imageUrl: null,
    quantity: 1,
    amount: null,
    reservedUntil: null,
    covered: false,
    groupRole: null,
    href: null,
    createdAt,
    ...overrides,
  };
}

test("emails match without case or spaces", () => {
  assert.equal(sameEmail(" sam@example.com", "SAM@example.com "), true);
  assert.equal(sameEmail("sam@example.com", "sam@example.org"), false);
  assert.equal(sameEmail(null, "sam@example.com"), false);
});

test("a gift given with the account's email shows", () => {
  assert.equal(isGiftGivenBy(row(), "sam@example.com", NOW), true);
});

test("a gift given with another email doesn't", () => {
  assert.equal(isGiftGivenBy(row({ buyer_email: "sam.k@example.com" }), "sam@example.com", NOW), false);
  assert.equal(isGiftGivenBy(row({ buyer_email: null }), "sam@example.com", NOW), false);
});

test("a gift a manager recorded doesn't show, since the giver never gave their email", () => {
  assert.equal(isGiftGivenBy(row({ recorded_by: "manager-1" }), "sam@example.com", NOW), false);
});

test("a released gift doesn't show", () => {
  assert.equal(isGiftGivenBy(row({ status: "cancelled" }), "sam@example.com", NOW), false);
});

test("an open reservation shows, and one whose time ran out doesn't", () => {
  const open = row({ status: "reserved", reserved_until: "2026-12-09T12:00:00Z" });
  const ended = row({ status: "reserved", reserved_until: "2026-12-08T11:00:00Z" });
  assert.equal(isGiftGivenBy(open, "sam@example.com", NOW), true);
  assert.equal(isGiftGivenBy(ended, "sam@example.com", NOW), false);
});

test("a reservation with no end date counts as given", () => {
  assert.equal(isGiftGivenBy(row({ status: "reserved", reserved_until: null }), "sam@example.com", NOW), true);
});

test("the like pattern escapes the characters that match anything", () => {
  assert.equal(emailLikePattern(" sam_k%1\\@example.com "), "sam\\_k\\%1\\\\@example.com");
});

test("lists come newest first, and so do their gifts", () => {
  const sorted = sortGivenLists([
    { id: "a", title: "Older list", href: null, gifts: [gift("1", "2026-10-01T00:00:00Z")] },
    { id: "b", title: "Newer list", href: "/r/x", gifts: [gift("2", "2026-11-01T00:00:00Z"), gift("3", "2026-12-01T00:00:00Z")] },
    { id: "c", title: "Empty", href: null, gifts: [] },
  ]);
  assert.deepEqual(sorted.map((list) => list.id), ["b", "a"]);
  assert.deepEqual(sorted[0].gifts.map((g) => g.id), ["3", "2"]);
});

test("each kind of gift gets its own line", () => {
  assert.equal(givenGiftLine(gift("1", "")), null);
  assert.equal(givenGiftLine(gift("1", "", { quantity: 2 })), "2 of them");
  assert.equal(givenGiftLine(gift("1", "", { covered: true })), "You covered it");
  assert.equal(givenGiftLine(gift("1", "", { kind: "fund", amount: 50 })), "You gave $50");
  assert.equal(givenGiftLine(gift("1", "", { kind: "fund", amount: 12.5 })), "You gave $12.50");
  assert.equal(givenGiftLine(gift("1", "", { kind: "group", groupRole: "organizer" })), "You started this group gift");
  assert.equal(givenGiftLine(gift("1", "", { kind: "group", groupRole: "pledger", amount: 20 })), "You chipped in $20");
});
