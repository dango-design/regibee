// Run with: node --test src/lib/households.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cleanMembers,
  comingLine,
  extraSpots,
  greetingName,
  householdLimit,
  householdLimitOptions,
  householdName,
  householdParty,
  initialGoing,
  isHousehold,
  membersFromNames,
  membersLine,
  membersToStore,
  parseHouseholdName,
  planCombine,
  type CombinableGuest,
  storedMembers,
  withGoing,
  type HouseholdMember,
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
  assert.equal(householdName([{ name: "Maria Garcia" }, { name: "Luis Garcia" }]), "Maria & Luis Garcia");
  assert.equal(householdName([{ name: "Maria Garcia" }, { name: "Ana Ruiz" }]), "Maria Garcia & Ana Ruiz");
  assert.equal(
    householdName([{ name: "Maria Garcia" }, { name: "Luis Garcia" }, { name: "Sofia Garcia" }]),
    "The Garcia family",
  );
  assert.equal(householdName([{ name: "Maria Garcia" }, { name: "Ana Ruiz" }, { name: "Sam" }]), "Maria Garcia & family");
  assert.equal(householdName([{ name: "Mom" }, { name: "Dad" }]), "Mom & Dad");
  assert.equal(householdName([{ name: "Sam" }]), "Sam");
});

test("gives new people ids and keeps each saved person's answer", () => {
  const saved: HouseholdMember[] = [
    { id: "m1", name: "Maria", going: true },
    { id: "m2", name: "Luis", going: false },
  ];
  const result = cleanMembers(
    [
      { id: "m1", name: " Maria G " },
      { name: "Sofia", kid: true },
      { name: "  " },
    ],
    saved,
  );
  assert.deepEqual(result, {
    members: [
      { id: "m1", name: "Maria G", going: true },
      { id: "m3", name: "Sofia", kid: true },
    ],
  });
});

test("fewer than two people is no household", () => {
  assert.deepEqual(cleanMembers([{ name: "Maria" }]), { members: [] });
  assert.deepEqual(cleanMembers(null), { members: [] });
  assert.ok("error" in cleanMembers("nope"));
  assert.ok("error" in cleanMembers(Array.from({ length: 13 }, (_, i) => ({ name: `P${i}` }))));
  assert.equal(isHousehold([{}]), false);
  assert.equal(isHousehold([{}, {}]), true);
});

test("skips saved members that don't fit", () => {
  assert.deepEqual(
    storedMembers([
      { id: "m1", name: "Maria", going: true },
      { id: "m1", name: "Again" },
      { id: "x", name: "Bad id" },
      { id: "m2", name: "" },
      { id: "m3", name: "Sofia", kid: true, going: "yes" },
    ]),
    [
      { id: "m1", name: "Maria", going: true },
      { id: "m3", name: "Sofia", kid: true },
    ],
  );
  assert.deepEqual(storedMembers(null), []);
});

test("a household can RSVP for its people, or the host's bigger limit", () => {
  assert.equal(householdLimit(1, null, 4), 4);
  assert.equal(householdLimit(8, null, 4), 4);
  assert.equal(householdLimit(1, 6, 4), 6);
  assert.equal(householdLimit(1, 2, 4), 4);
  assert.equal(householdLimit(3, null, 0), 3);
  assert.equal(householdLimit(3, 5, 0), 5);
  assert.equal(extraSpots(6, 4), 2);
  assert.equal(extraSpots(4, 4), 0);
  assert.equal(extraSpots(4, 0), 0);
});

test("counts the people going and the kids among them", () => {
  const members = membersFromNames([{ name: "Maria" }, { name: "Luis" }, { name: "Sofia", kid: true }, { name: "Leo", kid: true }]);
  const going = withGoing(members, ["m1", "m3", "m4"], "yes");
  assert.deepEqual(householdParty(going, 0, 0), { partySize: 3, kidsCount: 2 });
  assert.deepEqual(householdParty(going, 2, 1), { partySize: 5, kidsCount: 3 });
  assert.deepEqual(householdParty(going, 1, 5), { partySize: 4, kidsCount: 3 });
  assert.deepEqual(householdParty(withGoing(members, null, "no"), 0, 0), { partySize: 0, kidsCount: 0 });
});

