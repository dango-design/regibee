import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addressViewerChoices,
  addressViewers,
  addressViewersColumns,
  admitFamily,
  admitRsvp,
  approvedStatus,
  isIn,
  isJoinMode,
  isRequest,
  joinMode,
  joinModeColumns,
  privateDetailsHidden,
  seesFullAddress,
  requestedAnswer,
  withPrivateDetailsFor,
  type AddressViewers,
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

test("the plain link's three choices read from and save to two columns", () => {
  assert.equal(joinMode({ open_rsvp: true }), "open");
  assert.equal(joinMode({ open_rsvp: true, ask_to_join: false }), "open");
  assert.equal(joinMode({ open_rsvp: true, ask_to_join: true }), "ask");
  // Asking to join only counts while the plain link takes RSVPs.
  assert.equal(joinMode({ open_rsvp: false, ask_to_join: true }), "invited");
  assert.deepEqual(joinModeColumns("open"), { open_rsvp: true, ask_to_join: false });
  assert.deepEqual(joinModeColumns("ask"), { open_rsvp: true, ask_to_join: true });
  assert.deepEqual(joinModeColumns("invited"), { open_rsvp: false, ask_to_join: false });
  assert.equal(isJoinMode("ask"), true);
  assert.equal(isJoinMode("closed"), false);
});

test("requests aren't in, guests on their own link and hosts are", () => {
  assert.equal(isRequest("requested"), true);
  assert.equal(isRequest("declined"), true);
  assert.equal(isRequest("waitlist"), false);
  assert.equal(isIn({ isHost: true, guestStatus: null }), true);
  assert.equal(isIn({ isHost: false, guestStatus: null }), false);
  assert.equal(isIn({ isHost: false, guestStatus: "pending" }), true);
  assert.equal(isIn({ isHost: false, guestStatus: "no" }), true);
  assert.equal(isIn({ isHost: false, guestStatus: "requested" }), false);
  assert.equal(isIn({ isHost: false, guestStatus: "declined" }), false);
});

test("approving a request saves its answer under the limit", () => {
  const going = [guest("a", "yes", 8), guest("r", "requested", 2)];
  const request = (requested_status: string | null, party_size = 2) => ({ id: "r", rsvp_status: "requested", party_size, requested_status });
  assert.equal(approvedStatus({ capacity: null, guests: going, request: request("yes", 20) }), "yes");
  assert.equal(approvedStatus({ capacity: 10, guests: going, request: request("yes") }), "yes");
  assert.equal(approvedStatus({ capacity: 10, guests: going, request: request("yes", 3) }), "waitlist");
  assert.equal(approvedStatus({ capacity: 8, guests: going, request: request("maybe") }), "maybe");
  // A request saved without an answer asked to come.
  assert.equal(approvedStatus({ capacity: 10, guests: going, request: request(null) }), "yes");
  assert.equal(requestedAnswer("no"), "yes");
});

test("without the full address, only the city and state are left", () => {
  const event = {
    hide_address: true,
    location_name: "Sandra's",
    location_address: "1 Main St\nBerkeley, CA 94703",
    location_place_id: "abc",
    video_url: "https://zoom.us/j/1",
  };
  assert.deepEqual(withPrivateDetailsFor(event, false), {
    ...event,
    location_address: "Berkeley, CA",
    location_place_id: null,
    video_url: null,
  });
  // An address with no city it can be sure of shows nothing.
  assert.equal(withPrivateDetailsFor({ ...event, location_address: "1 Main St" }, false).location_address, null);
  assert.equal(withPrivateDetailsFor(event, true), event);
  assert.equal(privateDetailsHidden(event, false), true);
  assert.equal(privateDetailsHidden(event, true), false);
  const shown = { ...event, hide_address: false };
  assert.equal(withPrivateDetailsFor(shown, false), shown);
  assert.equal(privateDetailsHidden({ hide_address: true, location_address: null, video_url: null }, false), false);
  // Nothing is held back when the city and state are all there is.
  assert.equal(privateDetailsHidden({ hide_address: true, location_address: "Berkeley, CA", video_url: null }, false), false);
});

