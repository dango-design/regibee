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
import type { RsvpChange } from "./rsvp-changes.ts";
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

const hostChange = (over: Partial<RsvpChange> = {}): RsvpChange => ({
  at: "2027-01-06T10:00:00Z",
  from: "yes",
  fromAt: "2027-01-05T10:00:00Z",
  to: "no",
  you: true,
  by: null,
  ...over,
});

test("an answer a host set says so, in place of Replied", () => {
  const guest = { ...tableGuest("Maria", { rsvp_status: "no", responded_at: "2027-01-06T10:00:00Z" }), rsvp_changes: [hostChange()] };
  assert.equal(replyLine(guest, [], { day }).text, "Changed by you 2027-01-06");
  // The family's one "Replied" line would claim it for the guests.
  const family = [person("a", { responded_at: guest.responded_at }), person("b", { ...guest, id: "b" })];
  assert.equal(familyRepliedAt(family, day), null);
});

test("the timeline is newest first, and keeps the guest's reply under the host's change", () => {
  const guest = { rsvp_status: "no", invited_at: null, responded_at: "2027-01-06T10:00:00Z", rsvp_changes: [hostChange()] };
  assert.deepEqual(
    detailTimeline(guest, [], LABELS).map((s) => [s.label, s.kind]),
    [["You changed RSVP to Can't go", "host"], ["Replied Going", "reply"]],
  );
});

test("an email takes the place of the guest's date for it, and a text invitation keeps its own", () => {
  const email = { type: "send" as const, id: "s1", label: "Invitation sent", at: "2027-01-01T10:00:20Z", result: "sent" as const, reminder: false };
  const guest = { rsvp_status: "pending", invited_at: "2027-01-01T10:00:00Z", email_delivered_at: "2027-01-01T10:00:05Z" };
  const steps = detailTimeline(guest, [], LABELS, [email]);
  // The send is marked sent after its first emails arrive, and still comes before they do.
  assert.deepEqual(steps.map((s) => [s.label, s.email?.id ?? null]), [["Delivered", null], ["Invitation sent", "s1"]]);
  assert.deepEqual(
    detailTimeline({ ...guest, invited_at: "2027-01-03T10:00:00Z", email_delivered_at: null }, [], LABELS, [email]).map((s) => s.email?.id ?? null),
    [null, "s1"],
  );
});

test("an email says how it went, in place of a step of its own", () => {
  const email = (id: string, at: string, result: "delivered" | "opened" | "bounced") =>
    ({ type: "send" as const, id, label: id, at, result, reminder: id === "reminder" });
  const guest = {
    rsvp_status: "pending",
    invited_at: "2027-01-01T10:00:00Z",
    reminded_at: "2027-01-05T10:00:00Z",
    email_delivered_at: "2027-01-01T10:00:05Z",
    email_opened_at: "2027-01-02T09:00:00Z",
  };
  const lines = (g: object, emails: ReturnType<typeof email>[]) =>
    detailTimeline({ ...guest, ...g }, [], LABELS, emails).map((s) => [s.label, s.icon, s.result?.text ?? null, s.result?.at ?? null]);
  assert.deepEqual(lines({}, [email("invite", "2027-01-01T10:00:00Z", "opened"), email("reminder", "2027-01-05T10:00:00Z", "delivered")]), [
    ["reminder", "reminder", "Delivered", null],
    ["invite", "email", "May have opened", "2027-01-02T09:00:00Z"],
  ]);
  // Two opened: the one date could be either's.
  assert.deepEqual(
    lines({}, [email("invite", "2027-01-01T10:00:00Z", "opened"), email("reminder", "2027-01-05T10:00:00Z", "opened")]).map((l) => l[3]),
    [null, null],
  );
  // A bounce shows on the email that bounced, or on its own when that isn't known.
  const bounced = { email_delivered_at: null, email_opened_at: null, reminded_at: null, email_bounced_at: "2027-01-01T10:01:00Z" };
  assert.deepEqual(lines(bounced, [email("invite", "2027-01-01T10:00:00Z", "bounced")]).map((l) => l[0]), ["invite"]);
  assert.deepEqual(lines(bounced, [email("invite", "2027-01-01T10:00:00Z", "delivered")]).map((l) => l[0]), ["Email bounced", "invite"]);
});

test("the timeline names the guest who replied", () => {
  const guest = { name: "Maria Garcia", rsvp_status: "yes", invited_at: null, responded_at: "2027-01-05T10:00:00Z" };
  assert.equal(detailTimeline(guest, [], LABELS)[0].label, "Maria replied Going");
  assert.equal(detailTimeline({ ...guest, name: "Maria's guest", unnamed: true }, [], LABELS)[0].label, "Replied Going");
});

test("someone with no address says whose emails reach them", () => {
  const maria = tableGuest("Maria Garcia", { household_id: "h", email: "m@example.com", phone: "5035550100" });
  const sofia = tableGuest("Sofia Garcia", { household_id: "h" });
  assert.deepEqual(contactParts(maria, [maria, sofia]), ["m@example.com", "(503) 555-0100"]);
  assert.deepEqual(contactParts(sofia, [maria, sofia]), ["Emails go to Maria"]);
  assert.deepEqual(contactParts(tableGuest("Priya", { email_hidden: true }), []), ["Private email"]);
  assert.deepEqual(contactParts(tableGuest("Priya"), []), []);
});

test("the timeline has the guest's gifts among the steps", () => {
  const guest = { rsvp_status: "yes", invited_at: "2027-01-01T10:00:00Z", responded_at: "2027-01-05T10:00:00Z" };
  const gift = { id: "g", title: "Blanket", kind: "item" as const, quantity: 1, amount: null, reserved: true, at: "2027-01-03T10:00:00Z" };
  assert.deepEqual(
    detailTimeline(guest, [gift], LABELS).map((s) => [s.label, s.kind]),
    [["Replied Going", "reply"], ["Reserved a gift", "gift"], ["Invitation sent", null]],
  );
  assert.equal(detailTimeline({ ...guest, added_by_guest: true }, [], LABELS)[0].label, "RSVPed Going from the event link");
});
