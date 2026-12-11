import { test } from "node:test";
import assert from "node:assert/strict";
import { guestMessages, messageOf } from "./guest-messages.ts";

const at = (day: number) => `2026-12-0${day}T12:00:00.000Z`;

test("the private note from the RSVP comes first", () => {
  const messages = guestMessages(
    [{ id: "a", rsvp_note: "See you there" }],
    [
      { guest_id: "a", body: "Public hello", rsvp_status: "yes", created_at: at(1) },
      { guest_id: "a", body: "Later comment", created_at: at(2) },
    ],
  );
  assert.deepEqual(messages.get("a"), { text: "See you there", from: "note" });
});

test("without a note, the newest message posted with an RSVP", () => {
  const messages = guestMessages(
    [{ id: "a", rsvp_note: null }],
    [
      { guest_id: "a", body: "First answer", rsvp_status: "maybe", created_at: at(1) },
      { guest_id: "a", body: "Second answer", rsvp_status: "yes", created_at: at(3) },
      { guest_id: "a", body: "A comment after", rsvp_status: null, created_at: at(4) },
    ],
  );
  assert.deepEqual(messages.get("a"), { text: "Second answer", from: "rsvp" });
});

test("without an RSVP message, the newest comment", () => {
  const messages = guestMessages(
    [{ id: "a", rsvp_note: "  " }],
    [
      { guest_id: "a", body: "Older", created_at: at(1) },
      { guest_id: "a", body: "Newer", created_at: at(2) },
    ],
  );
  assert.deepEqual(messages.get("a"), { text: "Newer", from: "comment" });
});

test("hosts' comments and other guests' comments don't count", () => {
  const messages = guestMessages(
    [
      { id: "a", rsvp_note: null },
      { id: "b", rsvp_note: null },
    ],
    [
      { guest_id: null, body: "From the host", created_at: at(1) },
      { guest_id: "b", body: "From b", created_at: at(1) },
    ],
  );
  assert.equal(messages.has("a"), false);
  assert.deepEqual(messages.get("b"), { text: "From b", from: "comment" });
});

test("a page without messages falls back to the note", () => {
  assert.deepEqual(messageOf({ rsvp_note: "Hi" }), { text: "Hi", from: "note" });
  assert.equal(messageOf({ rsvp_note: null }), null);
  assert.deepEqual(messageOf({ rsvp_note: "Hi", message: { text: "Yo", from: "rsvp" } }), { text: "Yo", from: "rsvp" });
});