test("who sees the full address, for each choice", () => {
  const sees = (viewers: AddressViewers, guestStatus: string | null, isHost = false) =>
    seesFullAddress(addressViewersColumns(viewers), { isHost, guestStatus });
  for (const status of [null, "pending", "requested", "yes"]) assert.equal(sees("anyone", status), true);

  assert.equal(sees("guests", null), false);
  assert.equal(sees("guests", "requested"), false);
  assert.equal(sees("guests", "pending"), true);
  assert.equal(sees("guests", "no"), true);

  assert.equal(sees("replied", null), false);
  assert.equal(sees("replied", "requested"), false);
  assert.equal(sees("replied", "declined"), false);
  assert.equal(sees("replied", "pending"), false);
  for (const status of ["yes", "maybe", "no", "waitlist"]) assert.equal(sees("replied", status), true);
  assert.equal(sees("replied", null, true), true);
});

test("the choice of who sees the address is kept in two columns", () => {
  for (const viewers of ["anyone", "guests", "replied"] as const) {
    assert.equal(addressViewers(addressViewersColumns(viewers)), viewers);
  }
  // An event from before the third choice.
  assert.equal(addressViewers({ hide_address: true }), "guests");
  // Waiting for the RSVP only counts while the address is hidden.
  assert.equal(addressViewers({ hide_address: false, address_after_rsvp: true }), "anyone");
});

test("a guest's own party limit wins over the event's", () => {
  assert.equal(partyLimitFor(2, null), 2);
  assert.equal(partyLimitFor(2, undefined), 2);
  assert.equal(partyLimitFor(1, 4), 4);
  assert.equal(partyLimitFor(6, 1), 1);
});

test("a family's yeses fit together or wait together, and people going keep their spots", () => {
  const others = [{ id: "x", rsvp_status: "yes", party_size: 1 }];
  const people = [
    { status: "yes" as const, current: "yes" },
    { status: "yes" as const, current: "pending" },
    { status: "maybe" as const, current: null },
  ];
  assert.deepEqual(admitFamily({ capacity: 3, others, people }), ["yes", "yes", "maybe"]);
  assert.deepEqual(admitFamily({ capacity: 2, others, people }), ["yes", "waitlist", "maybe"]);
  assert.deepEqual(admitFamily({ capacity: null, others, people }), ["yes", "yes", "maybe"]);
});

test("a waiting family gets in together", () => {
  const guests = [
    { id: "x", rsvp_status: "yes", party_size: 1, responded_at: "1" },
    { id: "a", household_id: "f", rsvp_status: "waitlist", party_size: 1, responded_at: "2" },
    { id: "b", household_id: "f", rsvp_status: "waitlist", party_size: 1, responded_at: "3" },
    { id: "c", rsvp_status: "waitlist", party_size: 1, responded_at: "4" },
  ];
  assert.deepEqual(waitlistToAdmit(2, guests).map((g) => g.id), ["c"]);
  assert.deepEqual(waitlistToAdmit(3, guests).map((g) => g.id), ["a", "b"]);
});

test("the choices for the address say who sees it, for each way to RSVP", () => {
  const labels = (mode: "open" | "ask" | "invited") => addressViewerChoices(mode).map((c) => c.label);
  assert.deepEqual(labels("open"), [
    "Anyone with the link, before they RSVP",
    "Invited guests before they RSVP, and others after",
    "Anyone with the link, only after they RSVP",
  ]);
  assert.deepEqual(labels("ask").slice(1), [
    "Invited guests before they RSVP, and others once you approve them",
    "Invited guests after they RSVP, and others once you approve them",
  ]);
  // Nobody else can RSVP.
  assert.deepEqual(labels("invited").slice(1), ["Invited guests, before they RSVP", "Invited guests, only after they RSVP"]);
  // What the labels promise: an invited guest who hasn't answered sees it.
  assert.equal(isIn({ isHost: false, guestStatus: "pending" }), true);
  assert.equal(isIn({ isHost: false, guestStatus: null }), false);
});
