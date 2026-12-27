// Run with: node --test src/lib/upcoming-events.test.ts
// Node runs TypeScript directly since version 23.6.

import { test } from "node:test";
import assert from "node:assert/strict";
import { countdownLabel, daysUntil } from "./occasions.ts";
import {
  UPCOMING_EVENTS_LIMIT,
  pickUpcomingEvents,
  waitingForReply,
  type InvitationCandidate,
  type UpcomingEventCandidate,
} from "./upcoming-events.ts";

const TODAY = "2026-11-20";

function event(id: string, eventDate: string | null, overrides: Partial<UpcomingEventCandidate> = {}): UpcomingEventCandidate {
  return {
    id,
    slug: `${id}-slug`,
    title: id,
    eventType: "birthday",
    eventDate,
    time: null,
    role: "host",
    summary: { guests: 0, attending: 0, maybe: 0, pending: 0 },
    ...overrides,
  };
}

test("daysUntil counts whole days between two dates", () => {
  assert.equal(daysUntil("2026-11-20", TODAY), 0);
  assert.equal(daysUntil("2026-11-21", TODAY), 1);
  assert.equal(daysUntil("2026-12-25", TODAY), 35);
  assert.equal(daysUntil("2026-11-19", TODAY), -1);
  // Across the end of daylight saving time and a new year.
  assert.equal(daysUntil("2027-03-15", "2026-10-30"), 136);
});

test("countdownLabel still words the countdown the same way", () => {
  assert.equal(countdownLabel("2026-11-20", TODAY, "personal"), "Today");
  assert.equal(countdownLabel("2026-11-21", TODAY, "personal"), "Tomorrow");
  assert.equal(countdownLabel("2026-12-02", TODAY, "personal"), "12 days to go");
  assert.equal(countdownLabel("2026-11-19", TODAY, "personal"), "Nov 19, 2026");
  assert.equal(countdownLabel("2026-12-02", TODAY, "baby"), "Due in 12 days");
});

test("pickUpcomingEvents keeps today's and later events, soonest first", () => {
  const picked = pickUpcomingEvents(
    [
      event("christmas", "2026-12-25"),
      event("yesterday", "2026-11-19"),
      event("today", "2026-11-20"),
      event("next-week", "2026-11-27"),
    ],
    TODAY,
  );
  assert.deepEqual(
    picked.map((e) => e.id),
    ["today", "next-week", "christmas"],
  );
});

test("pickUpcomingEvents leaves out events with no date", () => {
  const picked = pickUpcomingEvents([event("someday", null), event("soon", "2026-11-22")], TODAY);
  assert.deepEqual(
    picked.map((e) => e.id),
    ["soon"],
  );
});

test("pickUpcomingEvents shows at most three by default", () => {
  const picked = pickUpcomingEvents(
    ["2026-11-24", "2026-11-21", "2026-11-23", "2026-11-22", "2026-11-25"].map((date) => event(date, date)),
    TODAY,
  );
  assert.equal(UPCOMING_EVENTS_LIMIT, 3);
  assert.deepEqual(
    picked.map((e) => e.id),
    ["2026-11-21", "2026-11-22", "2026-11-23"],
  );
});

test("pickUpcomingEvents mixes hosted and celebrating events by date", () => {
  const picked = pickUpcomingEvents(
    [
      event("dinner", "2026-12-05"),
      event("shower", "2026-11-29", { role: "celebrating", summary: null }),
    ],
    TODAY,
  );
  assert.deepEqual(
    picked.map((e) => [e.id, e.role]),
    [
      ["shower", "celebrating"],
      ["dinner", "host"],
    ],
  );
});

test("pickUpcomingEvents keeps the first entry for an event listed twice", () => {
  const picked = pickUpcomingEvents(
    [event("party", "2026-12-01"), event("party", "2026-12-01", { role: "celebrating", summary: null })],
    TODAY,
  );
  assert.equal(picked.length, 1);
  assert.equal(picked[0].role, "host");
});

test("an event you're invited to that also celebrates you shows as an invitation", () => {
  // The dashboard passes hosted events, then invitations, then celebrating ones.
  const picked = pickUpcomingEvents(
    [
      event("shower", "2026-12-01", { role: "guest", summary: null, rsvp: "pending", guestToken: "t" }),
      event("shower", "2026-12-01", { role: "celebrating", summary: null }),
    ],
    TODAY,
  );
  assert.equal(picked.length, 1);
  assert.equal(picked[0].role, "guest");
  assert.equal(picked[0].rsvp, "pending");
});

test("pickUpcomingEvents sorts events on the same day by title", () => {
  const picked = pickUpcomingEvents(
    [event("b", "2026-12-01", { title: "Brunch" }), event("a", "2026-12-01", { title: "Afternoon tea" })],
    TODAY,
  );
  assert.deepEqual(
    picked.map((e) => e.title),
    ["Afternoon tea", "Brunch"],
  );
});

function invitation(id: string, eventDate: string | null, overrides: Partial<InvitationCandidate> = {}): InvitationCandidate {
  return {
    id,
    slug: `${id}-slug`,
    title: id,
    eventType: "birthday",
    eventDate,
    time: null,
    imageUrl: null,
    hostedBy: null,
    replyBy: null,
    guestToken: `${id}-token`,
    rsvp: "pending",
    closed: false,
    ...overrides,
  };
}

test("waitingForReply keeps unanswered invitations, soonest first and no-date ones last", () => {
  const waiting = waitingForReply(
    [
      invitation("someday", null),
      invitation("later", "2026-12-20"),
      invitation("today", "2026-11-20"),
      invitation("yesterday", "2026-11-19"),
      invitation("going", "2026-11-22", { rsvp: "yes" }),
      invitation("maybe", "2026-11-22", { rsvp: "maybe" }),
      invitation("waitlisted", "2026-11-22", { rsvp: "waitlist" }),
      invitation("closed", "2026-11-22", { closed: true }),
    ],
    TODAY,
  );
  assert.deepEqual(
    waiting.map((e) => e.id),
    ["today", "later", "someday"],
  );
  // What decided it doesn't go to the page.
  assert.equal("closed" in waiting[0], false);
});

test("waitingForReply drops a reply-by date that's past", () => {
  const [past, next] = waitingForReply(
    [invitation("a", "2026-12-01", { replyBy: "2026-11-19" }), invitation("b", "2026-12-02", { replyBy: "2026-11-20" })],
    TODAY,
  );
  assert.equal(past.replyBy, null);
  assert.equal(next.replyBy, "2026-11-20");
});

test("an event goes by whether it's over when the loader says, not by its day", () => {
  const picked = pickUpcomingEvents(
    [
      event("ended-at-lunch", TODAY, { over: true }),
      event("past-midnight", "2026-11-19", { over: false, onNow: true }),
      event("tonight", TODAY, { over: false }),
    ],
    TODAY,
  );
  assert.deepEqual(
    picked.map((e) => e.id),
    ["past-midnight", "tonight"],
  );
  assert.equal("over" in picked[0], false);

  const waiting = waitingForReply(
    [invitation("ended-at-lunch", TODAY, { over: true }), invitation("past-midnight", "2026-11-19", { over: false, onNow: true })],
    TODAY,
  );
  assert.deepEqual(
    waiting.map((e) => e.id),
    ["past-midnight"],
  );
  assert.equal("over" in waiting[0], false);
});
