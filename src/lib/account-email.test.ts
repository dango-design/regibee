// Run with: node --test src/lib/account-email.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { accountEmail, emailChangeError, newEmailProblem, pendingEmailText } from "./account-email.ts";

const now = Date.parse("2026-12-06T12:00:00Z");

test("an account with no change waiting", () => {
  assert.deepEqual(accountEmail({ email: "a@example.com" }, now), { address: "a@example.com", pending: null, ended: false });
  // Supabase sends "" once a change is done or cancelled.
  assert.equal(accountEmail({ email: "a@example.com", new_email: "", email_change_sent_at: "2026-12-06T11:59:00Z" }, now).pending, null);
});

test("a change waits until its link runs out", () => {
  const fresh = accountEmail({ email: "a@example.com", new_email: "b@example.com", email_change_sent_at: "2026-12-06T11:30:00Z" }, now);
  assert.deepEqual(fresh, { address: "a@example.com", pending: "b@example.com", ended: false });
  const old = accountEmail({ email: "a@example.com", new_email: "b@example.com", email_change_sent_at: "2026-12-06T10:59:00Z" }, now);
  assert.equal(old.ended, true);
  // With no time, the link can't be trusted to work.
  assert.equal(accountEmail({ email: "a@example.com", new_email: "b@example.com" }, now).ended, true);
  assert.match(pendingEmailText(fresh), /We sent a link to b@example\.com/);
  assert.match(pendingEmailText(old), /has ended/);
});

test("a typed address is checked before it's sent", () => {
  assert.equal(newEmailProblem("a@example.com", " "), "Enter your new email address.");
  assert.equal(newEmailProblem("a@example.com", "nope"), "That doesn't look like an email address.");
  assert.equal(newEmailProblem("a@example.com", " A@Example.com "), "That's already your email address.");
  assert.equal(newEmailProblem("a@example.com", "b@example.com"), null);
});

test("Supabase's refusals get Regibee's words", () => {
  const taken = emailChangeError({ code: "email_exists", status: 422, message: "A user with this email address has already been registered" });
  assert.match(taken, /can't be used for this account/);
  assert.doesNotMatch(taken, /registered|exists/);
  assert.match(emailChangeError({ code: "over_email_send_rate_limit", status: 429 }), /another link yet/);
  assert.match(emailChangeError({ code: "email_address_invalid" }), /doesn't look like/);
  assert.equal(emailChangeError({ message: "boom" }), "That didn't work. Try again.");
});
