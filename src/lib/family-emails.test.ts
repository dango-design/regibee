// Run with: node --test src/lib/family-emails.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addressCount,
  familyProgress,
  fitAddresses,
  freshCopies,
  groupEmailRows,
  hostMembers,
  memberEmailProblem,
  partyEmailProblem,
  memberEmailState,
  memberEmailsCell,
  memberEmailsLine,
  membersForHost,
  membersWithEmails,
  moreEmailsLabel,
  withoutFamilyEmail,
  type FamilyEmailRow,
} from "./family-emails.ts";
import type { HouseholdMember } from "./households.ts";

const row = (extra: Partial<FamilyEmailRow> = {}): FamilyEmailRow => ({
  id: "c1",
  guest_id: "g1",
  member_id: "m2",
  email: "luis@example.com",
  email_delivered_at: null,
  email_bounced_at: null,
  email_opened_at: null,
  email_bounces: 0,
  ...extra,
});

const people: HouseholdMember[] = [
  { id: "m1", name: "Maria" },
  { id: "m2", name: "Luis", email: "luis@example.com" },
  { id: "m3", name: "Sofia", kid: true, email: "sofia@example.com" },
];

test("checks each person's address", () => {
  assert.equal(memberEmailProblem(people, "maria@example.com"), null);
  assert.equal(memberEmailProblem([{ id: "m1", name: "Maria" }], null), null);
  assert.match(String(memberEmailProblem(people, null)), /family's email first/);
  assert.match(
    String(memberEmailProblem([{ id: "m1", name: "Maria", email: "not an email" }], "a@example.com")),
    /Maria's email doesn't look right/,
  );
  assert.match(
    String(memberEmailProblem([...people, { id: "m4", name: "Ana", email: "luis@example.com" }], "maria@example.com")),
    /Luis and Ana have the same email/,
  );
  assert.match(
    String(memberEmailProblem(people, "maria@example.com", new Set(["sofia@example.com"]))),
    /Sofia's email is already on the guest list/,
  );
  assert.match(
    String(memberEmailProblem(people, "maria@example.com", new Set(["sofia@example.com"]), "in this group")),
    /already in this group/,
  );
});

test("a person whose address is the family's needs no copy", () => {
  assert.deepEqual(withoutFamilyEmail(people, "Luis@Example.com"), [
    { id: "m1", name: "Maria" },
    { id: "m2", name: "Luis" },
    { id: "m3", name: "Sofia", kid: true, email: "sofia@example.com" },
  ]);
  assert.deepEqual(withoutFamilyEmail(people, null), people);
});

test("each address counts, and a family is sent whole or not at all", () => {
  const guests = [{ id: "a" }, { id: "b", copies: [{}, {}] }, { id: "c" }];
  assert.equal(addressCount(guests), 5);
  assert.deepEqual(
    fitAddresses(guests, 3).map((g) => g.id),
    ["a"],
  );
  assert.deepEqual(
    fitAddresses(guests, 4).map((g) => g.id),
    ["a", "b"],
  );
  assert.deepEqual(fitAddresses(guests, 0), []);
});

test("says how a person's address is doing", () => {
  const event = { retry_bounced_emails: false };
  assert.equal(memberEmailState(row(), event), null);
  assert.equal(memberEmailState(row({ email_delivered_at: "2026-12-01T10:00:00Z" }), event), "delivered");
  assert.equal(memberEmailState(row({ email_delivered_at: "x", email_opened_at: "2026-12-01T11:00:00Z" }), event), "opened");
  assert.equal(memberEmailState(row({ email_bounced_at: "x", email_bounces: 1 }), event), "bounced");
  assert.equal(memberEmailState(row({ email_bounced_at: "x", email_bounces: 2 }), event), "stopped");
  assert.equal(memberEmailState(row({ email_bounced_at: "x", email_bounces: 2 }), { retry_bounced_emails: true }), "bounced");
});

test("the host's page gets each person's address, and reads it back", () => {
  const saved = [
    { id: "m1", name: "Maria" },
    { id: "m2", name: "Luis" },
  ];
  const members = membersForHost(saved, [row({ email_delivered_at: "x" })], {});
  assert.deepEqual(members, [
    { id: "m1", name: "Maria" },
    { id: "m2", name: "Luis", email: "luis@example.com", email_state: "delivered" },
  ]);
  assert.deepEqual(hostMembers(members), members);
  assert.deepEqual(hostMembers([{ id: "m1", name: "Maria", email: "  ", email_state: "made up" }]), [{ id: "m1", name: "Maria" }]);
});

test("the family's row is as far as any address got", () => {
  const guest = { email_delivered_at: null, email_opened_at: null, email_bounced_at: "2026-12-01T09:00:00Z" };
  assert.deepEqual(
    familyProgress(guest, [
      row({ email_delivered_at: "2026-12-01T10:00:00Z", email_opened_at: "2026-12-01T12:00:00Z" }),
      row({ email_delivered_at: "2026-12-01T09:30:00Z" }),
    ]),
    {
      email_delivered_at: "2026-12-01T09:30:00Z",
      email_opened_at: "2026-12-01T12:00:00Z",
      // The family's own address bounced: the host fixes that one.
      email_bounced_at: "2026-12-01T09:00:00Z",
    },
  );
  assert.equal(familyProgress(guest, []), guest);
});

test("lists the addresses for the CSV and the guest's row", () => {
  assert.equal(memberEmailsCell(people), "Luis <luis@example.com>; Sofia <sofia@example.com>");
  assert.equal(moreEmailsLabel(people), "+2 emails");
  assert.equal(moreEmailsLabel(people.slice(0, 2)), "+1 email");
  assert.equal(moreEmailsLabel([]), "");
});

test("lists each person's address on one line, for a group's page", () => {
  assert.equal(memberEmailsLine(people), "Luis: luis@example.com · Sofia: sofia@example.com");
  assert.equal(memberEmailsLine([{ id: "m1", name: "Maria Garcia", email: "maria@example.com" }]), "Maria: maria@example.com");
  assert.equal(memberEmailsLine([{ id: "m1", name: "Maria" }]), "");
});

test("copies one address per person, and none someone on the event has", () => {
  const taken = new Set(["ann@example.com"]);
  const filled = new Set(["g2:m1"]);
  const fresh = freshCopies(
    [
      { guest_id: "g1", member_id: "m2", email: "luis@example.com" },
      // Another guest on the event has it.
      { guest_id: "g1", member_id: "m3", email: "ann@example.com" },
      // This person already has one there.
      { guest_id: "g2", member_id: "m1", email: "maria@example.com" },
      // A second candidate for the same person: the first one wins.
      { guest_id: "g1", member_id: "m2", email: "luis.old@example.com" },
      // A second person with the same address: the first one wins.
      { guest_id: "g3", member_id: "m1", email: "luis@example.com" },
      { guest_id: "g3", member_id: "m2", email: "sofia@example.com" },
    ],
    taken,
    filled,
  );
  assert.deepEqual(fresh, [
    { guest_id: "g1", member_id: "m2", email: "luis@example.com" },
    { guest_id: "g3", member_id: "m2", email: "sofia@example.com" },
  ]);
  assert.ok(taken.has("sofia@example.com"));
  assert.ok(filled.has("g3:m2"));
});

test("keeps a family's addresses when it goes into a group", () => {
  const taken = new Set(["ann@example.com"]);
  const rows = groupEmailRows(
    [
      {
        groupMemberId: "gm1",
        familyEmail: "maria@example.com",
        // As the host's page has them, with how each address is doing.
        members: [
          { id: "m1", name: "Maria", email: "maria@example.com" },
          { id: "m2", name: "Luis", email: "Luis@Example.com", email_state: "delivered", going: true },
          { id: "m3", name: "Sofia", kid: true },
        ],
      },
      // Someone on their own has no people.
      { groupMemberId: "gm2", familyEmail: "ann@example.com", members: undefined },
      {
        groupMemberId: "gm3",
        familyEmail: "lees@example.com",
        members: [
          // Already in the group as someone else.
          { id: "m1", name: "Ann", email: "ann@example.com" },
          // An earlier family's person has it.
          { id: "m2", name: "Lu", email: "luis@example.com" },
          { id: "m3", name: "Kim", email: "kim@example.com" },
        ],
      },
    ],
    taken,
  );
  // Maria's is the family's address, so she gets everything already.
  assert.deepEqual(rows, [
    { group_member_id: "gm1", member_id: "m2", email: "luis@example.com" },
    { group_member_id: "gm3", member_id: "m3", email: "kim@example.com" },
  ]);
});

test("shows a group's family with each person's address, and nobody's answer", () => {
  assert.deepEqual(
    membersWithEmails(
      [
        { id: "m1", name: "Maria", going: true },
        { id: "m2", name: "Luis", email: "stale@example.com" },
        { id: "m3", name: "Sofia", kid: true },
      ],
      [{ member_id: "m2", email: "luis@example.com" }],
    ),
    [
      { id: "m1", name: "Maria" },
      { id: "m2", name: "Luis", email: "luis@example.com" },
      { id: "m3", name: "Sofia", kid: true },
    ],
  );
  assert.deepEqual(membersWithEmails(null, []), []);
});

test("checks the addresses a guest gives the people they bring", () => {
  assert.equal(partyEmailProblem([{ name: "Sam" }, { name: "", email: "leo@example.com" }], "maya@example.com"), null);
  assert.equal(partyEmailProblem([{ name: "Sam", email: "sam@" }], null), "Sam's email doesn't look right.");
  assert.equal(
    partyEmailProblem([{ name: "", email: "maya@example.com" }], "Maya@Example.com"),
    "Guest 2's email is the same as yours. Leave it empty: you'll get everything.",
  );
  assert.equal(
    partyEmailProblem([{ name: "Sam", email: "a@example.com" }, { name: "Leo", email: "a@example.com" }], null, 2),
    "Sam and Leo have the same email.",
  );
});

test("the +N emails label counts the people brought too", () => {
  assert.equal(moreEmailsLabel([], 0), "");
  assert.equal(moreEmailsLabel([], 1), "+1 email");
  assert.equal(moreEmailsLabel([{ id: "m1", name: "Luis", email: "luis@example.com" }], 1), "+2 emails");
});
