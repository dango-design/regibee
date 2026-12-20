// Run with: node --test src/lib/account-prompt.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  accountLoginHref,
  accountOffer,
  accountPromptEmailHint,
  accountSignupHref,
  rsvpPromptContext,
} from "./account-prompt.ts";

test("an RSVP's offer leads to the guest's own invitation, and still names the Events tab", () => {
  const offer = accountOffer("rsvp");
  assert.equal(offer.title, "Planning something too?");
  assert.equal(offer.startAt, "/dashboard/new?first=events");
  assert.ok(offer.benefits.includes("Find this event on your Events tab"));
});

test("a gift's offer starts from the gift, leads to the guest's own wishlist, and never names the Events tab", () => {
  const offer = accountOffer("gift");
  assert.equal(offer.title, "Keep track of this gift and start your own wishlist");
  assert.equal(offer.startAt, "/dashboard/new");
  assert.ok(offer.benefits.includes("See your reservations, gifts and thank-yous in one place"));
  assert.ok(!offer.benefits.some((line) => line.includes("Events tab")));
});

test("the gift offer's title says these gifts for more than one, and an RSVP's never changes", () => {
  assert.equal(accountOffer("gift", 1).title, "Keep track of this gift and start your own wishlist");
  assert.equal(accountOffer("gift", 2).title, "Keep track of these gifts and start your own wishlist");
  assert.equal(accountOffer("rsvp", 2).title, "Planning something too?");
});

test("a meal train, an event with no occasion and an unknown one aren't asked about planning something", () => {
  for (const type of ["meal_train", "other", null, undefined]) assert.equal(rsvpPromptContext(type), "quiet");
  for (const type of ["baby_shower", "potluck", "gathering"]) assert.equal(rsvpPromptContext(type), "rsvp");
  assert.equal(accountOffer("quiet").title, "Keep track of this with a free account");
  // No line in the email, and signing up comes back to the invitation.
  assert.equal(accountOffer("quiet").emailLine, null);
  assert.equal(accountOffer("quiet").startAt, null);
});

test("the hint names the guest's email, and is left out without one", () => {
  assert.equal(accountPromptEmailHint("rsvp", " sam@example.com "), "Sign up or log in with sam@example.com to find this event there.");
  assert.equal(accountPromptEmailHint("gift", "sam@example.com"), "Sign up or log in with sam@example.com to find your gifts there.");
  assert.equal(accountPromptEmailHint("rsvp", ""), null);
  assert.equal(accountPromptEmailHint("rsvp", null), null);
});

test("sign-up goes on to the page it was given and fills in the email", () => {
  const href = accountSignupHref("/e/party-abc?g=tok_1", "offer_rsvp", "sam+gifts@example.com");
  const url = new URL(href, "https://example.com");
  assert.equal(url.pathname, "/signup");
  assert.equal(url.searchParams.get("redirect"), "/e/party-abc?g=tok_1");
  assert.equal(url.searchParams.get("from"), "offer_rsvp");
  assert.equal(url.searchParams.get("email"), "sam+gifts@example.com");
});

test("sign-up fills in the guest's name too", () => {
  const url = new URL(accountSignupHref("/r/list-abc", "offer_gift", "sam@example.com", " Sam & Jo Lee "), "https://example.com");
  assert.equal(url.searchParams.get("email"), "sam@example.com");
  assert.equal(url.searchParams.get("name"), "Sam & Jo Lee");
});

test("sign-up without an email or name has neither param", () => {
  const url = new URL(accountSignupHref("/r/list-abc", "offer_gift", null, "  "), "https://example.com");
  assert.equal(url.searchParams.has("email"), false);
  assert.equal(url.searchParams.has("name"), false);
});

test("log-in comes back to the page", () => {
  const url = new URL(accountLoginHref("/r/list-abc?item=1", "offer_gift"), "https://example.com");
  assert.equal(url.pathname, "/login");
  assert.equal(url.searchParams.get("redirect"), "/r/list-abc?item=1");
});
