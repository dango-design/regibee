// Run with: node --test src/lib/push.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  commentPush,
  dayBeforePush,
  eventCancelledPush,
  eventChangePush,
  eventSendPush,
  exchangeDrawPush,
  exchangeReminderPush,
  exchangeWishlistPush,
  EXPO_PUSH_BATCH,
  expoMessages,
  guestMessagePush,
  isExpoPushToken,
  ownInvitationPath,
  pushPath,
  pushRef,
  rsvpPushBody,
  signupRemovedPush,
  unregisteredTokens,
} from "./push.ts";

const token = (n: number) => `ExponentPushToken[token-${n}]`;

test("isExpoPushToken takes Expo's two token formats and nothing else", () => {
  assert.equal(isExpoPushToken("ExponentPushToken[abc123]"), true);
  assert.equal(isExpoPushToken("ExpoPushToken[abc123]"), true);
  assert.equal(isExpoPushToken("ExponentPushToken[]"), false);
  assert.equal(isExpoPushToken("abc123"), false);
  assert.equal(isExpoPushToken(`ExponentPushToken[${"a".repeat(300)}]`), false);
});

test("expoMessages sends one message per token, once each, in batches of 100", () => {
  const tokens = [...Array.from({ length: 150 }, (_, i) => token(i)), token(0), "not a token"];
  const batches = expoMessages(tokens, { title: "Glinda is going to Shower", path: "/events/e1" });
  assert.equal(batches.length, 2);
  assert.equal(batches[0].length, EXPO_PUSH_BATCH);
  assert.equal(batches[1].length, 50);
  assert.deepEqual(batches[0][0], {
    to: token(0),
    title: "Glinda is going to Shower",
    data: { path: "/events/e1" },
    sound: "default",
    channelId: "default",
  });
});

test("expoMessages shortens long text and leaves out an empty body", () => {
  const [[message]] = expoMessages([token(1)], { title: `A ${"very ".repeat(60)}long title`, body: "  ", path: "/registry/r1" });
  assert.equal(message.title.length, 120);
  assert.ok(message.title.endsWith("…"));
  assert.equal("body" in message, false);
});

test("expoMessages sends nothing without a token", () => {
  assert.deepEqual(expoMessages([], { title: "Hi", path: "/" }), []);
});

test("unregisteredTokens finds the tokens Expo says no longer reach a phone", () => {
  const [batch] = expoMessages([token(1), token(2), token(3)], { title: "Hi", path: "/" });
  const gone = unregisteredTokens(batch, [
    { status: "ok", id: "a" },
    { status: "error", message: "gone", details: { error: "DeviceNotRegistered" } },
    { status: "error", message: "slow down", details: { error: "MessageRateExceeded" } },
  ]);
  assert.deepEqual(gone, [token(2)]);
});

test("pushPath only opens a path inside the app", () => {
  assert.equal(pushPath({ path: "/events/abc-123" }), "/events/abc-123");
  assert.equal(pushPath({ path: "https://example.com" }), null);
  assert.equal(pushPath({ path: "//example.com" }), null);
  assert.equal(pushPath({ path: "/r/x?next=y" }), null);
  assert.equal(pushPath(null), null);
  assert.equal(pushPath({}), null);
});

test("pushRef takes the push's id from its data, and nothing else", () => {
  const ref = "7d6c5b4a-3f2e-4d1c-8b0a-9f8e7d6c5b4a";
  assert.equal(pushRef({ path: "/", ref }), ref);
  assert.equal(pushRef(ref.toUpperCase()), ref);
  for (const other of [{ path: "/" }, { ref: "x" }, { ref: 3 }, "x", null, undefined]) assert.equal(pushRef(other), null);
});

test("pushPath prefers `opens`, which may name a tab, and falls back to `path`", () => {
  assert.equal(pushPath({ path: "/events/e1", opens: "/events/e1?tab=comments" }), "/events/e1?tab=comments");
  assert.equal(pushPath({ path: "/", opens: "/address-request/a-1" }), "/address-request/a-1");
  for (const opens of ["https://example.com", "//example.com", "/events/e1?next=/x", "/events/e1?tab=a&next=b", 3]) {
    assert.equal(pushPath({ path: "/events/e1", opens }), "/events/e1");
  }
});

