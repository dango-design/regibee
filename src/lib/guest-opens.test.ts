import { test } from "node:test";
import assert from "node:assert/strict";
import { countsAsOpen, guestTimeline, isLinkPreview, seenCounts, seenState } from "./guest-opens.ts";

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

test("a guest who hasn't replied shows how far the email got", () => {
  const sent = { rsvp_status: "pending", invited_at: at, first_opened_at: null };
  assert.equal(seenState({ ...sent, email_delivered_at: at }), "delivered");
  assert.equal(seenState({ ...sent, email_delivered_at: at, email_opened_at: at }), "email_opened");
  assert.equal(seenState({ ...sent, email_bounced_at: at }), "bounced");
});

test("viewing the invitation beats what the email says, and a bounce beats an open", () => {
  const sent = { rsvp_status: "pending", invited_at: at };
  assert.equal(seenState({ ...sent, email_bounced_at: at, first_opened_at: at }), "opened");
  assert.equal(seenState({ ...sent, email_opened_at: at, first_opened_at: at }), "opened");
  assert.equal(seenState({ ...sent, email_opened_at: at, email_bounced_at: at }), "bounced");
});

test("a guest nobody sent the invitation shows nothing, whatever the email columns say", () => {
  assert.equal(seenState({ rsvp_status: "pending", invited_at: null, email_delivered_at: at }), null);
});

test("seenCounts counts each guest who hasn't replied once", () => {
  const counts = seenCounts([
    { rsvp_status: "pending", invited_at: at, first_opened_at: at },
    { rsvp_status: "pending", invited_at: at, email_opened_at: at },
    { rsvp_status: "pending", invited_at: at, email_bounced_at: at },
    { rsvp_status: "pending", invited_at: at },
    { rsvp_status: "yes", invited_at: at, first_opened_at: at },
  ]);
  assert.deepEqual(counts, { opened: 1, email_opened: 1, delivered: 0, not_opened: 1, bounced: 1 });
});

test("guestTimeline lists every step with its time, oldest first", () => {
  const steps = guestTimeline({
    rsvp_status: "yes",
    invited_at: "2027-03-01T10:00:00Z",
    email_delivered_at: "2027-03-01T10:01:00Z",
    email_opened_at: "2027-03-02T08:00:00Z",
    first_opened_at: "2027-03-02T08:05:00Z",
    responded_at: "2027-03-02T08:10:00Z",
    reminded_at: null,
  });
  assert.deepEqual(
    steps.map((s) => s.label),
    ["Invited", "Delivered", "May have opened email", "Viewed invite", "Replied"],
  );
});

test("guestTimeline starts with a save the date, and marks the reply and a bounce", () => {
  const steps = guestTimeline({
    rsvp_status: "no",
    save_the_date_at: "2027-02-01T10:00:00Z",
    invited_at: "2027-03-01T10:00:00Z",
    email_bounced_at: "2027-03-01T10:01:00Z",
    responded_at: "2027-03-03T10:00:00Z",
  });
  assert.deepEqual(
    steps.map((s) => [s.label, s.kind ?? null]),
    [["Save the date", null], ["Invited", null], ["Email bounced", "bounce"], ["Replied", "reply"]],
  );
});

test("guestTimeline says how many times in a row the email bounced", () => {
  const label = (bounces: number | null) =>
    guestTimeline({ rsvp_status: "pending", invited_at: null, email_bounced_at: at, email_bounces: bounces })[0].label;
  assert.equal(label(null), "Email bounced");
  assert.equal(label(1), "Email bounced");
  assert.equal(label(2), "Email bounced twice");
  assert.equal(label(4), "Email bounced 4 times");
});

test("guestTimeline leaves out the reply while a guest hasn't replied, and says how a guest from the event link came", () => {
  assert.deepEqual(
    guestTimeline({ rsvp_status: "pending", invited_at: at, responded_at: at }).map((s) => s.label),
    ["Invited"],
  );
  assert.deepEqual(
    guestTimeline({ rsvp_status: "yes", invited_at: null, added_by_guest: true, responded_at: at }).map((s) => s.label),
    ["RSVPed from the event link"],
  );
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
