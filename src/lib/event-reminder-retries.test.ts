// Run with: node --test src/lib/event-reminder-retries.test.ts
// Node runs TypeScript directly since version 23.6.

import { test } from "node:test";
import assert from "node:assert/strict";
import { daysUntil, retryStillUseful } from "./event-reminder-retries.ts";

const event = {
  event_date: "2026-12-20",
  rsvp_by: "2026-12-17",
  time_zone: "America/Los_Angeles",
  cancelled_at: null,
  remind_day_before: true,
  auto_rsvp_reminder: true,
};

test("days are counted in the event's time zone", () => {
  // 00:05 UTC on the 20th is still the 19th in Los Angeles.
  const now = new Date("2026-12-20T00:05:00Z");
  assert.equal(daysUntil("2026-12-20", "America/Los_Angeles", now), 1);
  assert.equal(daysUntil("2026-12-20", null, now), 0);
  assert.equal(daysUntil("2026-12-18", null, now), -2);
});

test("a day-before reminder can go after Resend's reset while the event is still tomorrow", () => {
  assert.equal(retryStillUseful("day_before", "2026-12-20", event, new Date("2026-12-20T00:05:00Z")), true);
  // Midnight in Los Angeles is 08:00 UTC.
  assert.equal(retryStillUseful("day_before", "2026-12-20", event, new Date("2026-12-20T08:05:00Z")), false);
  // In Berlin it's already the day of the event.
  const berlin = { ...event, time_zone: "Europe/Berlin" };
  assert.equal(retryStillUseful("day_before", "2026-12-20", berlin, new Date("2026-12-20T00:05:00Z")), false);
});

test("one the host moved earlier can only go that day too", () => {
  const early = { ...event, day_before_days: 3 };
  assert.equal(retryStillUseful("day_before", "2026-12-20", early, new Date("2026-12-17T20:00:00Z")), true);
  assert.equal(retryStillUseful("day_before", "2026-12-20", early, new Date("2026-12-18T20:00:00Z")), false);
});

test("an RSVP reminder can go late, until the day before the reply-by date", () => {
  assert.equal(retryStillUseful("rsvp", "2026-12-17", event, new Date("2026-12-15T20:00:00Z")), true);
  assert.equal(retryStillUseful("rsvp", "2026-12-17", event, new Date("2026-12-16T20:00:00Z")), true);
  assert.equal(retryStillUseful("rsvp", "2026-12-17", event, new Date("2026-12-17T20:00:00Z")), false);
});

test("a Secret Santa reminder can go late, until the day before the event", () => {
  assert.equal(retryStillUseful("exchange", "2026-12-20", event, new Date("2026-12-18T20:00:00Z")), true);
  assert.equal(retryStillUseful("exchange", "2026-12-20", event, new Date("2026-12-20T20:00:00Z")), false);
});

test("nothing goes for a date that moved, a cancelled event or a reminder turned off", () => {
  const now = new Date("2026-12-16T20:00:00Z");
  assert.equal(retryStillUseful("rsvp", "2026-12-17", { ...event, rsvp_by: "2026-12-18" }, now), false);
  assert.equal(retryStillUseful("rsvp", "2026-12-17", { ...event, rsvp_by: null }, now), false);
  assert.equal(retryStillUseful("exchange", "2026-12-20", { ...event, event_date: "2026-12-27" }, now), false);
  assert.equal(retryStillUseful("exchange", "2026-12-20", { ...event, cancelled_at: now.toISOString() }, now), false);
  assert.equal(retryStillUseful("rsvp", "2026-12-17", { ...event, auto_rsvp_reminder: false }, now), false);
  const dayBefore = new Date("2026-12-19T20:00:00Z");
  assert.equal(retryStillUseful("day_before", "2026-12-20", event, dayBefore), true);
  assert.equal(retryStillUseful("day_before", "2026-12-20", { ...event, remind_day_before: false }, dayBefore), false);
});
