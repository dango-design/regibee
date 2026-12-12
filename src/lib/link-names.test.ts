// Run with: node --test src/lib/link-names.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { EVENT_LINK, LIST_LINK, linkCode, linkSlug, queryString, renamedSlug, sameLinkCode } from "./link-names.ts";

test("a new title changes the readable part and keeps the code", () => {
  assert.equal(renamedSlug("maya-s-christmas-wishlist-k7m2p9qx4tab", "Maya's Wishlist", LIST_LINK), "maya-s-wishlist-k7m2p9qx4tab");
  // Links from before November 2026 end in 6 characters.
  assert.equal(renamedSlug("maya-s-christmas-wishlist-x4t9bz", "Maya's Wishlist", LIST_LINK), "maya-s-wishlist-x4t9bz");
  assert.equal(renamedSlug("leo-turns-3-k7m2p9qx", "Leo turns 4!", EVENT_LINK), "leo-turns-4-k7m2p9qx");
});

test("a title that reads the same in a link changes nothing", () => {
  assert.equal(renamedSlug("maya-s-wishlist-k7m2p9qx4tab", "MAYA'S wishlist!", LIST_LINK), "maya-s-wishlist-k7m2p9qx4tab");
});

test("a title with no letters or numbers", () => {
  assert.equal(renamedSlug("maya-s-wishlist-k7m2p9qx4tab", "🎁", LIST_LINK), "list-k7m2p9qx4tab");
  assert.equal(renamedSlug("maya-s-party-k7m2p9qx", "🎉", EVENT_LINK), "k7m2p9qx");
  // And back: an event's link can be the code alone.
  assert.equal(renamedSlug("k7m2p9qx", "Maya's party", EVENT_LINK), "maya-s-party-k7m2p9qx");
});

test("a long title is cut, with no hyphen left before the code", () => {
  assert.equal(linkSlug(`${"a".repeat(49)} and more`, "k7m2", LIST_LINK), `${"a".repeat(49)}-k7m2`);
  assert.equal(linkSlug(`${"a".repeat(39)} and more`, "k7m2", EVENT_LINK), `${"a".repeat(39)}-k7m2`);
});

test("an old link matches after a rename, not after the link was replaced", () => {
  assert.equal(sameLinkCode("maya-s-christmas-wishlist-k7m2p9qx4tab", "maya-s-wishlist-k7m2p9qx4tab"), true);
  assert.equal(sameLinkCode("maya-s-christmas-wishlist-k7m2p9qx4tab", "maya-s-wishlist-b8n3q2ry5ucd"), false);
  assert.equal(sameLinkCode("broken-", "also-broken-"), false);
  assert.equal(linkCode("k7m2p9qx"), "k7m2p9qx");
});

test("a redirect keeps the rest of the address", () => {
  assert.equal(queryString({ g: "a+b/c", x: ["1", "2"], none: undefined }), "?g=a%2Bb%2Fc&x=1&x=2");
  assert.equal(queryString({}), "");
});
