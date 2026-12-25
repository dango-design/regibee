import { test } from "node:test";
import assert from "node:assert/strict";
import { dateIn } from "./event-updates.ts";
import { COMMON_TIME_ZONES, TIME_ZONE_HEADER, timeZoneLabel, timeZoneOptions, visitorTimeZone } from "./time-zones.ts";

test("a common time zone has its own name", () => {
  assert.equal(timeZoneLabel("America/Los_Angeles"), "Pacific Time");
});

test("any other time zone is named by its city", () => {
  assert.equal(timeZoneLabel("Europe/London"), "London");
  assert.equal(timeZoneLabel("America/Argentina/Buenos_Aires"), "Buenos Aires");
});

test("the event's own time zone comes first when it isn't a common one", () => {
  assert.deepEqual(timeZoneOptions("America/Chicago"), COMMON_TIME_ZONES);
  assert.deepEqual(timeZoneOptions(""), COMMON_TIME_ZONES);
  assert.deepEqual(timeZoneOptions("Europe/London")[0], { value: "Europe/London", label: "London" });
  assert.equal(timeZoneOptions("Europe/London").length, COMMON_TIME_ZONES.length + 1);
});

test("a visitor's time zone is their phone's, or else the one Vercel works out", () => {
  const vercel = { "x-vercel-ip-timezone": "America/Chicago" };
  assert.equal(visitorTimeZone(new Headers(vercel)), "America/Chicago");
  assert.equal(visitorTimeZone(new Headers({ ...vercel, [TIME_ZONE_HEADER]: "America/Los_Angeles" })), "America/Los_Angeles");
  // A phone that doesn't say, or says something that isn't a time zone.
  assert.equal(visitorTimeZone(new Headers({ ...vercel, [TIME_ZONE_HEADER]: "" })), "America/Chicago");
  assert.equal(visitorTimeZone(new Headers({ ...vercel, [TIME_ZONE_HEADER]: "Mars/Base" })), "America/Chicago");
  assert.equal(visitorTimeZone(new Headers()), null);
});

test("an evening party is still today where the visitor is, though it's tomorrow in UTC", () => {
  const duringTheParty = new Date("2026-11-21T01:47:00Z");
  const zone = visitorTimeZone(new Headers({ "x-vercel-ip-timezone": "America/Los_Angeles" }));
  assert.equal(dateIn(zone, duringTheParty), "2026-11-20");
  assert.equal(dateIn(null, duringTheParty), "2026-11-21");
});
