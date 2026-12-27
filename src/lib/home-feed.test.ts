// Run with: node --test src/lib/home-feed.test.ts
// Node runs TypeScript directly since version 23.6.

import { test } from "node:test";
import assert from "node:assert/strict";
import type { DashboardEvent, DashboardUpdate } from "./dashboard-page-types.ts";
import {
  birthdayIsSoon,
  comingUpEvents,
  daysUntil,
  featuredEvent,
  followingUpdateText,
  homeUpdateText,
  hostInvitePath,
  hostInviteText,
  plainText,
  timeAgo,
} from "./home-feed.ts";

const TODAY = "2026-11-20";

function update(overrides: Partial<DashboardUpdate>): DashboardUpdate {
  return {
    id: "u",
    kind: "gifts",
    targetId: "list",
    targetTitle: "Christmas list",
    count: 1,
    itemTitle: null,
    name: null,
    photoUrl: null,
    yes: 0,
    at: "2026-11-20T10:00:00Z",
    ...overrides,
  };
}

function event(overrides: Partial<DashboardEvent>): DashboardEvent {
  return {
    id: "e",
    slug: "e-1",
    title: "Game night",
    eventType: "gathering",
    eventDate: "2026-11-21",
    time: "7 PM",
    role: "host",
    summary: { guests: 3, attending: 2, maybe: 0, pending: 1 },
    ...overrides,
  };
}

test("gifts name the giver and the item when there's one", () => {
  const parts = homeUpdateText(update({ name: "Priya", itemTitle: "Wool slippers" }));
  assert.equal(plainText(parts), "Priya is giving Wool slippers from Christmas list");
  assert.deepEqual(parts[0], { text: "Priya", strong: true });
  assert.equal(plainText(homeUpdateText(update({ name: "Priya" }))), "Priya is giving a gift from Christmas list");
});

test("several gifts are counted", () => {
  assert.equal(plainText(homeUpdateText(update({ count: 2 }))), "2 gifts on Christmas list");
});

test("items say who added them", () => {
  const one = update({ kind: "items", name: "Alex", itemTitle: "Stand mixer", targetTitle: "Kitchen ideas" });
  assert.equal(plainText(homeUpdateText(one)), "Alex added Stand mixer to Kitchen ideas");
  assert.equal(plainText(homeUpdateText({ ...one, count: 3, itemTitle: null })), "Alex added 3 items to Kitchen ideas");
});

test("suggestions", () => {
  const one = update({ kind: "suggestions", name: "Jo", itemTitle: "Bath toys", targetTitle: "Baby registry" });
  assert.equal(plainText(homeUpdateText(one)), "Jo suggested Bath toys for Baby registry");
  assert.equal(plainText(homeUpdateText({ ...one, count: 2, name: null, itemTitle: null })), "2 suggestions for Baby registry");
});

test("RSVPs say yes only when everyone said yes", () => {
  const rsvps = update({ kind: "rsvps", targetTitle: "Game night" });
  assert.equal(plainText(homeUpdateText({ ...rsvps, name: "Sam", yes: 1 })), "Sam said yes to Game night");
  assert.equal(plainText(homeUpdateText({ ...rsvps, name: "Sam", yes: 0 })), "Sam replied to Game night");
  assert.equal(plainText(homeUpdateText({ ...rsvps, count: 2, yes: 2 })), "2 people said yes to Game night");
  assert.equal(plainText(homeUpdateText({ ...rsvps, count: 3, yes: 1 })), "3 replies to Game night");
});

test("following updates name the item when there's one", () => {
  const base = {
    id: "l",
    slug: "s",
    listTitle: "Birthday wishlist",
    ownerName: "Maya",
    ownerPhotoUrl: null,
    at: "2026-11-20T10:00:00Z",
  };
  assert.equal(
    plainText(followingUpdateText({ ...base, count: 1, items: [{ id: "a", title: "Rain jacket", imageUrl: null }] })),
    "Maya added Rain jacket to Birthday wishlist",
  );
  assert.equal(plainText(followingUpdateText({ ...base, count: 3, items: [] })), "Maya added 3 items to Birthday wishlist");
});

test("timeAgo", () => {
  const now = new Date("2026-11-20T18:00:00Z");
  assert.equal(timeAgo("2026-11-20T17:59:30Z", now), "Just now");
  assert.equal(timeAgo("2026-11-20T17:55:00Z", now), "5 minutes ago");
  assert.equal(timeAgo("2026-11-20T16:00:00Z", now), "2 hours ago");
  assert.equal(timeAgo("2026-11-19T12:00:00Z", now), "Yesterday");
  assert.equal(timeAgo("2026-11-16T12:00:00Z", now), "4 days ago");
  assert.equal(timeAgo("2026-11-02T12:00:00Z", now), "Nov 2");
});

test("featuredEvent picks an event today or tomorrow the user hosts or is going to", () => {
  assert.equal(featuredEvent([event({})], TODAY)?.when, "Tomorrow");
  assert.equal(featuredEvent([event({ eventDate: TODAY })], TODAY)?.when, "Today");
  assert.equal(featuredEvent([event({ eventDate: "2026-11-22" })], TODAY), null);
  assert.equal(featuredEvent([event({ role: "guest", summary: null, rsvp: "maybe" })], TODAY), null);
  assert.equal(featuredEvent([event({ role: "guest", summary: null, rsvp: "yes" })], TODAY)?.when, "Tomorrow");
  assert.equal(featuredEvent([event({ role: "celebrating", summary: null })], TODAY), null);
});

test("featuredEvent puts an event that's on now first, even one from yesterday", () => {
  const later = event({ id: "later", eventDate: TODAY });
  const on = event({ id: "on", eventDate: TODAY, onNow: true });
  assert.deepEqual(featuredEvent([later, on], TODAY), { event: on, when: "Now" });
  // Past midnight.
  const late = event({ id: "late", eventDate: "2026-11-19", onNow: true });
  assert.deepEqual(featuredEvent([late, later], TODAY), { event: late, when: "Now" });
  // On now, but the user only said maybe.
  assert.equal(featuredEvent([{ ...on, role: "guest", summary: null, rsvp: "maybe" }, later], TODAY)?.event.id, "later");
});

test("birthdays within two weeks", () => {
  assert.equal(birthdayIsSoon("2026-11-20", TODAY), true);
  assert.equal(birthdayIsSoon("2026-12-04", TODAY), true);
  assert.equal(birthdayIsSoon("2026-12-05", TODAY), false);
  assert.equal(daysUntil("2026-11-20", TODAY), "Today");
  assert.equal(daysUntil("2026-11-21", TODAY), "Tomorrow");
  assert.equal(daysUntil("2026-11-30", TODAY), "In 10 days");
});

test("a co-host invitation names who asked and the event, in bold", () => {
  const parts = hostInviteText({ inviterName: "Ana", title: "Game night" });
  assert.equal(plainText(parts), "Ana asked you to co-host Game night");
  assert.deepEqual(
    parts.filter((part) => part.strong).map((part) => part.text),
    ["Ana", "Game night"],
  );
});

test("a co-host invitation opens its accept page", () => {
  assert.equal(hostInvitePath({ token: "abc123" }), "/host-invite/abc123");
});

test("Coming up leaves out the large card's event and invitations to answer", () => {
  const events = [event({ id: "tomorrow" }), event({ id: "invited", role: "guest", rsvp: "pending" }), event({ id: "later" })];
  assert.deepEqual(
    comingUpEvents(events, "tomorrow", [{ id: "invited" }]).map((e) => e.id),
    ["later"],
  );
  assert.equal(comingUpEvents(events, undefined, []).length, 3);
});
