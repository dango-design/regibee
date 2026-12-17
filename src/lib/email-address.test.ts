// Run with: node --test src/lib/email-address.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { emailFilter, exactEmailFirst, sameEmail } from "./email-address.ts";

test("emails match without case or spaces", () => {
  assert.equal(sameEmail(" sam@example.com", "SAM@example.com "), true);
  assert.equal(sameEmail("sam@example.com", "sam@example.org"), false);
  assert.equal(sameEmail(null, "sam@example.com"), false);
  assert.equal(sameEmail("", ""), false);
});

test("a Gmail address matches whatever its dots, and as googlemail.com", () => {
  assert.equal(sameEmail("samsmith@gmail.com", "Sam.Smith@gmail.com"), true);
  assert.equal(sameEmail("s.a.m.smith@gmail.com", "sam.smith@googlemail.com"), true);
  assert.equal(sameEmail("samsmith@gmail.com", "samsmyth@gmail.com"), false);
});

test("dots count everywhere else", () => {
  assert.equal(sameEmail("samsmith@example.com", "sam.smith@example.com"), false);
  assert.equal(sameEmail("samsmith@gmail.com", "samsmith@example.com"), false);
  assert.equal(sameEmail("samsmith@gmail.com.example.com", "sam.smith@gmail.com.example.com"), false);
  assert.equal(sameEmail("samsmith@notgmail.com", "sam.smith@notgmail.com"), false);
});

test("a +tag makes a different address", () => {
  assert.equal(sameEmail("samsmith@gmail.com", "samsmith+party@gmail.com"), false);
  assert.equal(sameEmail("sam.smith+party@gmail.com", "samsmith+party@gmail.com"), true);
});

/** Whether the filter for `email` finds `saved`, as Postgres would. Only for Gmail's filters. */
function finds(email: string, saved: string): boolean {
  const [operator, pattern] = emailFilter(email);
  assert.equal(operator, "imatch");
  return new RegExp(pattern, "i").test(saved);
}

test("the filter for a Gmail address finds the same ones sameEmail matches", () => {
  const addresses = [
    "samsmith@gmail.com",
    "sam.smith@gmail.com",
    "s.amsmith@googlemail.com",
    "sam.smith+party@gmail.com",
    "samsmith+party@gmail.com",
    "samsmyth@gmail.com",
    "xsamsmith@gmail.com",
    "samsmith@gmailxcom",
    "samsmith@example.com",
  ];
  for (const email of addresses.filter((a) => /@(gmail|googlemail)\.com$/.test(a))) {
    for (const saved of addresses) assert.equal(finds(email, saved), sameEmail(email, saved), `${email} and ${saved}`);
  }
});

test("any other address is looked up as it is", () => {
  assert.deepEqual(emailFilter(" Sam@Example.com "), ["eq", "sam@example.com"]);
  assert.deepEqual(emailFilter(" sam_k%1\\@example.com ", "as typed"), ["ilike", "sam\\_k\\%1\\\\@example.com"]);
});

test("the row with exactly the address comes first", () => {
  const rows = [{ email: "samsmith@gmail.com" }, { email: null }, { email: "sam.smith@gmail.com" }];
  assert.deepEqual(exactEmailFirst(rows, "Sam.Smith@gmail.com").map((r) => r.email), ["sam.smith@gmail.com", "samsmith@gmail.com", null]);
});
