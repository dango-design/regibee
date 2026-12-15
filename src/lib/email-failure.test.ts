// Run with: node --test src/lib/email-failure.test.ts
// Node runs TypeScript directly since version 23.6.

import { test } from "node:test";
import assert from "node:assert/strict";
import { dailyLimitResetsAt, refusedForLimit, sendFailedMessage } from "./email-failure.ts";

const daily = { name: "daily_quota_exceeded", message: "You have exceeded your daily email sending quota." };
// Node puts a narrow no-break space before AM and PM.
const plain = (text: string) => text.replace(/ /g, " ");

test("the daily limit resets at the next midnight UTC", () => {
  assert.equal(dailyLimitResetsAt(new Date("2026-12-14T00:00:00Z")).toISOString(), "2026-12-15T00:00:00.000Z");
  assert.equal(dailyLimitResetsAt(new Date("2026-12-31T23:59:59Z")).toISOString(), "2027-01-01T00:00:00.000Z");
});

test("the daily limit says when to try again, in the event's time zone", () => {
  const now = new Date("2026-12-14T20:00:00Z");
  assert.equal(
    plain(sendFailedMessage(daily, "America/Los_Angeles", { now })),
    "Some emails didn't send. Regibee reached its email limit for the day. Try again after Dec 14, 4:00 PM PST.",
  );
  const summer = new Date("2026-07-14T20:00:00Z");
  assert.match(plain(sendFailedMessage(daily, "America/Los_Angeles", { now: summer })), /after Jul 14, 5:00 PM PDT\.$/);
});

test("without a time zone it can use, the time is in UTC", () => {
  const now = new Date("2026-12-14T20:00:00Z");
  for (const zone of [null, "", "Not/AZone"]) {
    assert.match(plain(sendFailedMessage(daily, zone, { now })), /after Dec 15, 12:00 AM UTC\.$/);
  }
});

test("the monthly limit doesn't tell the host to try again in a few minutes", () => {
  assert.equal(
    sendFailedMessage({ name: "monthly_quota_exceeded" }, null),
    "Some emails didn't send. Regibee reached its email limit for the month.",
  );
});

test("any other failure is worth another try soon", () => {
  for (const error of [{ name: "rate_limit_exceeded" }, new Error("fetch failed"), null, undefined, "no"]) {
    assert.equal(sendFailedMessage(error, null), "Some emails didn't send. Try again in a few minutes.");
  }
});

test("a test email names itself", () => {
  assert.equal(
    sendFailedMessage(null, null, { what: "The test didn't send." }),
    "The test didn't send. Try again in a few minutes.",
  );
});

test("only a limit means the emails certainly didn't go", () => {
  for (const name of ["daily_quota_exceeded", "monthly_quota_exceeded", "rate_limit_exceeded"]) {
    assert.equal(refusedForLimit({ name }), true, name);
  }
  // A lost connection or a server error can come after Resend took them.
  for (const error of [{ name: "application_error" }, { name: "internal_server_error" }, new Error("fetch failed"), null]) {
    assert.equal(refusedForLimit(error), false);
  }
});
