import { test } from "node:test";
import assert from "node:assert/strict";
import { FROM, fromHost, hostReplyTo } from "./email-senders.ts";

test("an email in a host's name comes from the invites subdomain", () => {
  assert.equal(fromHost("Aunt Linda"), '"Aunt Linda via Regibee" <notifications@invites.regibee.com>');
});

test("marks that would break the From line are taken out of the host's name", () => {
  assert.equal(fromHost('Linda "Lin" <x@example.com>').split("<").length, 2);
  assert.equal(fromHost('Linda "Lin"').split('"').length, 3);
});

test("a host with no name still sends from the invites subdomain", () => {
  assert.equal(fromHost("  "), "Regibee <notifications@invites.regibee.com>");
});

test("Regibee's own emails stay on regibee.com", () => {
  assert.equal(FROM, "Regibee <notifications@regibee.com>");
});

test("replies go to the hosts who get them, and to regibee.com when none do", () => {
  assert.deepEqual(hostReplyTo(["linda@example.com"]), ["linda@example.com"]);
  assert.equal(hostReplyTo("linda@example.com"), "linda@example.com");
  for (const none of [null, "", []]) assert.equal(hostReplyTo(none), "notifications@regibee.com");
});
