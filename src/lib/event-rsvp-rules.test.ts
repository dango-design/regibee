import { test } from "node:test";
import assert from "node:assert/strict";
import {
  admitRsvp,
  cleanVideoUrl,
  goingCount,
  partyLimitFor,
  readCapacity,
  rsvpClosedReason,
  spotsLeft,
  videoHost,
  waitlistToAdmit,
} from "./event-rsvp-rules.ts";

const guest = (id: string, rsvp_status: string, party_size = 1, responded_at: string | null = null) => ({
  id,
  rsvp_status,
  party_size,
  responded_at,
});

test("going counts each party of people who said yes", () => {
  const guests = [guest("a", "yes", 3), guest("b", "maybe", 2), guest("c", "yes", 1), guest("d", "waitlist", 2)];
  assert.equal(goingCount(guests), 4);
  assert.equal(goingCount(guests, "a"), 1);
});

test("spots left is null without a limit and never below zero", () => {
  assert.equal(spotsLeft(null, [guest("a", "yes", 5)]), null);
  assert.equal(spotsLeft(10, [guest("a", "yes", 4)]), 6);
  assert.equal(spotsLeft(3, [guest("a", "yes", 5)]), 0);
});

test("a yes that fits stays yes, one that doesn't joins the waitlist", () => {
  const guests = [guest("a", "yes", 8)];
  assert.deepEqual(admitRsvp({ capacity: 10, guests, guestId: null, status: "yes", partySize: 2 }), { status: "yes" });
  assert.deepEqual(admitRsvp({ capacity: 10, guests, guestId: null, status: "yes", partySize: 3 }), { status: "waitlist" });
  // Maybe and no never wait.
  assert.deepEqual(admitRsvp({ capacity: 8, guests, guestId: null, status: "maybe", partySize: 3 }), { status: "maybe" });
  // No limit: always yes.
  assert.deepEqual(admitRsvp({ capacity: null, guests, guestId: null, status: "yes", partySize: 20 }), { status: "yes" });
});

test("a guest who is going keeps their own spots when they answer again", () => {
  const guests = [guest("a", "yes", 4), guest("b", "yes", 6)];
  // a holds 4 of 10: answering yes for 4 again fits.
  assert.deepEqual(admitRsvp({ capacity: 10, guests, guestId: "a", status: "yes", partySize: 4 }), { status: "yes" });
  // Asking for more than are left is an error, not the waitlist, so they keep their spots.
  const more = admitRsvp({ capacity: 10, guests, guestId: "a", status: "yes", partySize: 5 });
  assert.ok("error" in more);
});

test("a waitlisted guest who still doesn't fit stays on the waitlist", () => {
  const guests = [guest("a", "yes", 10), guest("b", "waitlist", 2)];
  assert.deepEqual(admitRsvp({ capacity: 10, guests, guestId: "b", status: "yes", partySize: 2 }), { status: "waitlist" });
});

test("the waitlist lets people in first come first served, skipping a party too big", () => {
  const guests = [
    guest("a", "yes", 6),
    guest("late", "waitlist", 1, "2026-11-03T00:00:00Z"),
    guest("big", "waitlist", 4, "2026-11-01T00:00:00Z"),
    guest("small", "waitlist", 2, "2026-11-02T00:00:00Z"),
  ];
  // 4 spots left: big (4) fits first, then nobody else.
  assert.deepEqual(
    waitlistToAdmit(10, guests).map((g) => g.id),
    ["big"],
  );
  // 3 spots left: big doesn't fit, small and late do.
  assert.deepEqual(
    waitlistToAdmit(9, guests).map((g) => g.id),
    ["small", "late"],
  );
  // No limit: everyone waiting gets in.
  assert.equal(waitlistToAdmit(null, guests).length, 3);
});

test("RSVPs close when cancelled, passed, or after the reply-by date when the host asked", () => {
  const event = { cancelled_at: null, close_at_rsvp_by: true, rsvp_by: "2026-12-01" };
  assert.equal(rsvpClosedReason(event, "2026-12-01", false), null);
  assert.equal(rsvpClosedReason(event, "2026-12-02", false), "deadline");
  assert.equal(rsvpClosedReason({ ...event, close_at_rsvp_by: false }, "2026-12-02", false), null);
  assert.equal(rsvpClosedReason(event, "2026-11-01", true), "passed");
  assert.equal(rsvpClosedReason({ ...event, cancelled_at: "2026-11-20T00:00:00Z" }, "2026-11-01", true), "cancelled");
});

test("capacity reads a whole number or nothing", () => {
  assert.equal(readCapacity(""), null);
  assert.equal(readCapacity("25"), 25);
  assert.equal(readCapacity("0"), "invalid");
  assert.equal(readCapacity("2.5"), "invalid");
  assert.equal(readCapacity("99999"), "invalid");
});

test("a link for joining online gets https and must be a web address", () => {
  assert.equal(cleanVideoUrl(""), null);
  assert.equal(cleanVideoUrl("zoom.us/j/123"), "https://zoom.us/j/123");
  assert.equal(cleanVideoUrl("https://meet.google.com/abc-defg-hij"), "https://meet.google.com/abc-defg-hij");
  assert.equal(cleanVideoUrl("javascript:alert(1)"), "invalid");
  assert.equal(cleanVideoUrl("not a link"), "invalid");
  assert.equal(videoHost("https://www.zoom.us/j/1"), "zoom.us");
});

test("a guest's own party limit wins over the event's", () => {
  assert.equal(partyLimitFor(2, null), 2);
  assert.equal(partyLimitFor(2, undefined), 2);
  assert.equal(partyLimitFor(1, 4), 4);
  assert.equal(partyLimitFor(6, 1), 1);
});
