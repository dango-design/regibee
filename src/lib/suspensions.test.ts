import { test } from "node:test";
import assert from "node:assert/strict";
import {
  REPORT_FILTERS,
  SUPPORT_NOTE_MAX,
  SUSPENDED_SIGN_IN,
  cleanSupportNote,
  isSuspendedError,
  parseReportFilter,
  signInErrorMessage,
} from "./suspensions.ts";

test("a banned account's error counts as suspended, by code or by Supabase's words", () => {
  assert.equal(isSuspendedError({ code: "user_banned", message: "anything" }), true);
  assert.equal(isSuspendedError({ message: "User is banned" }), true);
  assert.equal(isSuspendedError({ message: "Invalid Refresh Token: User Banned" }), true);
  assert.equal(isSuspendedError({ code: "invalid_credentials", message: "Invalid login credentials" }), false);
  assert.equal(isSuspendedError(null), false);
  assert.equal(isSuspendedError(undefined), false);
});

test("sign-in errors are in plain words", () => {
  assert.equal(signInErrorMessage({ code: "user_banned", message: "User is banned" }), SUSPENDED_SIGN_IN);
  assert.equal(signInErrorMessage({ message: "Invalid login credentials" }), "That email and password don't match.");
  assert.equal(signInErrorMessage({ message: "Email not confirmed" }), "Email not confirmed");
  assert.equal(signInErrorMessage({}), "Something went wrong. Try again.");
});

test("the suspended message says how to get in touch", () => {
  assert.match(SUSPENDED_SIGN_IN, /suspended/);
  assert.match(SUSPENDED_SIGN_IN, /contact@regibee\.com/);
});

test("the reports page opens on the open reports", () => {
  assert.equal(parseReportFilter(undefined), "open");
  assert.equal(parseReportFilter(null), "open");
  assert.equal(parseReportFilter("handled"), "handled");
  assert.equal(parseReportFilter("all"), "all");
  assert.equal(parseReportFilter("everything"), "open");
  assert.equal(parseReportFilter(["handled", "all"]), "handled");
  assert.deepEqual(
    REPORT_FILTERS.map((f) => f.value),
    ["open", "handled", "all"],
  );
});

test("a handled report's note is optional and a suspension's reason is required", () => {
  assert.deepEqual(cleanSupportNote("", false), { ok: true, note: null });
  assert.deepEqual(cleanSupportNote("   ", false), { ok: true, note: null });
  assert.deepEqual(cleanSupportNote(undefined, false), { ok: true, note: null });
  assert.deepEqual(cleanSupportNote("  Spoke to them.  ", false), { ok: true, note: "Spoke to them." });
  assert.deepEqual(cleanSupportNote("", true), { ok: false, error: "Write a reason." });
  assert.deepEqual(cleanSupportNote(42, true), { ok: false, error: "Write a reason." });
  assert.deepEqual(cleanSupportNote("Scam list", true), { ok: true, note: "Scam list" });
});

test("a reason or note can't be longer than the database takes", () => {
  assert.equal(cleanSupportNote("x".repeat(SUPPORT_NOTE_MAX), true).ok, true);
  const tooLong = cleanSupportNote("x".repeat(SUPPORT_NOTE_MAX + 1), true);
  assert.equal(tooLong.ok, false);
});
