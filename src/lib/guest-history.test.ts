// Run with: node --test src/lib/guest-history.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  accountsToCheck,
  guestHistories,
  historyAnswer,
  historyDetail,
  type HistoryEvent,
  type HistoryGuestRow,
} from "./guest-history.ts";

const HOST = "host-id";
const GLINDA = "glinda-id";
const OZ = "oz-id";
const today = "2026-12-13";

const events: HistoryEvent[] = [
  { id: "thanksgiving", title: "Thanksgiving", event_date: "2025-11-27" },
  { id: "housewarming", title: "Housewarming", event_date: "2026-03-07" },
  { id: "new-year", title: "New Year's Eve", event_date: "2026-12-31" },
];

function row(over: Partial<HistoryGuestRow> & { event_id: string }): HistoryGuestRow {
  return { email: null, profile_id: null, rsvp_status: "yes", invited_at: "2025-11-01T10:00:00Z", ...over };
}

const viewer = (...mutual: string[]) => ({ id: HOST, mutualIds: new Set(mutual), today });
const guest = (over: { email?: string | null; profile_id?: string | null }) => ({
  id: "g1",
  email: null,
  profile_id: null,
  ...over,
});
const titles = (
  who: ReturnType<typeof guest>,
  rows: HistoryGuestRow[],
  as: ReturnType<typeof viewer> = viewer(),
  from: HistoryEvent[] = events,
) => guestHistories([who], from, rows, as).get("g1")?.map((e) => `${e.title}: ${e.answer}`);

test("a guest is matched by email in any case, upcoming events first", () => {
  assert.deepEqual(
    titles(guest({ email: "nessa@example.com" }), [
      row({ event_id: "thanksgiving", email: "Nessa@Example.com " }),
      row({ event_id: "housewarming", email: "nessa@example.com", rsvp_status: "no" }),
      row({ event_id: "new-year", email: "nessa@example.com", rsvp_status: "maybe" }),
      row({ event_id: "new-year", email: "someone@example.com" }),
    ]),
    ["New Year's Eve: Maybe", "Housewarming: Couldn't go", "Thanksgiving: Went"],
  );
});

test("a guest is matched by their account, even when the host can't see their email", () => {
  assert.deepEqual(
    titles(guest({ email: "oz@example.com", profile_id: OZ }), [
      row({ event_id: "thanksgiving", email: "oz@example.com", profile_id: OZ }),
      row({ event_id: "housewarming", email: "glinda@example.com", profile_id: GLINDA }),
    ]),
    ["Thanksgiving: Went"],
  );
});

test("guests with no email and no account match nobody, whatever their name", () => {
  const named = { ...guest({}), name: "Nessa" };
  const rows = [{ ...row({ event_id: "thanksgiving" }), name: "Nessa" }, row({ event_id: "housewarming", email: "" })];
  assert.equal(guestHistories([named], events, rows, viewer()).size, 0);
});

test("a private email is never matched to a guest the host typed in", () => {
  const typed = row({ event_id: "thanksgiving", email: "oz@example.com" });
  const followed = { email: "oz@example.com", profile_id: OZ };
  // Opening the followed guest doesn't point at the typed-in one…
  assert.equal(titles(guest(followed), [typed]), undefined);
  // …and opening the typed-in one doesn't point at the followed guest.
  assert.equal(titles(guest({ email: "oz@example.com" }), [row({ event_id: "thanksgiving", ...followed })]), undefined);
  // Once they follow each other, the host sees the address on both.
  assert.deepEqual(titles(guest(followed), [typed], viewer(OZ)), ["Thanksgiving: Went"]);
  assert.deepEqual(titles(guest({ email: "oz@example.com" }), [row({ event_id: "thanksgiving", ...followed })], viewer(OZ)), [
    "Thanksgiving: Went",
  ]);
});

test("a typed-in guest isn't linked through an account to a guest with a private email", () => {
  // The typed-in row and the followed row are on two other events. Opening
  // the followed guest shows only the event matched by account.
  assert.deepEqual(
    titles(guest({ email: "oz@example.com", profile_id: OZ }), [
      row({ event_id: "thanksgiving", email: "oz@example.com", profile_id: OZ }),
      row({ event_id: "housewarming", email: "oz@example.com" }),
    ]),
    ["Thanksgiving: Went"],
  );
});

