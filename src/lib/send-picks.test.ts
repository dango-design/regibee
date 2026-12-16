import { test } from "node:test";
import assert from "node:assert/strict";
import { cantSend, otherEmails, pickFiltered, sentColumns, sentSoFar, startFilter, stillNeeds, type PickGuest } from "./send-picks.ts";
import type { GridSend } from "./guest-table.ts";

function guest(partial: Partial<PickGuest> & { id: string }): PickGuest {
  return {
    name: partial.id,
    email: `${partial.id}@example.com`,
    rsvp_status: "pending",
    party_size: 1,
    kids_count: 0,
    invited_at: null,
    reminded_at: null,
    ...partial,
  };
}

function send(partial: Partial<GridSend> & { id: string; kind: string }): GridSend {
  return { status: "sent", guestIds: [], sendAt: null, sentAt: null, automatic: false, ...partial };
}

const FEB_3 = "2026-02-03T18:00:00Z";
const FEB_9 = "2026-02-09T18:00:00Z";

test("the latest email of a kind speaks for the rest", () => {
  const g = guest({ id: "a", invited_at: FEB_9 });
  const sends = [
    send({ id: "2", kind: "invitation", sentAt: FEB_9, results: { a: "delivered" } }),
    send({ id: "1", kind: "invitation", sentAt: FEB_3, results: { a: "opened" } }),
    send({ id: "0", kind: "save_the_date", sentAt: FEB_3, results: { b: "opened" } }),
  ];
  assert.deepEqual(sentSoFar("invitation", g, sends, [g]), { label: "Delivered", at: FEB_9, cell: "delivered", times: 2 });
  assert.equal(sentSoFar("save_the_date", g, sends, [g]), null);
});

test("an email that skipped a guest, and a draft, don't count", () => {
  const g = guest({ id: "a" });
  const sends = [
    send({ id: "1", kind: "invitation", sentAt: FEB_3, guestIds: ["a"], results: {} }),
    send({ id: "2", kind: "invitation", status: "draft", guestIds: ["a"] }),
  ];
  assert.equal(sentSoFar("invitation", g, sends, [g]), null);
  assert.equal(stillNeeds("invitation", g, sends, [g]), true);
});

test("one waiting to go counts, so nobody gets it twice", () => {
  const g = guest({ id: "a" });
  const sends = [send({ id: "1", kind: "invitation", status: "scheduled", sendAt: FEB_9, guestIds: ["a"] })];
  assert.deepEqual(sentSoFar("invitation", g, sends, [g]), { label: "Scheduled", at: FEB_9, cell: "scheduled", times: 1 });
  assert.equal(stillNeeds("invitation", g, sends, [g]), false);
});

test("an invitation from before sends, by text, in person or by mail shows too", () => {
  const of = (partial: Partial<PickGuest>) => {
    const g = guest({ id: "a", ...partial });
    return sentSoFar("invitation", g, [], [g]);
  };
  assert.deepEqual(of({ invited_at: FEB_3 }), { label: "Sent", at: FEB_3, cell: "sent", times: 1 });
  assert.equal(of({ invited_at: FEB_3, email: null, phone: "4155550134" })?.label, "Text");
  assert.equal(of({ invited_at: FEB_3, invite_method: "in_person" })?.label, "In person");
  assert.equal(of({ invite_method: "mail" })?.label, "By mail");
});

test("a child with no address shows how their parent's email went", () => {
  const parent = guest({ id: "p", household_id: "h", invited_at: FEB_3 });
  const child = guest({ id: "c", household_id: "h", email: null, invited_at: FEB_3 });
  const sends = [send({ id: "1", kind: "invitation", sentAt: FEB_3, results: { p: "opened", c: "sent" } })];
  assert.equal(sentSoFar("invitation", child, sends, [parent, child])?.label, "May have opened");
});

test("not sent yet is who never got this kind and hasn't answered", () => {
  const guests = [
    guest({ id: "new" }),
    guest({ id: "noEmail", email: null }),
    guest({ id: "invited", invited_at: FEB_3 }),
    guest({ id: "reminded", invited_at: FEB_3, reminded_at: FEB_9 }),
    guest({ id: "fromLink", rsvp_status: "yes" }),
    guest({ id: "byMail", invited_at: FEB_3, invite_method: "mail" }),
  ];
  const ids = (kind: Parameters<typeof stillNeeds>[0]) =>
    pickFiltered("not_sent", kind, guests, { picked: new Set(), sends: [], everyone: guests }).map((g) => g.id);
  assert.deepEqual(ids("invitation"), ["new", "noEmail"]);
  assert.deepEqual(ids("save_the_date"), ["new", "noEmail", "invited", "reminded"]);
  // A reminder is for guests who have the invitation.
  assert.deepEqual(ids("reminder"), ["invited"]);
});

test("it opens on not sent yet, unless the host picked someone who has it", () => {
  const guests = [guest({ id: "new" }), guest({ id: "invited", invited_at: FEB_3 })];
  assert.equal(startFilter("invitation", guests, new Set(), []), "not_sent");
  assert.equal(startFilter("invitation", guests, new Set(["new"]), []), "not_sent");
  assert.equal(startFilter("invitation", guests, new Set(["new", "invited"]), []), "picked");
  assert.equal(startFilter("invitation", [guests[1]], new Set(), []), "all");
});

test("a column shows for the kind being written and any a guest has had, in the order they're sent", () => {
  const fresh = [guest({ id: "a" })];
  assert.deepEqual(sentColumns("invitation", fresh, []), ["invitation"]);
  assert.deepEqual(sentColumns("reminder", [guest({ id: "a", invited_at: FEB_3, save_the_date_at: FEB_3 })], []), [
    "save_the_date",
    "invitation",
    "reminder",
  ]);
});

test("a row says why this email can't go to a guest", () => {
  const now = Date.parse(FEB_9) + 60_000;
  const of = (kind: Parameters<typeof cantSend>[0], partial: Partial<PickGuest>) => {
    const g = guest({ id: "a", ...partial });
    return cantSend(kind, g, now, [g]);
  };
  assert.equal(of("invitation", {}), null);
  assert.equal(of("invitation", { email: null }), "No email address");
  assert.equal(of("invitation", { email_stopped: true }), "Email stopped");
  assert.equal(of("invitation", { invite_method: "mail" }), "Invited by mail");
  assert.equal(of("invitation", { rsvp_status: "yes" }), null);
  assert.equal(of("reminder", { rsvp_status: "yes" }), "Already replied");
  assert.equal(of("reminder", { reminded_at: FEB_9 }), "Reminded in the last day");
});

test("other emails are the messages a guest was sent", () => {
  assert.equal(otherEmails("a", [{ guest_ids: ["a", "b"] }, { guest_ids: null }, { guest_ids: ["b"] }, {}]), 1);
});
