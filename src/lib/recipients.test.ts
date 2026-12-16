import { test } from "node:test";
import assert from "node:assert/strict";
import { namesOf, recipientsLine, sendOutcome, sendRecipients } from "./recipients.ts";

test("names a few people, then counts the rest", () => {
  assert.equal(recipientsLine(["Maria"]), "Maria");
  assert.equal(recipientsLine(["Maria", "Luis"]), "Maria and Luis");
  assert.equal(recipientsLine(["Maria", "Luis", "Boq", "Oz"]), "Maria, Luis, Boq and Oz");
  assert.equal(recipientsLine(["Maria", "Luis", "Boq", "Oz", "Dee"]), "Maria, Luis, Boq and 2 others");
});

test("counts people who aren't on the list any more", () => {
  assert.equal(recipientsLine([], 4), "4 guests");
  assert.equal(recipientsLine(["Maria"], 2), "Maria and 1 other");
  assert.equal(recipientsLine([], 0), "Nobody");
});

test("finds names in the guest list's order", () => {
  const guests = [{ id: "a", name: "Maria" }, { id: "b", name: "Luis" }, { id: "c", name: "Boq" }];
  assert.deepEqual(namesOf(guests, ["c", "a", "gone"]), ["Maria", "Boq"]);
});

const send = { id: "s", kind: "invitation", status: "sent", guestIds: ["a", "b", "c"], sendAt: null, sentAt: "2026-03-01T00:00:00Z", automatic: false };
const guest = (id: string, name: string, more: object = {}) =>
  ({ id, name, email: `${id}@example.com`, rsvp_status: "pending", invited_at: null, reminded_at: null, responded_at: null, ...more }) as unknown as Parameters<
    typeof sendRecipients
  >[1][number];

test("says how a send went for each guest it was for", () => {
  const guests = [guest("a", "Maria", { household_id: "f" }), guest("b", "Sofia", { household_id: "f", email: null }), guest("c", "Boq"), guest("d", "Oz")];
  assert.deepEqual(
    sendRecipients({ ...send, results: { a: "opened", b: "sent" } }, guests).map((r) => [r.name, r.result]),
    [["Maria", "May have opened"], ["Sofia", "May have opened via Maria"], ["Boq", "Skipped"]],
  );
  // Not sent yet: just who it's for.
  assert.deepEqual(
    sendRecipients({ ...send, status: "scheduled" }, guests).map((r) => [r.name, r.result]),
    [["Maria", null], ["Sofia", null], ["Boq", null]],
  );
});

test("sums up how a send went", () => {
  assert.equal(sendOutcome({ sentCount: 1, delivered: 1, opened: 1, bounced: 0 }), "May have opened");
  assert.equal(sendOutcome({ sentCount: 4, delivered: 4, opened: 3, bounced: 0 }), "3 of 4 may have opened");
  assert.equal(sendOutcome({ sentCount: 4, delivered: 3, opened: 0, bounced: 1 }), "3 of 4 delivered · 1 bounced");
});
