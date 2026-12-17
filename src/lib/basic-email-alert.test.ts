// Run with: node --test src/lib/basic-email-alert.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { BASIC_SITE_DAILY_EMAILS } from "./account-levels.ts";
import {
  BASIC_EMAIL_ALERTS,
  basicEmailAlert,
  basicEmailAlertAt,
  basicEmailAlertKindsFrom,
} from "./basic-email-alert.ts";
import { alertRecipients } from "./site-alerts.ts";

test("alerts come at 1, 10, 100 and 200 emails", () => {
  const at = (emails: number) => basicEmailAlertAt(emails);
  assert.equal(at(0), null);
  assert.deepEqual([1, 9].map(at), [1, 1]);
  assert.deepEqual([10, 99].map(at), [10, 10]);
  assert.deepEqual([100, 199].map(at), [100, 100]);
  assert.deepEqual([200, 500].map(at), [200, 200]);
});

test("every alert comes before basic accounts reach their shared limit", () => {
  assert.ok(Math.max(...BASIC_EMAIL_ALERTS) < BASIC_SITE_DAILY_EMAILS);
});

test("a higher alert today makes a lower one unnecessary", () => {
  assert.deepEqual(basicEmailAlertKindsFrom(10), ["basic-emails-10", "basic-emails-100", "basic-emails-200"]);
  assert.deepEqual(basicEmailAlertKindsFrom(200), ["basic-emails-200"]);
});

test("the email says how many went out, the limit, and when the next alert comes", () => {
  const { subject, html } = basicEmailAlert({ emails: 12, accounts: 3, limit: 500 });
  assert.equal(subject, "Regibee's basic accounts sent 12 emails today");
  assert.match(html, /from 3 accounts/);
  assert.match(html, /can send 500 in 24 hours/);
  assert.match(html, /if they reach 100 today/);
});

test("one email and the last alert read right", () => {
  assert.equal(
    basicEmailAlert({ emails: 1, accounts: 1, limit: 500 }).subject,
    "Regibee's basic accounts sent 1 email today",
  );
  assert.match(basicEmailAlert({ emails: 1, accounts: 1, limit: 500 }).html, /from 1 account\./);
  assert.match(basicEmailAlert({ emails: 230, accounts: 4, limit: 500 }).html, /the last of these today/);
});

test("ALERT_EMAIL holds one address, several with commas, or none", () => {
  assert.deepEqual(alertRecipients("a@example.com"), ["a@example.com"]);
  assert.deepEqual(alertRecipients(" a@example.com, b@example.com ,"), ["a@example.com", "b@example.com"]);
  assert.deepEqual(alertRecipients(""), []);
  assert.deepEqual(alertRecipients(undefined), []);
});
