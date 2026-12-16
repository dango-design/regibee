// Run with: node --test src/lib/guest-input.test.ts
// Node runs TypeScript directly since version 23.6.

import { test } from "node:test";
import assert from "node:assert/strict";
import { filledGuestRows, parseGuestList, readGuestRows } from "./guest-input.ts";

const row = (name: string, email = "") => ({ name, email });

test("reads every filled row, trimmed, with emails in lowercase", () => {
  assert.deepEqual(readGuestRows([row(" Glinda Upland ", " Glinda@Example.com "), row("Nessa Thropp")]), {
    guests: [
      { name: "Glinda Upland", email: "glinda@example.com" },
      { name: "Nessa Thropp", email: null },
    ],
    error: null,
  });
});

test("skips rows left blank, wherever they are", () => {
  const result = readGuestRows([row(""), row("Glinda"), row("  ", " "), row("Nessa")]);
  assert.deepEqual(result.guests?.map((g) => g.name), ["Glinda", "Nessa"]);
});

test("points at a filled row without a name", () => {
  assert.deepEqual(readGuestRows([row("Glinda"), row("", "elphie@example.com")]), {
    guests: null,
    error: "Add a name for each guest.",
    row: 1,
    field: "name",
  });
  // With one row, the message is about that guest.
  assert.equal(readGuestRows([row("", "elphie@example.com")]).error, "Add the guest's name.");
});

test("points at an email that doesn't look right", () => {
  assert.deepEqual(readGuestRows([row("Glinda", "glinda@example.com"), row("Elphaba", "elphie@")]), {
    guests: null,
    error: "That email address doesn't look right.",
    row: 1,
    field: "email",
  });
});

test("keeps a typed phone number, cleaned up, and points at one that doesn't look right", () => {
  assert.deepEqual(readGuestRows([{ ...row("Glinda"), phone: " (415) 555-0134 " }, { ...row("Nessa"), phone: " " }]).guests, [
    { name: "Glinda", email: null, phone: "4155550134" },
    { name: "Nessa", email: null },
  ]);
  assert.deepEqual(readGuestRows([row("Glinda"), { ...row("Elphaba"), phone: "555" }]), {
    guests: null,
    error: "That phone number doesn't look right.",
    row: 1,
    field: "phone",
  });
  // A number alone still needs a name, and counts as a filled row.
  const alone = [{ ...row(""), phone: "415 555 0134" }];
  assert.equal(readGuestRows(alone).error, "Add the guest's name.");
  assert.equal(filledGuestRows(alone), 1);
});

test("reads a phone number anywhere on a pasted line", () => {
  const read = (line: string) => parseGuestList(line, { phones: true });
  const glinda = { name: "Glinda Upland", email: "glinda@example.com", phone: "4155550134" };
  for (const line of [
    "Glinda Upland, glinda@example.com, (415) 555-0134",
    "Glinda Upland, 415-555-0134, glinda@example.com",
    "Glinda Upland\tglinda@example.com\t415.555.0134",
    "Glinda Upland <glinda@example.com>, 415 555 0134",
    // A second number, such as a work one, isn't part of the name.
    "Glinda Upland\t415-555-0134\t415-555-0199\tglinda@example.com",
  ]) {
    assert.deepEqual(read(line), { guests: [glinda], skipped: [] }, line);
  }
  assert.deepEqual(read("Nessa Thropp +44 20 7946 0958").guests, [{ name: "Nessa Thropp", email: null, phone: "+442079460958" }]);
  assert.deepEqual(read("Maria & Luis Garcia, 415-555-0134").guests, [
    { name: "Maria & Luis Garcia", email: null, phone: "4155550134", members: [{ name: "Maria Garcia" }, { name: "Luis Garcia" }] },
  ]);
  // Digits in an address or a name aren't a phone number, and a number alone names nobody.
  assert.deepEqual(read("Boq 4155550134@example.com").guests, [{ name: "Boq", email: "4155550134@example.com" }]);
  assert.deepEqual(read("Table 12").guests, [{ name: "Table 12", email: null }]);
  assert.deepEqual(read("415-555-0134"), { guests: [], skipped: ["415-555-0134"] });
});

test("leaves phone numbers alone for a group, which keeps none", () => {
  assert.deepEqual(parseGuestList("Glinda 415-555-0134").guests, [{ name: "Glinda 415-555-0134", email: null }]);
});

test("asks for a name when nothing is filled in", () => {
  assert.deepEqual(readGuestRows([row(""), row(" ")]), {
    guests: null,
    error: "Add the guest's name.",
    row: 0,
    field: "name",
  });
});

test("counts the rows with something typed in them", () => {
  assert.equal(filledGuestRows([row(""), row("Glinda"), row("", "nessa@example.com"), row(" ")]), 2);
});

test("a name for two or more people is one invitation for a family", () => {
  assert.deepEqual(readGuestRows([row("Maria & Luis Garcia", "garcias@example.com")]), {
    guests: [
      {
        name: "Maria & Luis Garcia",
        email: "garcias@example.com",
        members: [{ name: "Maria Garcia" }, { name: "Luis Garcia" }],
      },
    ],
    error: null,
  });
  // People the host listed win over the name.
  assert.deepEqual(
    readGuestRows([{ name: "The Garcias", email: "", members: [{ name: "Maria" }, { name: " " }, { name: "Sofia", kid: true }] }]),
    { guests: [{ name: "The Garcias", email: null, members: [{ name: "Maria" }, { name: "Sofia", kid: true }] }], error: null },
  );
  // Listing one person, or none, makes them a guest on their own.
  assert.deepEqual(readGuestRows([{ name: "Maria & Luis", email: "", members: [{ name: "Maria" }] }]), {
    guests: [{ name: "Maria & Luis", email: null }],
    error: null,
  });
  assert.deepEqual(parseGuestList("Ana & Tom Lee <lees@example.com>").guests, [
    { name: "Ana & Tom Lee", email: "lees@example.com", members: [{ name: "Ana Lee" }, { name: "Tom Lee" }] },
  ]);
});

test("a name pasted from spreadsheet columns gets a space, not a tab", () => {
  assert.deepEqual(parseGuestList("Glinda\tUpland\tglinda@example.com\nNessa\tThropp").guests, [
    { name: "Glinda Upland", email: "glinda@example.com" },
    { name: "Nessa Thropp", email: null },
  ]);
  assert.deepEqual(parseGuestList("Glinda\tUpland <glinda@example.com>").guests, [{ name: "Glinda Upland", email: "glinda@example.com" }]);
});
