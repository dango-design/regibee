import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bareAddress,
  deliveryChange,
  guestEmailTags,
  isReplyPixel,
  replyEmailChange,
  replyEmailTags,
  replyPixelUrl,
  guestIdFromPixel,
  invitationTags,
  isAutomaticLoad,
  isForCurrentAddress,
  isTooSoon,
  openPixelUrl,
  sendIdFromPixel,
  withOpenPixel,
} from "./email-tracking.ts";

const guestId = "5b7f0d4e-2c1a-4b8e-9f3d-1a2b3c4d5e6f";

function event(type: string, tags: unknown = { kind: "invitation", guest_id: guestId }) {
  return {
    type,
    created_at: "2027-03-01T10:00:05Z",
    data: { email_id: "e1", to: ["Glinda@Example.com"], tags },
  };
}

test("the pixel's address names the guest's id, and reads back", () => {
  const url = openPixelUrl("https://www.regibee.com/", guestId);
  assert.equal(url, `https://www.regibee.com/api/email/open/${guestId}.gif`);
  assert.equal(guestIdFromPixel(`${guestId}.gif`), guestId);
  assert.equal(guestIdFromPixel(`${guestId.toUpperCase()}.GIF`), guestId);
});

test("the pixel ignores anything that isn't a guest id", () => {
  for (const file of ["abc.gif", "", ".gif", "../x.gif", `${guestId}x.gif`]) {
    assert.equal(guestIdFromPixel(file), null, file);
  }
});

test("Gmail loading the image as the email arrives isn't a person, but its image proxy is", () => {
  const early =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/42.0.2311.135 Safari/537.36 Edge/12.246 Mozilla/5.0";
  assert.equal(isAutomaticLoad(early), true);
  for (const agent of [
    "Mozilla/5.0 (Windows NT 5.1; rv:11.0) Gecko Firefox/11.0 (via ggpht.com GoogleImageProxy)",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
    "Mozilla/5.0",
    "",
    null,
  ]) {
    assert.equal(isAutomaticLoad(agent), false, String(agent));
  }
});

test("a load within seconds of the email arriving is too soon to be a person", () => {
  const sent_at = "2027-03-01T10:00:00Z";
  assert.equal(isTooSoon("2027-03-01T10:00:03Z", { sent_at, delivered_at: null }), true);
  assert.equal(isTooSoon("2027-03-01T10:00:10Z", { sent_at, delivered_at: null }), false);
  // An email that took a while to arrive counts from when it did.
  const delivered_at = "2027-03-01T10:05:00Z";
  assert.equal(isTooSoon("2027-03-01T10:05:02Z", { sent_at, delivered_at }), true);
  assert.equal(isTooSoon("2027-03-01T10:05:30Z", { sent_at, delivered_at }), false);
  assert.equal(isTooSoon("2027-03-01T10:00:03Z", { sent_at: null, delivered_at: null }), false);
});

test("the pixel goes just before </body>, or last", () => {
  assert.equal(withOpenPixel("<html><body><p>Hi</p></body></html>", "u").indexOf("<img"), "<html><body><p>Hi</p>".length);
  assert.ok(withOpenPixel("<p>Hi</p>", "u").endsWith('opacity:0" />'));
});

test("invitation tags carry the kind and the guest", () => {
  assert.deepEqual(invitationTags(guestId), [
    { name: "kind", value: "invitation" },
    { name: "guest_id", value: guestId },
  ]);
});

test("an older copy to a family person's address still names the copy", () => {
  const copyId = "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";
  const change = deliveryChange(event("email.delivered", { kind: "invitation", guest_id: guestId, copy_id: copyId.toUpperCase() }));
  assert.equal(change?.kind === "invitation" && change.copyId, copyId);
  // A copy id that isn't one is left out: the event is about the guest.
  const plain = deliveryChange(event("email.delivered", { kind: "invitation", guest_id: guestId, copy_id: "nope" }));
  assert.equal(plain?.kind === "invitation" && "copyId" in plain, false);
});

test("delivered, bounced, failed and suppressed change the guest", () => {
  assert.deepEqual(deliveryChange(event("email.delivered")), {
    kind: "invitation",
    guestId,
    to: ["glinda@example.com"],
    status: "delivered",
    at: "2027-03-01T10:00:05Z",
    emailId: "e1",
  });
  for (const type of ["email.bounced", "email.failed", "email.suppressed"]) {
    assert.equal(deliveryChange(event(type))?.status, "bounced", type);
  }
});

test("Resend's own open counts as an open", () => {
  assert.equal(deliveryChange(event("email.opened"))?.status, "opened");
});

test("other events and other emails change nothing", () => {
  for (const type of ["email.sent", "email.clicked", "email.complained", "email.delivery_delayed"]) {
    assert.equal(deliveryChange(event(type)), null, type);
  }
  assert.equal(deliveryChange(event("email.delivered", null)), null);
  assert.equal(deliveryChange(event("email.delivered", { kind: "gift", guest_id: guestId })), null);
  assert.equal(deliveryChange(event("email.delivered", { kind: "invitation", guest_id: "nope" })), null);
  assert.equal(deliveryChange(null), null);
  assert.equal(deliveryChange({ type: "email.delivered" }), null);
});

