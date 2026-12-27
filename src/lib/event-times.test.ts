import { test } from "node:test";
import assert from "node:assert/strict";
import { eventProgress } from "./event-times.ts";

const LA = "America/Los_Angeles";

/** An event in California, and what it is at each time there. All in winter, when it's UTC-8. */
function at(event: { start?: string; end?: string; zone?: string | null; date?: string | null }, viewerZone: string | null = LA) {
  const row = {
    event_date: event.date === undefined ? "2026-12-12" : event.date,
    start_time: event.start ?? null,
    end_time: event.end ?? null,
    time_zone: event.zone === undefined ? LA : event.zone,
  };
  return (local: string) => eventProgress(row, new Date(`${local}:00-08:00`), viewerZone);
}

test("an event is on from its start to its end", () => {
  const is = at({ start: "15:00:00", end: "21:00:00" });
  assert.equal(is("2026-12-12T09:00"), "coming");
  assert.equal(is("2026-12-12T15:00"), "on");
  // Already the 13th in UTC.
  assert.equal(is("2026-12-12T17:47"), "on");
  assert.equal(is("2026-12-12T20:59"), "on");
  assert.equal(is("2026-12-12T21:00"), "over");
});

test("with no end time, it's over two hours after it starts", () => {
  const is = at({ start: "16:30" });
  assert.equal(is("2026-12-12T18:29"), "on");
  assert.equal(is("2026-12-12T18:30"), "over");
});

test("it can run past midnight", () => {
  const party = at({ start: "20:00", end: "01:00" });
  assert.equal(party("2026-12-12T23:59"), "on");
  assert.equal(party("2026-12-13T00:30"), "on");
  assert.equal(party("2026-12-13T01:00"), "over");
  const noEnd = at({ start: "23:00" });
  assert.equal(noEnd("2026-12-13T00:59"), "on");
  assert.equal(noEnd("2026-12-13T01:00"), "over");
});

test("with no start time, it lasts its whole day", () => {
  const is = at({});
  assert.equal(is("2026-12-12T23:59"), "coming");
  assert.equal(is("2026-12-13T00:00"), "over");
});

test("with no date, it's always to come", () => {
  assert.equal(at({ date: null, start: "15:00" })("2026-12-12T15:30"), "coming");
});

test("an event goes by its own time zone, or the viewer's when it has none", () => {
  const event = { start: "18:00", end: "20:00" };
  assert.equal(at(event, "America/New_York")("2026-12-12T19:00"), "on");
  assert.equal(at({ ...event, zone: null }, LA)("2026-12-12T19:00"), "on");
  assert.equal(at({ ...event, zone: null }, "America/New_York")("2026-12-12T19:00"), "over");
  assert.equal(at({ zone: null }, LA)("2026-12-12T23:00"), "coming");
});
