// Run with: node --test src/lib/rsvp-party.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cleanParty,
  initialParty,
  isPartyMemberId,
  partyEmailCount,
  partyEmailsLine,
  partyKids,
  partyLine,
  partyMemberId,
  partyPersonLabel,
  partyToSave,
  partyWithEmails,
  storedParty,
} from "./rsvp-party.ts";

test("a party from the form is trimmed and capped at the room there is", () => {
  assert.deepEqual(cleanParty([{ name: " Sam ", kid: true }, { name: "" }, { name: 3, kid: "yes" }], 2), [
    { name: "Sam", kid: true },
    { name: "" },
  ]);
  assert.equal(cleanParty(undefined), null);
  assert.deepEqual(cleanParty([{ name: "Sam" }], 0), []);
  assert.deepEqual(storedParty("junk"), []);
  assert.equal(partyKids([{ name: "a", kid: true }, { name: "b" }]), 1);
});

test("the form starts from the saved party, or from an RSVP's totals before names were saved", () => {
  // Saved: kept, up to the people beyond the guest.
  assert.deepEqual(initialParty({ party: [{ name: "Sam" }, { name: "Leo" }], partySize: 2, kidsCount: 0, base: 1 }), [
    { name: "Sam" },
  ]);
  // From before: plus-ones' names, and the kids taken to be the last ones.
  assert.deepEqual(initialParty({ party: null, partySize: 3, kidsCount: 1, base: 1, plusOneNames: ["Sam"] }), [
    { name: "Sam" },
    { name: "", kid: true },
  ]);
  // A family of two going, bringing one more.
  assert.deepEqual(initialParty({ party: undefined, partySize: 3, kidsCount: 0, base: 2 }), [{ name: "" }]);
});

test("the people brought read naturally", () => {
  assert.equal(partyLine([{ name: "Sam Ortiz" }, { name: "Leo" }, { name: "" }]), "With Sam Ortiz, Leo and 1 more");
  assert.equal(partyLine([{ name: "Sam" }]), "With Sam");
  assert.equal(partyLine([{ name: "" }]), "");
  assert.equal(partyPersonLabel({ name: "" }, 0, 1), "Guest 2");
  assert.equal(partyPersonLabel({ name: "Leo" }, 1, 2), "Leo");
});

test("each person brought can have their own address, kept apart from the saved party", () => {
  const party = cleanParty([{ name: "Sam", email: " Sam@Example.com " }, { name: "Leo", email: "" }, { name: "Ana", email: 5 }]);
  assert.deepEqual(party, [{ name: "Sam", email: "sam@example.com" }, { name: "Leo" }, { name: "Ana" }]);
  // event_guests.party never holds an address.
  assert.deepEqual(partyToSave(party!), [{ name: "Sam" }, { name: "Leo" }, { name: "Ana" }]);
  assert.equal(partyEmailCount(party!), 1);
});

test("addresses match the party by place, and only people brought", () => {
  assert.equal(partyMemberId(0), "p0");
  assert.equal(isPartyMemberId("p12"), true);
  assert.equal(isPartyMemberId("m1"), false);
  const rows = [
    { member_id: "p1", email: "leo@example.com" },
    { member_id: "m1", email: "luis@example.com" },
    { member_id: "p5", email: "gone@example.com" },
  ];
  assert.deepEqual(partyWithEmails([{ name: "Sam", email: "old@example.com" }, { name: "" }], rows), [
    { name: "Sam" },
    { name: "", email: "leo@example.com" },
  ]);
  assert.equal(
    partyEmailsLine([{ name: "Sam", email: "sam@example.com" }, { name: "" }, { name: "", email: "x@example.com" }]),
    "Sam: sam@example.com · Guest 4: x@example.com",
  );
  assert.equal(partyEmailsLine([{ name: "Sam" }]), "");
});
