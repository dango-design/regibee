import { test } from "node:test";
import assert from "node:assert/strict";
import { activityLabel, activityTime, guestActivity } from "./guest-activity.ts";

function guest(overrides: Partial<Parameters<typeof guestActivity>[0][number]> = {}) {
  return {
    id: "g1",
    name: "Glinda",
    rsvp_status: "pending",
    party_size: 1,
    rsvp_note: null,
    responded_at: null,
    first_opened_at: null,
    email_opened_at: null,
    ...overrides,
  };
}

test("lists what guests did, newest first", () => {
  const list = guestActivity([
    guest({ id: "g1", email_opened_at: "2026-03-01T10:00:00Z", first_opened_at: "2026-03-02T10:00:00Z" }),
    guest({ id: "g2", name: "Boq", rsvp_status: "yes", party_size: 2, rsvp_note: " Bringing pie ", responded_at: "2026-03-03T10:00:00Z" }),
  ]);
  assert.deepEqual(
    list.map((a) => [a.name, a.kind]),
    [["Boq", "replied"], ["Glinda", "viewed"], ["Glinda", "opened_email"]],
  );
  assert.deepEqual([list[0].status, list[0].partySize, list[0].text], ["yes", 2, "Bringing pie"]);
});

test("opening the email, viewing and replying in one go is one line", () => {
  const list = guestActivity([
    guest({
      rsvp_status: "no",
      email_opened_at: "2026-03-01T10:00:00Z",
      first_opened_at: "2026-03-01T10:01:00Z",
      responded_at: "2026-03-01T10:05:00Z",
    }),
  ]);
  assert.deepEqual(list.map((a) => a.kind), ["replied"]);
});

test("viewing days before replying stays its own line, and so does an email opened after the view", () => {
  const list = guestActivity([
    guest({
      rsvp_status: "maybe",
      first_opened_at: "2026-03-01T10:00:00Z",
      email_opened_at: "2026-03-01T10:10:00Z",
      responded_at: "2026-03-05T10:00:00Z",
    }),
  ]);
  assert.deepEqual(list.map((a) => a.kind), ["replied", "opened_email", "viewed"]);
});

test("an RSVP a host set is a line of its own, and the guest's reply before it stays", () => {
  const change = { from: "yes", fromAt: "2026-03-01T10:00:00Z", to: "no", you: true, by: "Maya" };
  const list = guestActivity([
    guest({ rsvp_status: "no", responded_at: "2026-03-02T10:00:00+00:00", rsvp_changes: [{ ...change, at: "2026-03-02T10:00:00Z" }] }),
  ]);
  assert.deepEqual(
    list.map((a) => [activityLabel(a), a.status]),
    [["RSVP changed by you", "no"], ["replied", "yes"]],
  );
});

test("a pending guest whose RSVP a host cleared shows that, and not as a reply", () => {
  const change = { at: "2026-03-02T10:00:00Z", from: "pending", fromAt: null, to: "pending", you: false, by: "Maya" };
  assert.deepEqual(
    guestActivity([guest({ rsvp_changes: [change] })]).map((a) => [a.kind, a.by]),
    [["changed", "Maya"]],
  );
});

test("a guest with no answer has no reply, even with a reply time", () => {
  assert.deepEqual(guestActivity([guest({ responded_at: "2026-03-01T10:00:00Z" })]), []);
});

test("guests' comments are in it, and the hosts' own and ones with no time aren't", () => {
  const comment = { id: "c1", name: "Boq", body: "Can't wait", created_at: "2026-03-01T10:00:00Z", fromHost: false };
  const list = guestActivity([], [comment, { ...comment, id: "c2", fromHost: true }, { ...comment, id: "c3", created_at: null }]);
  assert.deepEqual(list.map((a) => [a.id, a.text, a.guestId]), [["comment:c1", "Can't wait", null]]);
});

test("times are in the event's time zone, and an unknown zone doesn't throw", () => {
  const normal = (text: string) => text.replace(/\s/g, " ");
  assert.equal(normal(activityTime("2026-03-01T20:05:00Z", "America/Los_Angeles")), "Mar 1, 12:05 PM");
  assert.equal(normal(activityTime("2026-03-01T20:05:00Z", "Nowhere/Land")), "Mar 1, 8:05 PM");
});
