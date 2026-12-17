import { test } from "node:test";
import assert from "node:assert/strict";
import { guestPartyLimitNote, guestPartyLimitOptions, hostRsvpChoices, MAX_PARTY_SIZE_LIMIT } from "./party-limits.ts";

test("a guest's limit choices start with the event's, then match the event form", () => {
  const options = guestPartyLimitOptions(2, null);
  assert.deepEqual(options[0], { limit: null, label: "2 people (event's limit)" });
  assert.deepEqual(
    options.slice(1).map((o) => o.limit),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, MAX_PARTY_SIZE_LIMIT],
  );
  assert.equal(options.at(-1)?.label, "No limit");
});

test("an event with no limit doesn't offer No limit twice", () => {
  const options = guestPartyLimitOptions(MAX_PARTY_SIZE_LIMIT, null);
  assert.equal(options[0].label, "No limit (event's limit)");
  assert.ok(!options.slice(1).some((o) => o.limit === MAX_PARTY_SIZE_LIMIT));
  // A guest who already has it keeps it as a choice.
  assert.ok(guestPartyLimitOptions(MAX_PARTY_SIZE_LIMIT, MAX_PARTY_SIZE_LIMIT).some((o) => o.limit === MAX_PARTY_SIZE_LIMIT));
});

test("a limit saved before the choices stays one of them", () => {
  assert.ok(guestPartyLimitOptions(2, 12).some((o) => o.limit === 12 && o.label === "12 people"));
});

test("a guest's own limit on their row", () => {
  assert.equal(guestPartyLimitNote(null, false), null);
  assert.equal(guestPartyLimitNote(1, false), "1 person per RSVP");
  assert.equal(guestPartyLimitNote(4, false), "4 people per RSVP");
  assert.equal(guestPartyLimitNote(MAX_PARTY_SIZE_LIMIT, false), "No limit per RSVP");
});

test("a family's limit isn't on each person's row", () => {
  // Saved by an RSVP that added someone, or picked by the host.
  assert.equal(guestPartyLimitNote(4, true), null);
  assert.equal(guestPartyLimitNote(MAX_PARTY_SIZE_LIMIT, true), null);
});

test("the RSVP choices add Waitlist only for a waitlisted guest", () => {
  assert.deepEqual(hostRsvpChoices("pending"), ["yes", "maybe", "no", "pending"]);
  assert.deepEqual(hostRsvpChoices("waitlist"), ["yes", "maybe", "no", "pending", "waitlist"]);
});
