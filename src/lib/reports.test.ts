import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_REPORT_NOTE_LENGTH,
  REPORT_REASONS,
  blockLabel,
  cleanReportNote,
  isReportReason,
  reasonLabel,
  reportPrivacyLine,
  reportSubject,
  reportTitle,
} from "./reports.ts";

test("the reasons match the ones the database takes", () => {
  // content_reports.reason in 20261220210042_content_reports.sql
  assert.deepEqual(
    REPORT_REASONS.map((r) => r.id),
    ["sexual", "harassment", "scam", "other"],
  );
  assert.equal(isReportReason("scam"), true);
  assert.equal(isReportReason("spam"), false);
  assert.equal(isReportReason(undefined), false);
  assert.equal(reasonLabel("harassment"), "Harassment or hate");
});

test("the form names what's reported", () => {
  assert.equal(reportTitle("profile", "Dana Whitfield"), "Report Dana Whitfield");
  assert.equal(reportTitle("profile", "  "), "Report profile");
  assert.equal(reportTitle("comment", "Theo Marsh"), "Report comment");
  assert.equal(reportTitle("event"), "Report invitation");
  assert.equal(reportTitle("list"), "Report list");
});

test("the form says the person reported won't be told", () => {
  assert.equal(reportPrivacyLine("profile", "Dana Whitfield"), "Dana won't be told.");
  assert.equal(reportPrivacyLine("comment", "Theo"), "Theo won't be told.");
  assert.equal(reportPrivacyLine("comment", null), "They won't be told.");
  assert.equal(reportPrivacyLine("event", "Theo"), "The hosts won't be told.");
  assert.equal(reportPrivacyLine("list", "Dana"), "The list's owners won't be told.");
  assert.equal(blockLabel("Dana Whitfield"), "Block Dana");
  assert.equal(blockLabel(null), "Block");
});

test("a note is trimmed, empty is none, and a long one is refused", () => {
  assert.deepEqual(cleanReportNote("  This keeps happening. "), { note: "This keeps happening." });
  assert.deepEqual(cleanReportNote("   "), { note: null });
  assert.deepEqual(cleanReportNote(undefined), { note: null });
  assert.ok("error" in cleanReportNote(42));
  assert.ok("error" in cleanReportNote("x".repeat(MAX_REPORT_NOTE_LENGTH + 1)));
  assert.deepEqual(cleanReportNote("x".repeat(MAX_REPORT_NOTE_LENGTH)), { note: "x".repeat(MAX_REPORT_NOTE_LENGTH) });
});

test("the email's subject says what and why", () => {
  assert.equal(reportSubject("comment", "harassment"), "New report: a comment, harassment or hate");
  assert.equal(reportSubject("event", "scam"), "New report: an invitation, scam");
});
