// Run with: node --test src/lib/address-requests.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addressProblem,
  ADDRESS_REQUEST_WORDS,
  cleanAddress,
  cleanAskerName,
  emailsOwner,
  MAX_ADDRESS_LENGTH,
} from "./address-requests.ts";
import { LIST_OWNER } from "./registry-copy.ts";

const NOW = Date.parse("2026-12-12T12:00:00Z");
const daysAgo = (days: number) => new Date(NOW - days * 24 * 60 * 60 * 1000).toISOString();

test("a first request emails the owner", () => {
  assert.equal(emailsOwner(null, NOW), true);
});

test("asking again soon doesn't email the owner again", () => {
  assert.equal(emailsOwner({ status: "open", asked_at: daysAgo(0) }, NOW), false);
  assert.equal(emailsOwner({ status: "open", asked_at: daysAgo(2.9) }, NOW), false);
  assert.equal(emailsOwner({ status: "open", asked_at: daysAgo(3) }, NOW), true);
});

test("a guest who lost the address can ask for it again the next day", () => {
  assert.equal(emailsOwner({ status: "sent", asked_at: daysAgo(0.5) }, NOW), false);
  assert.equal(emailsOwner({ status: "sent", asked_at: daysAgo(1) }, NOW), true);
});

test("a guest the owner turned down can't ask again", () => {
  assert.equal(emailsOwner({ status: "declined", asked_at: daysAgo(400) }, NOW), false);
});

test("a name is kept to one short line", () => {
  assert.equal(cleanAskerName("  Alex\r\n Kim\u0000 "), "Alex Kim");
  assert.equal(cleanAskerName("a".repeat(200)).length, 80);
  assert.equal(cleanAskerName(undefined), "");
});

test("an address keeps its lines", () => {
  assert.equal(cleanAddress(" 12 Oak St \r\n  Apt 4\n\n\n\nReno, NV 89501 \n"), "12 Oak St\nApt 4\n\nReno, NV 89501");
  assert.equal(cleanAddress(null), "");
});

test("an address can't be empty or too long", () => {
  assert.equal(addressProblem("12 Oak St"), null);
  assert.ok(addressProblem(""));
  assert.equal(addressProblem("a".repeat(MAX_ADDRESS_LENGTH)), null);
  assert.ok(addressProblem("a".repeat(MAX_ADDRESS_LENGTH + 1)));
});

test("the words read right for a list that names nobody", () => {
  assert.equal(ADDRESS_REQUEST_WORDS.title(LIST_OWNER), "Ask the list's owner for their address");
  assert.equal(ADDRESS_REQUEST_WORDS.none(LIST_OWNER), "The list's owner hasn't added a shipping address.");
});
