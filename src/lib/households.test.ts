// Run with: node --test src/lib/households.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  byHousehold,
  familiesTogether,
  familyLimit,
  familyOf,
  greetingName,
  householdKey,
  householdName,
  defaultHouseholdName,
  cleanHouseholdName,
  cleanPersonName,
  inFamilyOrder,
  familyPositions,
  inFamily,
  isHousehold,
  parseHouseholdName,
  planCombine,
  reachFamilies,
  reachGreeting,
  reachedIds,
  roomToAdd,
  sendRsvpLabel,
  storedMembers,
  unnamedGuestName,
} from "./households.ts";

test("reads several people out of one name", () => {
  assert.deepEqual(parseHouseholdName("Maria & Luis Garcia"), ["Maria Garcia", "Luis Garcia"]);
  assert.deepEqual(parseHouseholdName("Maria and Luis Garcia"), ["Maria Garcia", "Luis Garcia"]);
  assert.deepEqual(parseHouseholdName("Ana, Tom & Sam Lee"), ["Ana Lee", "Tom Lee", "Sam Lee"]);
  assert.deepEqual(parseHouseholdName("Maria Garcia & Ana Ruiz"), ["Maria Garcia", "Ana Ruiz"]);
  assert.deepEqual(parseHouseholdName("Mom & Dad"), ["Mom", "Dad"]);
  assert.deepEqual(parseHouseholdName("Sam + Jo"), ["Sam", "Jo"]);
});

test("a single name is not a household", () => {
  assert.deepEqual(parseHouseholdName("The Garcias"), []);
  assert.deepEqual(parseHouseholdName("Alexander Anderson"), []);
  assert.deepEqual(parseHouseholdName("Sandra"), []);
  assert.deepEqual(parseHouseholdName("Maria &"), []);
});

test("names a household from its people", () => {
  assert.equal(householdName([{ name: "Maria Garcia" }, { name: "Luis Garcia" }]), "Maria & Luis");
  assert.equal(householdName([{ name: "Maria Garcia" }, { name: "Ana Ruiz" }]), "Maria & Ana");
  assert.equal(
    householdName([{ name: "Maria Garcia" }, { name: "Luis Garcia" }, { name: "Sofia Garcia" }]),
    "Maria Garcia & family",
  );
  assert.equal(householdName([{ name: "Mom" }, { name: "Dad" }]), "Mom & Dad");
  assert.equal(householdName([{ name: "Sam" }]), "Sam");
});

test("a family the host named keeps its name", () => {
  const family = [
    { name: "Maria Garcia", household_name: "The Garcias" },
    { name: "Luis Garcia", household_name: "The Garcias" },
  ];
  assert.equal(householdName(family), "The Garcias");
  assert.equal(defaultHouseholdName(family), "Maria & Luis");
  assert.equal(householdName([{ name: "Maria Garcia", household_name: "  " }, { name: "Luis Garcia" }]), "Maria & Luis");
  assert.equal(cleanHouseholdName("  The   Garcias "), "The Garcias");
  assert.equal(cleanHouseholdName("   "), null);
  assert.equal(cleanHouseholdName(null), null);
});

test("a family's people go in the host's order, then in list order", () => {
  const people = [
    { id: "a", household_id: "h", household_position: null },
    { id: "b", household_id: "h", household_position: 1 },
    { id: "c", household_id: "h", household_position: 0 },
    { id: "d", household_id: "h" },
  ];
  assert.deepEqual(
    inFamilyOrder(people).map((p) => p.id),
    ["c", "b", "a", "d"],
  );
  assert.deepEqual(
    familyOf(people[0], people).map((p) => p.id),
    ["c", "b", "a", "d"],
  );
  assert.deepEqual(
    byHousehold([{ id: "x" }, ...people]).map((family) => family.map((p) => p.id)),
    [["x"], ["c", "b", "a", "d"]],
  );
});

test("a new order saves a place for each of the family's people", () => {
  const people = [
    { id: "a", household_id: "h" },
    { id: "b", household_id: "h" },
    { id: "c", household_id: "h" },
  ];
  assert.deepEqual(familyPositions(people, ["c", "a", "b"]), [
    { id: "c", position: 0 },
    { id: "a", position: 1 },
    { id: "b", position: 2 },
  ]);
  // Someone left out goes last, and an id from outside the family is dropped.
  assert.deepEqual(familyPositions(people, ["b", "z", "b"]), [
    { id: "b", position: 0 },
    { id: "a", position: 1 },
    { id: "c", position: 2 },
  ]);
});

test("a person added without a name is left out of the family's name", () => {
  assert.equal(householdName([{ name: "Mimi Ho" }, { name: "Mimi's guest", unnamed: true }]), "Mimi Ho");
  assert.equal(unnamedGuestName("Mimi Ho"), "Mimi's guest");
  assert.equal(unnamedGuestName("Chris Nguyen"), "Chris' guest");
});

const rows = [
  { id: "a", household_id: null },
  { id: "b", household_id: "c" },
  { id: "d", household_id: null },
  { id: "c", household_id: "c" },
];