test("an RSVP form starts with whoever said yes, or everyone", () => {
  const members = membersFromNames([{ name: "Maria" }, { name: "Luis" }, { name: "Sofia" }]);
  assert.deepEqual(initialGoing(members), ["m1", "m2", "m3"]);
  assert.deepEqual(initialGoing(withGoing(members, ["m2"], "yes")), ["m2"]);
  assert.deepEqual(initialGoing(withGoing(members, null, "no")), ["m1", "m2", "m3"]);
  assert.deepEqual(withGoing(withGoing(members, ["m2"], "yes"), null, "pending"), members);
});

test("describes the people for the host", () => {
  const members = membersFromNames([{ name: "Maria Garcia" }, { name: "Luis Garcia" }, { name: "Sofia", kid: true }]);
  assert.equal(membersLine(members, "pending"), "Maria, Luis, Sofia (kid)");
  assert.equal(membersLine(withGoing(members, ["m1", "m3"], "yes"), "yes"), "Maria, Sofia (kid) going · Luis not going");
  assert.equal(membersLine(withGoing(members, null, "no"), "no"), "Maria, Luis, Sofia (kid)");
});

const guest = (id: string, name: string, extra: Partial<CombinableGuest> = {}): CombinableGuest => ({
  id,
  name,
  email: null,
  rsvp_status: "pending",
  invited_at: null,
  ...extra,
});

test("combines guests into one family, keeping the one who replied", () => {
  const plan = planCombine([
    guest("a", "Maria Garcia", { email: "maria@example.com" }),
    guest("b", "Luis Garcia", { rsvp_status: "yes", invited_at: "2026-12-01" }),
    guest("c", "Sofia Garcia", { invited_at: "2026-12-01" }),
  ]);
  assert.deepEqual(plan, {
    error: null,
    keepId: "b",
    removeIds: ["a", "c"],
    name: "The Garcia family",
    email: "maria@example.com",
    members: [
      { id: "m1", name: "Maria Garcia" },
      { id: "m2", name: "Luis Garcia" },
      { id: "m3", name: "Sofia Garcia" },
    ],
    sentLinks: 1,
  });
});

test("adds guests to a family that already has people", () => {
  const family = guest("f", "Maria & Luis", {
    members: [
      { id: "m1", name: "Maria", going: true },
      { id: "m2", name: "Luis", going: false },
    ],
    rsvp_status: "yes",
  });
  const plan = planCombine([guest("k", "Sofia"), family]);
  assert.equal(plan.error, null);
  if (plan.error !== null) return;
  assert.equal(plan.keepId, "f");
  assert.deepEqual(plan.members, [
    { id: "m3", name: "Sofia" },
    { id: "m1", name: "Maria", going: true },
    { id: "m2", name: "Luis", going: false },
  ]);
});

test("won't combine guests in a way that loses an answer", () => {
  assert.match(String(planCombine([guest("a", "A")]).error), /two or more/);
  assert.match(
    String(planCombine([guest("a", "Ana", { rsvp_status: "yes" }), guest("b", "Bo", { rsvp_status: "no" })]).error),
    /Ana and Bo have each replied/,
  );
  assert.match(String(planCombine([guest("a", "Ana", { invited_at: "x" }), guest("b", "Bo", { in_exchange: true })]).error), /Bo out of the gift exchange/);
  assert.match(String(planCombine([guest("a", "Ana"), guest("b", "Bo", { rsvp_status: "requested" })]).error), /requests/);
});

test("greets a family by first names", () => {
  const members = membersFromNames([{ name: "Maria Garcia" }, { name: "Luis Garcia" }, { name: "Sofia" }]);
  assert.equal(greetingName("The Garcia family", members), "Maria, Luis & Sofia");
  assert.equal(greetingName("Sam", []), "Sam");
  assert.equal(greetingName("Big family", membersFromNames("abcde".split("").map((name) => ({ name })))), "everyone");
});