test("tags sent as a list of { name, value } work too", () => {
  const tags = [
    { name: "kind", value: "invitation" },
    { name: "guest_id", value: guestId },
  ];
  const change = deliveryChange(event("email.delivered", tags));
  assert.equal(change?.kind === "invitation" && change.guestId, guestId);
});

test("an event for an address the guest no longer has is skipped", () => {
  const change = deliveryChange(event("email.bounced"))!;
  assert.equal(isForCurrentAddress(change, "glinda@example.com"), true);
  assert.equal(isForCurrentAddress(change, " GLINDA@example.com "), true);
  assert.equal(isForCurrentAddress(change, "elphaba@example.com"), false);
  assert.equal(isForCurrentAddress(change, null), false);
  assert.equal(isForCurrentAddress(change, "elphaba@example.com", "test@example.com"), true);
});

const eventId = "9c8b7a6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

test("other guest emails carry the kind and the event", () => {
  assert.deepEqual(guestEmailTags(eventId), [
    { name: "kind", value: "guest" },
    { name: "event_id", value: eventId },
  ]);
});

test("another guest email's delivery and bounce name the event and the address", () => {
  const tags = { kind: "guest", event_id: eventId };
  assert.deepEqual(deliveryChange(event("email.bounced", tags)), {
    kind: "guest",
    eventId,
    to: ["glinda@example.com"],
    status: "bounced",
    at: "2027-03-01T10:00:05Z",
    emailId: "e1",
  });
  assert.equal(deliveryChange(event("email.delivered", tags))?.status, "delivered");
});

test("an open of another guest email changes nothing, since only invitations carry the image", () => {
  assert.equal(deliveryChange(event("email.opened", { kind: "guest", event_id: eventId })), null);
  assert.equal(deliveryChange(event("email.bounced", { kind: "guest", event_id: "nope" })), null);
});

test("an email about replies names its own row, for a guest and for a host", () => {
  const id = "7d6c5b4a-3f2e-4d1c-8b0a-9f8e7d6c5b4a";
  const toGuest = Object.fromEntries(replyEmailTags(id, eventId).map((tag) => [tag.name, tag.value]));
  const toHost = Object.fromEntries(replyEmailTags(id, null).map((tag) => [tag.name, tag.value]));
  for (const tags of [toGuest, toHost]) {
    assert.deepEqual(replyEmailChange(event("email.opened", tags)), { replyEmailId: id, status: "opened", at: "2027-03-01T10:00:05Z" });
    assert.equal(replyEmailChange(event("email.suppressed", tags))?.status, "bounced");
    assert.equal(replyEmailChange(event("email.clicked", tags)), null);
  }
  // A guest's bounces still count against their address. A host has no guest row.
  const change = deliveryChange(event("email.bounced", toGuest));
  assert.equal(change?.kind === "guest" && change.eventId, eventId);
  assert.equal(deliveryChange(event("email.bounced", toHost)), null);
  assert.equal(replyEmailChange(event("email.opened", { kind: "guest", event_id: eventId })), null);
  assert.equal(replyEmailChange(null), null);

  const pixel = replyPixelUrl("https://www.regibee.com/", id);
  assert.equal(pixel, `https://www.regibee.com/api/email/open/${id}.gif?k=reply`);
  assert.equal(isReplyPixel(pixel), true);
  assert.equal(isReplyPixel(openPixelUrl("https://www.regibee.com", guestId, id)), false);
});

test("bareAddress takes the address out of a named one", () => {
  assert.equal(bareAddress('"Glinda" <Glinda@Example.com>'), "glinda@example.com");
  assert.equal(bareAddress(" a@b.com "), "a@b.com");
});

test("an email from a send names the send, in its tags and its image", () => {
  const sendId = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
  assert.deepEqual(invitationTags(guestId, sendId), [
    { name: "kind", value: "invitation" },
    { name: "guest_id", value: guestId },
    { name: "send_id", value: sendId },
  ]);
  const change = deliveryChange(event("email.opened", { kind: "invitation", guest_id: guestId, send_id: sendId }));
  assert.equal(change?.kind === "invitation" && change.sendId, sendId);
  const plain = deliveryChange(event("email.opened", { kind: "invitation", guest_id: guestId, send_id: "x" }));
  assert.equal(plain?.kind === "invitation" && "sendId" in plain, false);

  const url = openPixelUrl("https://www.regibee.com", guestId, sendId);
  assert.equal(url, `https://www.regibee.com/api/email/open/${guestId}.gif?s=${sendId}`);
  assert.equal(sendIdFromPixel(url), sendId);
  assert.equal(sendIdFromPixel(openPixelUrl("https://www.regibee.com", guestId)), null);
  assert.equal(sendIdFromPixel(`/api/email/open/${guestId}.gif?s=nope`), null);
});