test("a guest's push opens their own invitation, without their RSVP token", () => {
  const event = { slug: "garden-party-ab12", title: "Garden party" };
  const own = { path: "/", opens: "/e/garden-party-ab12?mine=1" };
  assert.equal(pushPath(own), ownInvitationPath(event.slug));
  for (const opens of ["/e/garden-party-ab12?g=token", "/e/garden-party-ab12?mine=1&g=token", "/e/garden-party-ab12?mine=2"]) {
    assert.equal(pushPath({ path: "/", opens }), "/");
  }
  assert.deepEqual(eventSendPush(event, "You're invited: Garden party", "Glinda"), {
    title: "You're invited: Garden party",
    body: "From Glinda",
    ...own,
  });
  assert.deepEqual(dayBeforePush(event, "2 PM", 1), { title: "Reminder: Garden party is tomorrow", body: "2 PM", ...own });
  assert.deepEqual(dayBeforePush(event, null, 3), { title: "Reminder: Garden party is in 3 days", ...own });
  assert.deepEqual(guestMessagePush(event, "Glinda", "Parking", "Behind the house."), {
    title: "Glinda: Parking",
    body: "Behind the house.",
    ...own,
  });
  assert.deepEqual(eventChangePush(event, "New place: Garden party", null), { title: "New place: Garden party", ...own });
});

test("a cancelled event's push opens its page, unless the event was deleted", () => {
  const event = { slug: "garden-party-ab12" };
  const subject = "Cancelled: Garden party";
  assert.deepEqual(eventCancelledPush(event, subject, "Rain.", true), {
    title: subject,
    body: "Rain.",
    path: "/",
    opens: "/e/garden-party-ab12?mine=1",
  });
  assert.deepEqual(eventCancelledPush(event, subject, null, false), { title: subject, path: "/" });
});

test("gift exchange pushes open the guest's own invitation, where the name is", () => {
  const event = { slug: "office-swap-ab12", title: "Office swap" };
  const own = { path: "/", opens: "/e/office-swap-ab12?mine=1" };
  const drew = "Your Secret Santa name for Office swap";
  assert.deepEqual(exchangeDrawPush(event, drew, false), { title: drew, body: "See who you drew.", ...own });
  assert.deepEqual(exchangeDrawPush(event, drew, true), {
    title: drew,
    body: "Names were drawn again. See who you have now.",
    ...own,
  });
  const reminder = "Reminder: your Secret Santa gift for Office swap";
  assert.deepEqual(exchangeReminderPush(event, reminder, 3), { title: reminder, body: "The event is in 3 days.", ...own });
  assert.deepEqual(exchangeReminderPush(event, reminder, 1), { title: reminder, body: "The event is in 1 day.", ...own });
  assert.deepEqual(exchangeWishlistPush(event), { title: "The person you drew added a wishlist for Office swap", ...own });
});

test("a sign-up push says whether the whole sheet is gone", () => {
  const event = { slug: "potluck-ab12" };
  const own = { path: "/", opens: "/e/potluck-ab12?mine=1" };
  const title = "Change to your sign-up: Potluck";
  assert.deepEqual(signupRemovedPush(event, title, "Glinda", false), {
    title,
    body: "Glinda removed something you signed up for.",
    ...own,
  });
  assert.deepEqual(signupRemovedPush(event, title, "Glinda", true), { title, body: "Glinda removed the sign-up sheet.", ...own });
});

test("rsvpPushBody says how many people, and the guest's message", () => {
  assert.equal(rsvpPushBody({ people: 3, message: "Can't wait!" }), "3 people · “Can't wait!”");
  assert.equal(rsvpPushBody({ people: 1, message: " Can't wait! " }), "“Can't wait!”");
  assert.equal(rsvpPushBody({ people: 2, message: null }), "2 people");
  assert.equal(rsvpPushBody({ people: 0, message: "  " }), undefined);
});

test("a comment's push opens the Comments tab, and the event in an older app build", () => {
  const [[message]] = expoMessages([token(1)], commentPush({ id: "e1", title: "Shower" }, "Glinda", "Who's bringing\n\nsnacks?"));
  assert.equal(message.title, "Glinda commented on Shower");
  assert.equal(message.body, "Who's bringing snacks?");
  assert.deepEqual(message.data, { path: "/events/e1", opens: "/events/e1?tab=comments" });
});