test("a family is the guests who share a household id", () => {
  assert.equal(householdKey(rows[0]), "a");
  assert.equal(householdKey(rows[1]), "c");
  assert.deepEqual(familyOf(rows[1], rows).map((r) => r.id), ["b", "c"]);
  assert.deepEqual(familyOf(rows[0], rows).map((r) => r.id), ["a"]);
  assert.equal(inFamily(rows[3], rows), true);
  assert.equal(inFamily(rows[2], rows), false);
  assert.deepEqual(byHousehold(rows).map((f) => f.map((r) => r.id)), [["a"], ["b", "c"], ["d"]]);
  assert.deepEqual(familiesTogether(rows).map((r) => r.id), ["a", "b", "c", "d"]);
});

test("a family can be its people, or the host's bigger limit; someone alone the event's", () => {
  assert.equal(familyLimit(1, null, 3), 3);
  assert.equal(familyLimit(1, 5, 3), 5);
  assert.equal(familyLimit(1, 2, 3), 3);
  assert.equal(familyLimit(4, null, 1), 4);
  assert.equal(familyLimit(4, 2, 1), 2);
  assert.equal(familyLimit(99, null, 1), 20);
  assert.equal(roomToAdd(4, 1), 3);
  assert.equal(roomToAdd(2, 3), 0);
});

test("combining puts guests in one family, bringing the families they're in", () => {
  const all = [
    { id: "a", name: "A", rsvp_status: "yes", household_id: null },
    { id: "b", name: "B", rsvp_status: "pending", household_id: "f" },
    { id: "c", name: "C", rsvp_status: "no", household_id: "f" },
    { id: "d", name: "D", rsvp_status: "requested", household_id: null },
  ];
  assert.deepEqual(planCombine([all[0], all[1]], all), { error: null, householdId: "f", ids: ["a", "b", "c"] });
  assert.deepEqual(planCombine([all[0]], all), { error: "Pick two or more guests to combine." });
  assert.match(String((planCombine([all[0], all[3]], all) as { error: string }).error), /requests to join/);
  assert.match(String((planCombine([all[1], all[2]], all) as { error: string }).error), /already one family/);
});

test("greets a family by first names, without people added unnamed", () => {
  assert.equal(greetingName([{ name: "Maria Garcia" }]), "Maria Garcia");
  assert.equal(greetingName([{ name: "Maria Garcia" }, { name: "Luis Garcia" }, { name: "Sofia Garcia" }]), "Maria, Luis & Sofia");
  assert.equal(greetingName([{ name: "Maria Garcia" }, { name: "Maria's guest", unnamed: true }]), "Maria Garcia");
  assert.equal(greetingName([1, 2, 3, 4, 5].map((n) => ({ name: `P${n}` }))), "everyone");
});

test("still reads the old members list, for the split", () => {
  const members = storedMembers([{ id: "m1", name: " Maria ", going: true }, { id: "x", name: "Bad" }, { id: "m2", name: "Luis", kid: true }]);
  assert.deepEqual(members, [{ id: "m1", name: "Maria", going: true }, { id: "m2", name: "Luis", kid: true }]);
  assert.equal(isHousehold(members), true);
});

test("a kid with no address is reached through their family's addresses", () => {
  const all = [
    { id: "maria", name: "Maria Garcia", household_id: "f", email: "m@x.com" },
    { id: "luis", name: "Luis Garcia", household_id: "f", email: "l@x.com" },
    { id: "sofia", name: "Sofia Garcia", household_id: "f", email: null },
    { id: "ana", name: "Ana", household_id: null, email: null },
  ];
  const can = (g: { email: string | null }) => Boolean(g.email);
  const { reached, unreached } = reachFamilies([all[2], all[0], all[3]], all, can);
  assert.deepEqual(unreached.map((g) => g.id), ["ana"]);
  assert.deepEqual(reached.map((r) => [r.to.id, r.covers.map((c) => c.id)]), [["maria", ["sofia", "maria"]], ["luis", ["sofia"]]]);
  assert.equal(reachGreeting(reached[0]), "Maria & Sofia");
  assert.equal(reachGreeting(reached[1]), "Luis & Sofia");
  assert.deepEqual(reachedIds(reached).sort(), ["maria", "sofia"]);
});

test("the send button names how many people the RSVP is for", () => {
  assert.equal(sendRsvpLabel(1), "Send RSVP");
  assert.equal(sendRsvpLabel(0), "Send RSVP");
  assert.equal(sendRsvpLabel(2), "Send RSVPs for 2 people");
  assert.equal(sendRsvpLabel(4), "Send RSVPs for 4 people");
});

test("a person's name is kept on one line, with one space between words", () => {
  // A tab from spreadsheet columns, a line break, a run of spaces.
  assert.equal(cleanPersonName("Glinda\tUpland"), "Glinda Upland");
  assert.equal(cleanPersonName("  Glinda \n Upland  "), "Glinda Upland");
  assert.equal(cleanPersonName("Glinda\u00a0Upland"), "Glinda Upland");
  assert.equal(cleanPersonName(undefined), "");
  assert.equal(cleanPersonName("x".repeat(120)).length, 100);
});
