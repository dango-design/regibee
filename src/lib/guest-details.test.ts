// Run with: node --test src/lib/guest-details.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  answerCounts,
  contactParts,
  detailTimeline,
  familyDetails,
  familyRepliedAt,
  replyLine,
  type DetailPerson,
} from "./guest-details.ts";
import type { TableGuest } from "./guest-table.ts";
import type { RsvpQuestion } from "./rsvp-questions.ts";

const questions = [
  { id: "meal", label: "Meal", type: "one", per: "person", options: ["Fish", "Pasta"], kind: "meal" },
  { id: "parking", label: "Parking", type: "text", per: "party", kind: "text" },
] as unknown as RsvpQuestion[];

const person = (id: string, over: Partial<DetailPerson> = {}): DetailPerson => ({
  id,
  name: id,
  rsvp_status: "yes",
  rsvp_note: null,
  responded_at: "2027-01-05T19:42:00Z",
  ...over,
});

test("an answer the whole family gave once goes to the family, the rest to each person", () => {
  const people = [
    person("Maria", { answers: { meal: ["Pasta"], parking: "One car" }, rsvp_note: "We'll be late" }),
    person("Luis", { answers: { meal: ["Fish"], parking: "One car" } }),
    person("Mateo", { rsvp_status: "no", answers: { meal: ["Fish"] } }),
  ];
  const details = familyDetails(people, questions, { Maria: ["Fruit salad"] });
  assert.deepEqual(details.shared.facts, [
    { label: "Parking", value: "One car" },
    { label: "Signed up for", value: "Fruit salad" },
  ]);
  assert.equal(details.shared.message?.text, "We'll be late");
  assert.equal(details.shared.messageBy, "Maria");
  assert.deepEqual(details.own.get("Maria"), { facts: [{ label: "Meal", value: "Pasta" }], message: null });
  assert.deepEqual(details.own.get("Luis")?.facts, [{ label: "Meal", value: "Fish" }]);
  // Someone who can't go has no answers.
  assert.deepEqual(details.own.get("Mateo")?.facts, []);
});

test("answers the family gave differently stay on each person", () => {
  const people = [
    person("Jin", { answers: { parking: "Yes" }, rsvp_note: "Can't wait" }),
    person("Sue", { answers: { parking: "No" }, rsvp_note: "Might have to work" }),
  ];
  const details = familyDetails(people, questions, { Jin: ["Chips"], Sue: ["Salsa"] });
  assert.deepEqual(details.shared.facts, []);
  assert.equal(details.shared.message, null);
  assert.deepEqual(details.own.get("Jin"), {
    facts: [{ label: "Parking", value: "Yes" }, { label: "Signed up for", value: "Chips" }],
    message: { text: "Can't wait", from: "note" },
  });
});

test("a guest on their own keeps everything", () => {
  const details = familyDetails([person("Priya", { answers: { parking: "No" }, rsvp_note: "Maybe" })], questions, { Priya: ["Cups"] });
  assert.deepEqual(details.shared.facts, []);
  assert.deepEqual(details.own.get("Priya")?.facts.map((f) => f.label), ["Parking", "Signed up for"]);
  assert.equal(details.own.get("Priya")?.message?.text, "Maybe");
});

test("the family's reply date shows once only when everyone replied the same day", () => {
  const day = (iso: string) => iso.slice(0, 10);
  assert.equal(familyRepliedAt([person("a"), person("b")], day), "2027-01-05T19:42:00Z");
  assert.equal(familyRepliedAt([person("a"), person("b", { responded_at: "2027-01-08T10:00:00Z" })], day), null);
  assert.equal(familyRepliedAt([person("a"), person("b", { rsvp_status: "pending", responded_at: null })], day), null);
  assert.equal(familyRepliedAt([person("a")], day), null);
});

const LABELS = { yes: "Going", maybe: "Maybe", no: "Can't go", pending: "No reply", waitlist: "Waitlist" };
const day = (iso: string) => iso.slice(0, 10);

const tableGuest = (id: string, over: Partial<TableGuest> = {}): TableGuest =>
  ({
    id,
    name: id,
    email: null,
    rsvp_status: "pending",
    party_size: 1,
    kids_count: 0,
    invited_at: null,
    reminded_at: null,
    ...over,
  }) as TableGuest;

test("a family's answers are counted in the guest list's order", () => {
  const people = ["pending", "yes", "no", "yes"].map((rsvp_status) => ({ rsvp_status }));
  assert.equal(answerCounts(people, LABELS), "2 going · 1 can't go · 1 no reply");
});

test("the reply line says when they replied, or how far they got", () => {
  const at = "2027-01-05T19:42:00Z";
  const line = (over: Partial<TableGuest>) => replyLine(tableGuest("Maria", over), [], { day, shortDay: () => "Jan 5" });
  assert.deepEqual(line({ rsvp_status: "yes", responded_at: at }), { text: "Replied 2027-01-05", error: false });
  assert.deepEqual(line({}), { text: "Not invited yet", error: false });
  assert.deepEqual(line({ email: "m@example.com", invited_at: at, first_opened_at: at }), { text: "Viewed invite", error: false });
  assert.deepEqual(line({ email: "m@example.com", invited_at: at, email_bounced_at: at }), { text: "Email bounced", error: true });
  assert.deepEqual(line({ save_the_date_at: at }), { text: "Save the date Jan 5", error: false });
});

test("someone with no address says whose emails reach them", () => {
  const maria = tableGuest("Maria Garcia", { household_id: "h", email: "m@example.com", phone: "5035550100" });
  const sofia = tableGuest("Sofia Garcia", { household_id: "h" });
  assert.deepEqual(contactParts(maria, [maria, sofia]), ["m@example.com", "(503) 555-0100"]);
  assert.deepEqual(contactParts(sofia, [maria, sofia]), ["Emails go to Maria"]);
  assert.deepEqual(contactParts(tableGuest("Priya", { email_hidden: true }), []), ["Private email"]);
  assert.deepEqual(contactParts(tableGuest("Priya"), []), []);
});

test("the timeline has the guest's gifts among the steps, oldest first", () => {
  const guest = { rsvp_status: "yes", invited_at: "2027-01-01T10:00:00Z", responded_at: "2027-01-05T10:00:00Z" };
  const gift = { id: "g", title: "Blanket", kind: "item" as const, quantity: 1, amount: null, reserved: true, at: "2027-01-03T10:00:00Z" };
  assert.deepEqual(
    detailTimeline(guest, [gift], LABELS).map((s) => [s.label, s.kind]),
    [["Invitation sent", null], ["Reserved a gift", "gift"], ["Replied Going", "reply"]],
  );
  assert.equal(detailTimeline({ ...guest, added_by_guest: true }, [], LABELS)[0].label, "RSVPed Going from the event link");
});
