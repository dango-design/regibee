// Run with: node --test src/lib/signup-removals.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { claimsThatEmail, signupRemovalEmails } from "./signup-removals.ts";
import { missedEmailsNotice, removalNotice, type SignupClaim, type SignupItem } from "./signups.ts";

const NOW = new Date("2026-12-12T18:00:00Z");
const EVENT = { event_date: "2026-12-20", time_zone: "America/Los_Angeles", cancelled_at: null };

function item(id: string, label: string, slot_date: string | null = null): SignupItem {
  return { id, event_id: "e1", label, needed: 3, slot_date, sort_order: 0, created_at: "2026-11-01T00:00:00Z" };
}

function claim(item_id: string, guest_id: string, note: string | null = null): SignupClaim {
  return { item_id, guest_id, note, created_at: "2026-11-02T00:00:00Z" };
}

const ann = { id: "ann", name: "Ann", email: "ann@example.com" };
const ben = { id: "ben", name: "Ben", email: "ben@example.com" };
const guests = [ann, ben];

test("a guest on several removed rows gets one email that lists them all", () => {
  const sheet = { items: [item("side", "Side"), item("drinks", "Drinks")] };
  const emails = signupRemovalEmails(
    EVENT,
    sheet,
    [claim("side", "ann", "Salad"), claim("drinks", "ann"), claim("side", "ben")],
    guests,
    "host@example.com",
    NOW,
  );
  assert.deepEqual(
    emails.map((e) => [e.to.email, e.who, e.claims.map((c) => c.label)]),
    [
      ["ann@example.com", null, ["Side", "Drinks"]],
      ["ben@example.com", null, ["Side"]],
    ],
  );
});

test("nobody is emailed about a day that has passed, or an event that's over or cancelled", () => {
  const sheet = { items: [item("mon", "Dinner", "2026-12-11"), item("tue", "Dinner", "2026-12-12")] };
  const removed = [claim("mon", "ann"), claim("tue", "ben")];
  const send = (event: typeof EVENT | { event_date: string | null; time_zone: null; cancelled_at: string | null }) =>
    signupRemovalEmails(event, sheet, removed, guests, null, NOW).map((e) => e.to.id);
  // Today still counts: they may be cooking.
  assert.deepEqual(send(EVENT), ["ben"]);
  assert.deepEqual(send({ event_date: null, time_zone: null, cancelled_at: null }), ["ben"]);
  assert.deepEqual(send({ ...EVENT, event_date: "2026-12-11" }), []);
  assert.deepEqual(send({ event_date: null, time_zone: null, cancelled_at: "2026-12-10T00:00:00Z" }), []);
});

test("a guest with no address hears through their family, and the host isn't emailed", () => {
  const sheet = { items: [item("side", "Side")] };
  const mia = { id: "mia", name: "Mia", email: null, household_id: "h1" };
  const maria = { id: "maria", name: "Maria", email: "maria@example.com", household_id: "h1" };
  const family = [mia, maria, ben];
  const [email] = signupRemovalEmails(EVENT, sheet, [claim("side", "mia")], family, null, NOW);
  assert.equal(email.to.email, "maria@example.com");
  assert.deepEqual(email.who, ["Mia"]);
  assert.deepEqual(signupRemovalEmails(EVENT, sheet, [claim("side", "ben")], family, "Ben@Example.com", NOW), []);
});

test("an address Regibee stopped emailing gets nothing, and the dialog knows it", () => {
  const sheet = { items: [item("side", "Side")], claims: [claim("side", "ann"), claim("side", "ben")] };
  const stopped = [{ ...ann, email_stopped: true }, ben];
  const emails = claimsThatEmail(EVENT, sheet, stopped, null, NOW);
  assert.deepEqual(sheet.claims.map(emails), [false, true]);
});

test("the dialog says who gets an email", () => {
  const row = (guestId: string, name: string, emailed?: boolean) => ({ guestId, name, emailed });
  assert.equal(removalNotice([]), "");
  assert.equal(removalNotice([row("a", "Ann", true)]), "They'll get an email.");
  assert.equal(removalNotice([row("a", "Ann")]), "They won't get an email.");
  assert.equal(removalNotice([row("a", "Ann", true), row("b", "Ben", false)]), "Only Ann will get an email.");
  assert.equal(
    removalNotice([row("a", "Ann", true), row("b", "Ben", true), row("c", "Cy", false)]),
    "Only 2 of them will get an email.",
  );
  // One guest on two rows, one of them over: they still get an email.
  assert.equal(removalNotice([row("a", "Ann", true), row("a", "Ann", false)]), "They'll get an email.");
});

test("the host hears when emails didn't go out", () => {
  assert.equal(missedEmailsNotice(undefined), "");
  assert.equal(missedEmailsNotice(0), "");
  assert.match(missedEmailsNotice(1), /^The email about it/);
  assert.match(missedEmailsNotice(2), /^2 emails/);
});
