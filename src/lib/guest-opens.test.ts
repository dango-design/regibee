import { test } from "node:test";
import assert from "node:assert/strict";
import { countsAsOpen, isLinkPreview, seenState } from "./guest-opens.ts";

const at = "2027-03-01T10:00:00Z";

test("a guest who hasn't replied shows whether they opened their link", () => {
  assert.equal(seenState({ rsvp_status: "pending", invited_at: at, first_opened_at: at }), "opened");
  assert.equal(seenState({ rsvp_status: "pending", invited_at: at, first_opened_at: null }), "not_opened");
  assert.equal(seenState({ rsvp_status: "pending", invited_at: at }), "not_opened");
});

test("a guest nobody sent the invitation shows nothing, unless they opened a link anyway", () => {
  assert.equal(seenState({ rsvp_status: "pending", invited_at: null, first_opened_at: null }), null);
  assert.equal(seenState({ rsvp_status: "pending", invited_at: null, first_opened_at: at }), "opened");
});

test("a guest who replied shows their answer, not whether they opened it", () => {
  for (const status of ["yes", "maybe", "no", "waitlist"]) {
    assert.equal(seenState({ rsvp_status: status, invited_at: at, first_opened_at: at }), null);
  }
});

const SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const APP_IOS = "Regibee/1 CFNetwork/1568.200.51 Darwin/24.1.0";
const APP_ANDROID = "okhttp/4.12.0";
const IMESSAGE_PREVIEW =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0";

test("people in a browser or the phone app aren't link previews", () => {
  for (const agent of [SAFARI, CHROME, APP_IOS, APP_ANDROID]) {
    assert.equal(isLinkPreview({ userAgent: agent }), false, agent);
  }
});

test("link previews, crawlers, scripts and prefetches are", () => {
  for (const agent of [
    IMESSAGE_PREVIEW,
    "WhatsApp/2.23.20.0",
    "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
    "TelegramBot (like TwitterBot)",
    "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "curl/8.4.0",
    "python-requests/2.31.0",
  ]) {
    assert.equal(isLinkPreview({ userAgent: agent }), true, agent);
  }
  assert.equal(isLinkPreview({ userAgent: null }), true);
  assert.equal(isLinkPreview({ userAgent: "  " }), true);
  assert.equal(isLinkPreview({ userAgent: SAFARI, prefetch: true }), true);
});

test("only a person on a guest's own link who isn't a host or support counts as opening it", () => {
  const person = { hasGuest: true, isHost: false, isSupport: false, userAgent: SAFARI };
  assert.equal(countsAsOpen(person), true);
  assert.equal(countsAsOpen({ ...person, hasGuest: false }), false);
  assert.equal(countsAsOpen({ ...person, isHost: true }), false);
  assert.equal(countsAsOpen({ ...person, isSupport: true }), false);
  assert.equal(countsAsOpen({ ...person, userAgent: IMESSAGE_PREVIEW }), false);
  assert.equal(countsAsOpen({ ...person, prefetch: true }), false);
});
