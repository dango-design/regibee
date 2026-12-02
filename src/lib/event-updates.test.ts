import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cancellationRecipients,
  changePromptTitle,
  changeSendLabel,
  cleanUpdateEdit,
  invitationUpdates,
  readWhenAndWhere,
  showsOnInvitation,
  updatesForGuest,
} from "./event-updates.ts";

const message = { id: "m1", kind: "message" as const, subject: "Parking", body: "Behind the building.", created_at: "2027-03-01T10:00:00Z" };
const change = { id: "c1", kind: "change" as const, subject: "New time: Party", body: "New time.", created_at: "2027-03-05T10:00:00Z" };
const reminder = { id: "r1", kind: "reminder" as const, subject: "Tomorrow: Party", body: null, created_at: "2027-03-13T10:00:00Z" };

test("the invitation shows messages and changes with a line, not reminders", () => {
  assert.equal(showsOnInvitation(message), true);
  assert.equal(showsOnInvitation(change), true);
  assert.equal(showsOnInvitation(reminder), false);
  assert.equal(showsOnInvitation({ kind: "change", body: null }), false);
  assert.equal(showsOnInvitation({ kind: "change", body: "  " }), false);
  assert.deepEqual(
    invitationUpdates([reminder, change, message]).map((u) => u.id),
    ["c1", "m1"],
  );
});

test("the plain event link shows every update", () => {
  assert.deepEqual(updatesForGuest([change, message], null), [change, message]);
});

test("a guest invited after a change doesn't see its line, and still sees the host's messages", () => {
  const guest = { invited_at: "2027-03-06T10:00:00Z", responded_at: null, created_at: "2027-02-20T10:00:00Z" };
  assert.deepEqual(updatesForGuest([change, message], guest), [message]);
});

test("a guest invited before a change sees its line", () => {
  const guest = { invited_at: "2027-03-02T10:00:00Z", responded_at: "2027-03-08T10:00:00Z", created_at: "2027-02-20T10:00:00Z" };
  assert.deepEqual(updatesForGuest([change, message], guest), [change, message]);
});

test("a guest who answered before they were emailed the invitation had it since they answered", () => {
  const guest = { invited_at: "2027-03-09T10:00:00Z", responded_at: "2027-03-04T10:00:00Z", created_at: "2027-03-04T10:00:00Z" };
  assert.deepEqual(updatesForGuest([change], guest), [change]);
});

test("a guest never emailed who hasn't answered counts from when they joined the list", () => {
  const early = { invited_at: null, responded_at: null, created_at: "2027-03-01T10:00:00Z" };
  const late = { invited_at: null, responded_at: null, created_at: "2027-03-07T10:00:00Z" };
  assert.deepEqual(updatesForGuest([change], early), [change]);
  assert.deepEqual(updatesForGuest([change], late), []);
});

test("a guest with a broken date sees everything", () => {
  const guest = { invited_at: null, responded_at: null, created_at: "" };
  assert.deepEqual(updatesForGuest([change], guest), [change]);
});

test("an edited message needs a subject and a body, and both are trimmed", () => {
  assert.deepEqual(cleanUpdateEdit("message", { subject: " Parking ", body: " Use the side lot. " }), {
    error: null,
    fields: { subject: "Parking", body: "Use the side lot." },
  });
  assert.deepEqual(cleanUpdateEdit("message", { subject: " ", body: "Hi" }), { error: "Add a subject." });
  assert.deepEqual(cleanUpdateEdit("message", { subject: "Hi", body: " " }), { error: "Write your message." });
});

test("an edited change keeps its subject and needs a line", () => {
  assert.deepEqual(cleanUpdateEdit("change", { subject: "ignored", body: " We start at 4 now. " }), {
    error: null,
    fields: { body: "We start at 4 now." },
  });
  assert.deepEqual(cleanUpdateEdit("change", { body: "" }), { error: "Write what changed." });
});

test("an edit is cut to the longest a message can be", () => {
  const result = cleanUpdateEdit("message", { subject: "s".repeat(200), body: "b".repeat(6000) });
  assert.equal(result.error, null);
  if (result.error === null) {
    assert.equal(result.fields.subject?.length, 150);
    assert.equal(result.fields.body.length, 5000);
  }
});

test("the change prompt names what changed and how many it emails", () => {
  assert.equal(changePromptTitle(["time"]), "Tell guests about the new time?");
  assert.equal(changePromptTitle(["date", "place"]), "Tell guests about the new date and place?");
  assert.equal(changeSendLabel(0), "Post on the invitation");
  assert.equal(changeSendLabel(1), "Send to 1 guest");
  assert.equal(changeSendLabel(12), "Send to 12 guests");
});

test("the old details a page passes back must be strings or empty", () => {
  const before = {
    event_date: "2027-03-14",
    start_time: "14:00",
    end_time: null,
    time_zone: "America/Los_Angeles",
    location_name: "",
    location_address: "12 Elm St",
  };
  assert.deepEqual(readWhenAndWhere(before), { ...before, location_name: null });
  assert.deepEqual(readWhenAndWhere({}), {
    event_date: null,
    start_time: null,
    end_time: null,
    time_zone: null,
    location_name: null,
    location_address: null,
  });
  assert.equal(readWhenAndWhere({ ...before, event_date: 20270314 }), null);
  assert.equal(readWhenAndWhere("2027-03-14"), null);
  assert.equal(readWhenAndWhere(null), null);
});

test("a cancellation skips requests to join, waiting or declined", () => {
  const guest = (rsvp_status: string) => ({ email: `${rsvp_status}@example.com`, invited_at: null, responded_at: "2027-03-01T10:00:00Z", rsvp_status });
  const sent = cancellationRecipients({ event_date: null, time_zone: null }, [
    guest("yes"),
    guest("no"),
    guest("requested"),
    guest("declined"),
    guest("waitlist"),
  ]);
  assert.deepEqual(
    sent.map((g) => g.rsvp_status),
    ["yes", "waitlist"],
  );
});
