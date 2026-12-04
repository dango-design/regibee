import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bareAddress,
  deliveryChange,
  guestIdFromPixel,
  invitationTags,
  isForCurrentAddress,
  openPixelUrl,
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

test("delivered, bounced, failed and suppressed change the guest", () => {
  assert.deepEqual(deliveryChange(event("email.delivered")), {
    guestId,
    to: ["glinda@example.com"],
    status: "delivered",
    at: "2027-03-01T10:00:05Z",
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
  assert.equal(deliveryChange(event("email.delivered", tags))?.guestId, guestId);
});

test("an event for an address the guest no longer has is skipped", () => {
  const change = deliveryChange(event("email.bounced"))!;
  assert.equal(isForCurrentAddress(change, "glinda@example.com"), true);
  assert.equal(isForCurrentAddress(change, " GLINDA@example.com "), true);
  assert.equal(isForCurrentAddress(change, "elphaba@example.com"), false);
  assert.equal(isForCurrentAddress(change, null), false);
  assert.equal(isForCurrentAddress(change, "elphaba@example.com", "test@example.com"), true);
});

test("bareAddress takes the address out of a named one", () => {
  assert.equal(bareAddress('"Glinda" <Glinda@Example.com>'), "glinda@example.com");
  assert.equal(bareAddress(" a@b.com "), "a@b.com");
});
