// Run with: node --test src/lib/signup-source.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { accountPageHref, readSignupSource, signupSource } from "./signup-source.ts";

test("a link's own source wins over the page it comes back to", () => {
  assert.equal(signupSource("offer_rsvp", "/dashboard/new?first=events"), "offer_rsvp");
  assert.equal(signupSource("email_gift", "/r/list-abc"), "email_gift");
});

test("without one, the kind of page is the source, and never its slug or token", () => {
  assert.equal(signupSource(null, "/e/party-abc?g=tok_1"), "invitation");
  assert.equal(signupSource(null, "/r/list-abc?item=1"), "list");
  assert.equal(signupSource(null, "/u/glinda-abc"), "profile");
  assert.equal(signupSource(null, "/host-invite/tok_1"), "host_invite");
  assert.equal(signupSource(null, "/invite/tok_1"), "manager_invite");
  assert.equal(signupSource(null, "/address-request/1"), "address_request");
});

test("Regibee's own pages, and anything unknown, are direct", () => {
  for (const redirect of [null, undefined, "", "/", "/dashboard", "/dashboard/saved", "/constructor", "https://other.site/e/x"]) {
    assert.equal(signupSource(null, redirect), "direct");
  }
});

test("a made-up source is dropped, so nothing else can reach PostHog", () => {
  for (const value of ["glinda@example.com", "", null, undefined, 3, {}, "OFFER_RSVP", "toString"]) {
    assert.equal(readSignupSource(value), null);
  }
  assert.equal(signupSource("glinda@example.com", "/e/party-abc"), "invitation");
});

test("moving between sign-up and log-in keeps the source", () => {
  const href = new URL(accountPageHref("/signup", "/e/party-abc?g=tok_1", "offer_rsvp"), "https://example.com");
  assert.equal(href.pathname, "/signup");
  assert.equal(href.searchParams.get("redirect"), "/e/party-abc?g=tok_1");
  assert.equal(signupSource(href.searchParams.get("from"), href.searchParams.get("redirect")), "offer_rsvp");
  // The page says it already, so the link stays short.
  assert.equal(accountPageHref("/login", "/e/party-abc", "invitation"), "/login?redirect=%2Fe%2Fparty-abc");
  assert.equal(accountPageHref("/signup", null, "direct"), "/signup");
});
