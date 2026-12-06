// Run with: node --test src/lib/rsvp-party.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanParty, initialParty, partyKids, partyLine, partyPersonLabel, storedParty } from "./rsvp-party.ts";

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
