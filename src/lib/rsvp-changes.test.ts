import assert from "node:assert/strict";
import { test } from "node:test";
import { changeLine, changedBy, ownReplies, replacedReply, setByHost, setByText, type RsvpChange } from "./rsvp-changes.ts";

const LABELS = { yes: "Going", no: "Can't go", maybe: "Maybe", pending: "No reply" };
const dec17 = "2026-12-17T18:00:00.000Z";
const dec18 = "2026-12-18T18:00:00.000Z";
const dec19 = "2026-12-19T18:00:00.000Z";
const change = (over: Partial<RsvpChange> = {}): RsvpChange => ({
  at: dec18,
  from: "yes",
  fromAt: dec17,
  to: "no",
  you: true,
  by: "Maya",
  ...over,
});

test("a guest's own reply isn't a host's", () => {
  assert.equal(setByHost({ rsvp_status: "yes", responded_at: dec17 }), null);
  assert.deepEqual(ownReplies({ rsvp_status: "yes", responded_at: dec17, rsvp_changes: [] }), [{ status: "yes", at: dec17 }]);
});

test("an answer a host set is theirs, and the guest's reply before it is kept", () => {
  // The database writes the same time another way.
  const guest = { rsvp_status: "no", responded_at: "2026-12-18T18:00:00+00:00", rsvp_changes: [change()] };
  assert.equal(setByHost(guest)?.to, "no");
  assert.deepEqual(ownReplies(guest), [{ status: "yes", at: dec17 }]);
});

test("a guest who answers after the host has their own reply again", () => {
  const guest = { rsvp_status: "yes", responded_at: dec19, rsvp_changes: [change({ from: "pending", fromAt: null })] };
  assert.equal(setByHost(guest), null);
  assert.deepEqual(ownReplies(guest), [{ status: "yes", at: dec19 }]);
});

test("a host who changes their own change doesn't make it look like the guest's reply", () => {
  const guest = {
    rsvp_status: "maybe",
    responded_at: dec19,
    rsvp_changes: [change({ from: "pending", fromAt: null }), change({ at: dec19, from: "no", fromAt: dec18, to: "maybe" })],
  };
  assert.equal(setByHost(guest)?.to, "maybe");
  assert.deepEqual(ownReplies(guest), []);
});

test("a cleared RSVP keeps the reply it replaced", () => {
  const guest = { rsvp_status: "pending", responded_at: null, rsvp_changes: [change({ to: "pending" })] };
  assert.equal(setByHost(guest), null);
  assert.deepEqual(ownReplies(guest), [{ status: "yes", at: dec17 }]);
});

test("the words say who did it", () => {
  assert.equal(changeLine(change(), LABELS), "You changed RSVP to Can't go");
  assert.equal(changeLine(change({ you: false, from: "pending", to: "yes" }), LABELS), "Maya set RSVP to Going");
  assert.equal(changeLine(change({ you: false, by: null, to: "pending" }), LABELS), "A host cleared the RSVP");
  assert.equal(changedBy(change()), "you");
  assert.equal(changedBy(change({ you: false, by: null })), "a host");
});

test("a guest's own reply is kept beside a host's answer, and only then", () => {
  const going = "2027-01-05T10:00:00Z";
  const changed = "2027-01-06T10:00:00Z";
  const to = (over: Partial<RsvpChange>) => [change({ at: changed, from: "yes", fromAt: going, ...over })];
  assert.deepEqual(replacedReply({ rsvp_status: "no", responded_at: changed, rsvp_changes: to({ to: "no" }) }), { status: "yes", at: going });
  // The host cleared it.
  assert.deepEqual(replacedReply({ rsvp_status: "pending", responded_at: null, rsvp_changes: to({ to: "pending" }) }), { status: "yes", at: going });
  // The guest answered again, or had never answered.
  assert.equal(replacedReply({ rsvp_status: "yes", responded_at: "2027-01-07T10:00:00Z", rsvp_changes: to({ to: "no" }) }), null);
  assert.equal(replacedReply({ rsvp_status: "no", responded_at: changed, rsvp_changes: to({ to: "no", from: "pending", fromAt: null }) }), null);
  assert.equal(replacedReply({ rsvp_status: "pending" }), null);
});

test("a host's answer is changed when it replaced one, and set when there was none", () => {
  assert.equal(setByText(change({ from: "yes", you: true })), "Changed by you");
  assert.equal(setByText(change({ from: "pending", you: false, by: "Maya" })), "Set by Maya");
});
