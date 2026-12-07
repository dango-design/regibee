import { test } from "node:test";
import assert from "node:assert/strict";
import { COMMON_TIME_ZONES, timeZoneLabel, timeZoneOptions } from "./time-zones.ts";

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
