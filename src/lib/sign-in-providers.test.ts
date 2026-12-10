// Run with: node --test src/lib/sign-in-providers.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { enabledSignInProviders, isNewAccount, joinNameParts, nameFromMetadata } from "./sign-in-providers.ts";

test("enabledSignInProviders reads Supabase's settings", () => {
  assert.deepEqual(enabledSignInProviders({ external: { google: true, apple: true, email: true } }), ["google", "apple"]);
  assert.deepEqual(enabledSignInProviders({ external: { google: false, apple: true } }), ["apple"]);
  assert.deepEqual(enabledSignInProviders({ external: { github: true } }), []);
});

test("enabledSignInProviders shows nothing for an answer it doesn't expect", () => {
  assert.deepEqual(enabledSignInProviders(null), []);
  assert.deepEqual(enabledSignInProviders("error"), []);
  assert.deepEqual(enabledSignInProviders({}), []);
  assert.deepEqual(enabledSignInProviders({ external: { google: "true" } }), []);
});

test("isNewAccount is true only for an account made in the last few minutes", () => {
  const now = Date.parse("2026-12-08T12:00:00Z");
  assert.equal(isNewAccount("2026-12-08T11:59:00Z", now), true);
  assert.equal(isNewAccount("2026-12-08T11:00:00Z", now), false);
  assert.equal(isNewAccount(null, now), false);
  assert.equal(isNewAccount("not a date", now), false);
});

test("nameFromMetadata takes the full name, then the name", () => {
  assert.equal(nameFromMetadata({ full_name: " Maria Garcia ", name: "Maria" }), "Maria Garcia");
  assert.equal(nameFromMetadata({ full_name: "", name: "Luis Garcia" }), "Luis Garcia");
  assert.equal(nameFromMetadata({ email: "maria@example.com" }), "");
  assert.equal(nameFromMetadata(null), "");
  assert.equal(nameFromMetadata({ full_name: "x".repeat(100) }).length, 80);
});

test("joinNameParts joins Apple's name parts and skips the empty ones", () => {
  assert.equal(joinNameParts(["Maria", null, "Garcia"]), "Maria Garcia");
  assert.equal(joinNameParts([null, undefined, " "]), "");
});
