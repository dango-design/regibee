import { test } from "node:test";
import assert from "node:assert/strict";
import { changeConfirm, composerConfirm, confirmNames, messageConfirm, sendingLine } from "./send-confirm.ts";

test("the composer's confirm names the kind, the guests and the subject", () => {
  const confirm = composerConfirm({ kind: "Invitation", names: ["Maria", "Luis"], subject: "You're invited" });
  assert.equal(confirm.title, "Send this invitation to 2 guests?");
  assert.deepEqual(confirm.rows, [
    { label: "To", value: "Maria and Luis" },
    { label: "Subject", value: "You're invited" },
  ]);
  assert.equal(confirm.confirmLabel, "Send now");
});

test("a scheduled send says when it goes", () => {
  const confirm = composerConfirm({ kind: "Reminder", names: ["Maria"], subject: "Reply soon", when: "Fri, Nov 15, 9:00 AM" });
  assert.equal(confirm.title, "Schedule this reminder for 1 guest?");
  assert.deepEqual(confirm.rows.at(-1), { label: "Sends", value: "Fri, Nov 15, 9:00 AM" });
  assert.equal(confirm.confirmLabel, "Schedule");
});

test("a long list names the first few and counts the rest", () => {
  const names = Array.from({ length: 20 }, (_, i) => `Guest ${i + 1}`);
  assert.equal(confirmNames(names, 20), "Guest 1, Guest 2, Guest 3, Guest 4, Guest 5, Guest 6, Guest 7, Guest 8 and 12 others");
});

test("a message to one guest names them", () => {
  const confirm = messageConfirm({ names: ["Maria & Sofia"], emails: 1, subject: "Parking", guest: "Sofia", everyone: false });
  assert.equal(confirm.title, "Send this message to Sofia?");
  assert.deepEqual(confirm.rows[0], { label: "To", value: "Maria & Sofia" });
});

test("a message nobody gets by email is only posted", () => {
  const everyone = messageConfirm({ names: [], emails: 0, subject: "Parking", everyone: true });
  assert.equal(everyone.title, "Post this on the invitation?");
  assert.equal(everyone.confirmLabel, "Post now");
  assert.deepEqual(everyone.rows, [{ label: "Subject", value: "Parking" }]);
  assert.equal(messageConfirm({ names: [], emails: 0, subject: "x", everyone: false }).title, "Post this on their invitations?");
});

test("a change notice counts emails", () => {
  const confirm = changeConfirm({ names: ["Maria", "Luis", "Ann"], emails: 3, subject: "New time: Bea's party" });
  assert.equal(confirm.title, "Send this email to 3 guests?");
  assert.equal(changeConfirm({ names: [], emails: 0, subject: "x" }).confirmLabel, "Post now");
});

test("the waiting toast", () => {
  assert.equal(sendingLine(4), "Sending to 4 guests…");
  assert.equal(sendingLine(1, "Maria"), "Sending to Maria…");
  assert.equal(sendingLine(0), "Posting…");
});
