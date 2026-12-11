// Run with: node --test src/lib/gift-checkin.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { addMonths, checkInDue, isOpenToTidy, nearBirthday, tidyUpRevealedText, type CheckInState } from "./gift-checkin.ts";

const base: CheckInState = {
  hides: true,
  hiddenSince: "2026-01-10T00:00:00Z",
  lastRevealAt: null,
  answeredAt: null,
  revealComing: false,
  birthday: null,
};

test("months are added in UTC and kept to the month's last day", () => {
  assert.equal(addMonths(new Date("2026-08-31T10:00:00Z"), 6).toISOString(), "2027-02-28T10:00:00.000Z");
  assert.equal(addMonths(new Date("2026-03-31T00:00:00Z"), -1).toISOString(), "2026-02-28T00:00:00.000Z");
});

test("the check-in comes 6 months after hiding started", () => {
  assert.equal(checkInDue(base, new Date("2026-07-09T23:00:00Z")), false);
  assert.equal(checkInDue(base, new Date("2026-07-10T00:00:00Z")), true);
});

test("a reveal or an answer starts the 6 months again", () => {
  assert.equal(checkInDue({ ...base, lastRevealAt: "2026-05-01T12:00:00Z" }, new Date("2026-08-01T00:00:00Z")), false);
  assert.equal(checkInDue({ ...base, answeredAt: "2026-07-15T00:00:00Z" }, new Date("2026-12-01T00:00:00Z")), false);
  assert.equal(checkInDue({ ...base, answeredAt: "2026-07-15T00:00:00Z" }, new Date("2027-01-15T00:00:00Z")), true);
});

test("no check-in while a list doesn't hide or an event is coming", () => {
  const now = new Date("2026-09-01T00:00:00Z");
  assert.equal(checkInDue({ ...base, hides: false }, now), false);
  assert.equal(checkInDue({ ...base, revealComing: true }, now), false);
  assert.equal(checkInDue(base, now), true);
});

test("no check-in from a month before the birthday to a month after it", () => {
  const birthday = { month: 9, day: 15 };
  assert.equal(nearBirthday(birthday, new Date("2026-08-14T23:00:00Z")), false);
  assert.equal(nearBirthday(birthday, new Date("2026-08-15T00:00:00Z")), true);
  assert.equal(nearBirthday(birthday, new Date("2026-10-15T23:00:00Z")), true);
  assert.equal(nearBirthday(birthday, new Date("2026-10-16T00:00:00Z")), false);
  assert.equal(checkInDue({ ...base, birthday }, new Date("2026-09-30T00:00:00Z")), false);
  assert.equal(checkInDue({ ...base, birthday }, new Date("2026-10-16T00:00:00Z")), true);
});

test("a birthday near the new year counts across it", () => {
  const birthday = { month: 1, day: 5 };
  assert.equal(nearBirthday(birthday, new Date("2026-12-20T00:00:00Z")), true);
  assert.equal(nearBirthday({ month: 12, day: 28 }, new Date("2027-01-20T00:00:00Z")), true);
});

test("a February 29 birthday is February 28 in other years", () => {
  assert.equal(nearBirthday({ month: 2, day: 29 }, new Date("2027-03-28T12:00:00Z")), true);
  assert.equal(nearBirthday({ month: 2, day: 29 }, new Date("2027-03-29T00:00:00Z")), false);
});

test("tidying up lists items still open to give", () => {
  assert.equal(isOpenToTidy({ quantity_needed: 2, quantity_fulfilled: 1 }), true);
  assert.equal(isOpenToTidy({ quantity_needed: 1, quantity_fulfilled: 1 }), false);
  assert.equal(isOpenToTidy({ quantity_needed: 1, quantity_fulfilled: 0, is_parent_purchased: true }), false);
});

test("the tidy-up says nothing when no gift was reserved", () => {
  assert.equal(tidyUpRevealedText(0), null);
  assert.equal(tidyUpRevealedText(1), "1 gift was reserved.");
  assert.equal(tidyUpRevealedText(3), "3 gifts were reserved.");
});
