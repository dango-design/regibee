// Run with: node --test src/lib/account-prompt.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  accountLoginHref,
  accountPromptBenefits,
  accountPromptEmailHint,
  accountSignupHref,
} from "./account-prompt.ts";

test("an RSVP's card leads with the Events tab", () => {
  assert.equal(accountPromptBenefits("rsvp")[0], "Find this event on your Events tab");
});

test("a gift's card leads with the gifts given", () => {
  assert.equal(accountPromptBenefits("gift")[0], "See every gift you've given in one place");
  assert.ok(!accountPromptBenefits("gift").some((line) => line.includes("Events tab")));
});

test("the hint names the guest's email, and is left out without one", () => {
  assert.equal(accountPromptEmailHint(" sam@example.com "), "Sign up or log in with sam@example.com to see it there.");
  assert.equal(accountPromptEmailHint(""), null);
  assert.equal(accountPromptEmailHint(null), null);
});

test("sign-up comes back to the page and fills in the email", () => {
  const href = accountSignupHref("/e/party-abc?g=tok_1", "sam+gifts@example.com");
  const url = new URL(href, "https://example.com");
  assert.equal(url.pathname, "/signup");
  assert.equal(url.searchParams.get("redirect"), "/e/party-abc?g=tok_1");
  assert.equal(url.searchParams.get("email"), "sam+gifts@example.com");
});

test("sign-up fills in the guest's name too", () => {
  const url = new URL(accountSignupHref("/r/list-abc", "sam@example.com", " Sam & Jo Lee "), "https://example.com");
  assert.equal(url.searchParams.get("email"), "sam@example.com");
  assert.equal(url.searchParams.get("name"), "Sam & Jo Lee");
});

test("sign-up without an email or name has neither param", () => {
  const url = new URL(accountSignupHref("/r/list-abc", null, "  "), "https://example.com");
  assert.equal(url.searchParams.has("email"), false);
  assert.equal(url.searchParams.has("name"), false);
});

test("log-in comes back to the page", () => {
  const url = new URL(accountLoginHref("/r/list-abc?item=1"), "https://example.com");
  assert.equal(url.pathname, "/login");
  assert.equal(url.searchParams.get("redirect"), "/r/list-abc?item=1");
});
