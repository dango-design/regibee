import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canAskForEmailChange,
  emailChangeProblem,
  emailChangeRequests,
  emailChangeTodo,
  readRequestedEmail,
} from "./guest-email-change.ts";

test("readRequestedEmail trims and lowercases", () => {
  assert.equal(readRequestedEmail("  Maria@Example.COM "), "maria@example.com");
  assert.equal(readRequestedEmail(null), "");
  assert.equal(readRequestedEmail(42), "");
});

test("emailChangeProblem refuses empty, invalid and unchanged addresses", () => {
  assert.equal(emailChangeProblem("old@example.com", " "), "Add your new email.");
  assert.equal(emailChangeProblem("old@example.com", "not an email"), "That doesn't look like an email address.");
  assert.equal(emailChangeProblem("old@example.com", "OLD@example.com"), "That's already your email.");
  assert.equal(emailChangeProblem("old@example.com", "new@example.com"), null);
  // A guest with no email can add one.
  assert.equal(emailChangeProblem(null, "new@example.com"), null);
});

test("emailChangeRequests lists guests waiting, oldest first, and skips join requests", () => {
  const guests = [
    { name: "Leo", rsvp_status: "yes", requested_email: "leo@example.com", email_requested_at: "2026-03-02T00:00:00Z" },
    { name: "Maya", rsvp_status: "pending", requested_email: null, email_requested_at: null },
    { name: "Ana", rsvp_status: "pending", requested_email: "ana@example.com", email_requested_at: "2026-03-01T00:00:00Z" },
    { name: "Sam", rsvp_status: "requested", requested_email: "sam@example.com", email_requested_at: "2026-02-01T00:00:00Z" },
  ];
  assert.deepEqual(
    emailChangeRequests(guests).map((g) => g.name),
    ["Ana", "Leo"],
  );
});

test("emailChangeTodo names one guest or counts several", () => {
  assert.equal(emailChangeTodo([]), null);
  assert.equal(emailChangeTodo([{ name: "Ana" }]), "Ana asked to change their email");
  assert.equal(emailChangeTodo([{ name: "Ana" }, { name: "Leo" }]), "2 guests asked to change their email");
});

test("canAskForEmailChange leaves out account emails and join requests", () => {
  assert.equal(canAskForEmailChange({ status: "pending" }), true);
  assert.equal(canAskForEmailChange({ status: "yes", emailFromAccount: true }), false);
  assert.equal(canAskForEmailChange({ status: "requested" }), false);
  assert.equal(canAskForEmailChange({ status: "declined" }), false);
});