test("a row from an event the viewer doesn't host is dropped", () => {
  const rows = [
    row({ event_id: "someone-elses-party", email: "nessa@example.com" }),
    row({ event_id: "someone-elses-party", profile_id: GLINDA }),
  ];
  assert.equal(titles(guest({ email: "nessa@example.com", profile_id: GLINDA }), rows, viewer(GLINDA)), undefined);
});

test("requests to join and people who were never invited don't count", () => {
  const email = "nessa@example.com";
  for (const status of ["requested", "declined"]) {
    assert.equal(titles(guest({ email }), [row({ event_id: "thanksgiving", email, rsvp_status: status })]), undefined);
  }
  const waiting = row({ event_id: "thanksgiving", email, rsvp_status: "pending", invited_at: null });
  assert.equal(titles(guest({ email }), [waiting]), undefined);
  assert.deepEqual(titles(guest({ email }), [{ ...waiting, invited_at: "2025-11-01T10:00:00Z" }]), ["Thanksgiving: No reply"]);
  assert.deepEqual(titles(guest({ email }), [{ ...waiting, first_opened_at: "2025-11-01T10:00:00Z" }]), [
    "Thanksgiving: No reply",
  ]);
  // Someone who answered from the plain link was never sent an invitation, but they're a guest.
  assert.deepEqual(titles(guest({ email }), [row({ event_id: "thanksgiving", email, invited_at: null })]), ["Thanksgiving: Went"]);
});

test("an event shows once, with the answer on the row linked to the account", () => {
  assert.deepEqual(
    titles(
      guest({ email: "glinda@example.com", profile_id: GLINDA }),
      [
        row({ event_id: "thanksgiving", email: "glinda@example.com", rsvp_status: "no" }),
        row({ event_id: "thanksgiving", email: "old@example.com", profile_id: GLINDA }),
      ],
      viewer(GLINDA),
    ),
    ["Thanksgiving: Went"],
  );
});

test("nothing about the account or the address is in an entry", () => {
  const rows = [row({ event_id: "thanksgiving", email: "oz@example.com", profile_id: OZ })];
  const [entry] = guestHistories([guest({ email: "oz@example.com", profile_id: OZ })], events, rows, viewer()).get("g1")!;
  assert.deepEqual(entry, { eventId: "thanksgiving", title: "Thanksgiving", eventDate: "2025-11-27", answer: "Went" });
});

test("only accounts that share an address with a guest need their follows checked", () => {
  assert.deepEqual(
    accountsToCheck(
      [{ email: "oz@example.com" }, { email: null }],
      [
        { email: "Oz@example.com", profile_id: OZ },
        { email: "glinda@example.com", profile_id: GLINDA },
        { email: null, profile_id: "gone-id" },
        { email: "oz@example.com", profile_id: null },
      ],
    ),
    [OZ],
  );
});

test("the answer reads as past once the day is over, and cancelled when the event was", () => {
  const on = (event_date: string | null) => ({ event_date });
  assert.equal(historyAnswer("yes", on("2026-12-12"), today), "Went");
  assert.equal(historyAnswer("yes", on(today), today), "Going");
  assert.equal(historyAnswer("yes", on(null), today), "Going");
  assert.equal(historyAnswer("no", on("2026-12-31"), today), "Can't go");
  assert.equal(historyAnswer("maybe", on("2026-12-12"), today), "Said maybe");
  assert.equal(historyAnswer("pending", on("2026-12-31"), today), "No reply");
  assert.equal(historyAnswer("yes", { event_date: "2026-12-12", cancelled_at: "2026-12-01T10:00:00Z" }, today), "Cancelled");
});

test("the detail has the month and year, when there's a date", () => {
  assert.equal(historyDetail({ eventDate: "2025-11-01", answer: "Went" }), "Nov 2025 · Went");
  assert.equal(historyDetail({ eventDate: null, answer: "Going" }), "Going");
});