test("says who's coming from a family", () => {
  const members = membersFromNames([{ name: "Maria Garcia" }, { name: "Luis" }, { name: "Sofia" }]);
  assert.equal(comingLine(members, ["m1", "m2", "m3"], 3), "Maria, Luis & Sofia");
  assert.equal(comingLine(members, ["m1"], 2), "Maria + 1 guest");
  assert.equal(comingLine(members, ["m3", "m2"], 4), "Luis & Sofia + 2 guests");
});

test("offers how many others a family can bring", () => {
  assert.deepEqual(
    householdLimitOptions(3, null, 20).map((o) => o.label),
    ["Nobody else", "1 more person", "2 more people", "3 more people", "4 more people", "No limit"],
  );
  assert.deepEqual(householdLimitOptions(3, 10, 20).find((o) => o.limit === 10), { limit: 10, label: "7 more people" });
  assert.equal(householdLimitOptions(18, null, 20).length, 3);
});

test("keeps each person's own email, unless the host sends a new one", () => {
  const saved: HouseholdMember[] = [
    { id: "m1", name: "Maria", email: "maria@example.com" },
    { id: "m2", name: "Luis", going: true, email: "luis@example.com" },
  ];
  // An older phone app sends no email: the saved ones stay.
  assert.deepEqual(cleanMembers([{ id: "m1", name: "Maria" }, { id: "m2", name: "Luis" }], saved), {
    members: saved,
  });
  // A new address, typed with capitals, and an emptied one.
  assert.deepEqual(
    cleanMembers(
      [
        { id: "m1", name: "Maria", email: " Maria.G@Example.com " },
        { id: "m2", name: "Luis", email: "" },
        { name: "Sofia", email: null },
      ],
      saved,
    ),
    {
      members: [
        { id: "m1", name: "Maria", email: "maria.g@example.com" },
        { id: "m2", name: "Luis", going: true },
        { id: "m3", name: "Sofia" },
      ],
    },
  );
  // Nobody's email is stored on the guest row, or read back from it.
  assert.deepEqual(membersToStore(saved), [
    { id: "m1", name: "Maria" },
    { id: "m2", name: "Luis", going: true },
  ]);
  assert.deepEqual(storedMembers(saved), membersToStore(saved));
});

test("combining keeps everyone's address", () => {
  const plan = planCombine([
    guest("a", "Maria Garcia", { email: "maria@example.com", invited_at: "2026-12-01" }),
    guest("b", "Luis Garcia", { email: "luis@example.com" }),
    guest("c", "Sofia Garcia"),
  ]);
  assert.equal(plan.error, null);
  if (plan.error !== null) return;
  assert.equal(plan.email, "maria@example.com");
  assert.deepEqual(plan.members, [
    { id: "m1", name: "Maria Garcia" },
    { id: "m2", name: "Luis Garcia", email: "luis@example.com" },
    { id: "m3", name: "Sofia Garcia" },
  ]);

  // A family that isn't kept hands its address to its first person without one.
  const family = guest("f", "Ana & Tom Lee", {
    email: "lees@example.com",
    members: [
      { id: "m1", name: "Ana Lee" },
      { id: "m2", name: "Tom Lee" },
    ],
    memberEmails: { m1: "ana@example.com" },
  });
  const merged = planCombine([guest("k", "Sam Lee", { email: "sam@example.com", rsvp_status: "yes" }), family]);
  assert.equal(merged.error, null);
  if (merged.error !== null) return;
  assert.equal(merged.email, "sam@example.com");
  assert.deepEqual(merged.members, [
    { id: "m1", name: "Sam Lee" },
    { id: "m2", name: "Ana Lee", email: "ana@example.com" },
    { id: "m3", name: "Tom Lee", email: "lees@example.com" },
  ]);
});
