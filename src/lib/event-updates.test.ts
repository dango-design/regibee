import { test } from "node:test";
import assert from "node:assert/strict";
import {
  audienceCounts,
  cancellationRecipients,
  changeAudienceCounts,
  changeAudienceStopped,
  skippedForBounces,
  changePromptTitle,
  changeSendLabel,
  cleanReminderNote,
  cleanUpdateEdit,
  dayBeforeSubject,
  dayBeforeDays,
  dayBeforeReminderDate,
  defaultReminderNote,
  isUsualReminderNote,
  invitationUpdates,
  isMessageAudience,
  MAX_REMINDER_NOTE_LENGTH,
  MESSAGE_AUDIENCES,
  messageAudience,
  messageRecipients,
  noEmailNotice,
  postsForEveryone,
  readWhenAndWhere,
  guestsToNudge,
  remindableGuests,
  autoReminderDate,
  showsOnInvitation,
  unremindableGuests,
  updateShowsTo,
  updatesForGuest,
  deleteUpdateText,
  editUpdateText,
  updateReach,
  updateReachText,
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

test("the plain event link shows the host's messages and no changes", () => {
  assert.deepEqual(updatesForGuest([change, message], null), [message]);
});

const base = { rsvp_status: "yes", invited_at: "2027-02-20T10:00:00Z", created_at: "2027-02-20T10:00:00Z" };

test("a guest who answered before a change sees its line", () => {
  const guest = { ...base, responded_at: "2027-03-02T10:00:00Z" };
  assert.deepEqual(updatesForGuest([change, message], guest), [change, message]);
});

test("a guest who hasn't answered doesn't see a change, and still sees the host's messages", () => {
  const guest = { ...base, rsvp_status: "pending", responded_at: null };
  assert.deepEqual(updatesForGuest([change, message], guest), [message]);
});

test("a guest who answered after a change has seen the new details", () => {
  const guest = { ...base, responded_at: "2027-03-06T10:00:00Z" };
  assert.deepEqual(updatesForGuest([change, message], guest), [message]);
});

test("a guest a host answered for counts from when they had the invitation", () => {
  assert.deepEqual(updatesForGuest([change], { ...base, responded_at: null }), [change]);
  assert.deepEqual(updatesForGuest([change], { ...base, responded_at: null, invited_at: "2027-03-07T10:00:00Z" }), []);
});

test("a request never sees a change", () => {
  assert.deepEqual(updatesForGuest([change], { ...base, rsvp_status: "requested", responded_at: "2027-03-01T10:00:00Z" }), []);
});

test("updates from before the guest's last visit are marked earlier", () => {
  const guest = { ...base, responded_at: "2027-03-02T10:00:00Z", last_opened_at: "2027-03-03T10:00:00Z" };
  assert.deepEqual(
    updatesForGuest([change, message], guest).map((u) => [u.id, Boolean(u.earlier)]),
    [
      ["c1", false],
      ["m1", true],
    ],
  );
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

// ── Message audiences ────────────────────────────────────────

const now = "2027-03-01T10:00:00Z";
const listed = [
  { id: "yes", name: "Yes", email: "yes@example.com", rsvp_status: "yes", invited_at: now, first_opened_at: null },
  { id: "maybe", name: "Maybe", email: "maybe@example.com", rsvp_status: "maybe", invited_at: now, first_opened_at: null },
  { id: "no", name: "No", email: "no@example.com", rsvp_status: "no", invited_at: now, first_opened_at: null },
  { id: "wait", name: "Wait", email: "wait@example.com", rsvp_status: "waitlist", invited_at: now, first_opened_at: null },
  { id: "invited", name: "Invited", email: "invited@example.com", rsvp_status: "pending", invited_at: now, first_opened_at: null },
  // Texted the link: no email address.
  { id: "texted", name: "Texted", email: null, rsvp_status: "pending", invited_at: now, first_opened_at: null },
  // Never sent the invitation, but opened a link the host handed them.
  { id: "handed", name: "Handed", email: "handed@example.com", rsvp_status: "pending", invited_at: null, first_opened_at: now },
  // Never sent it, never opened it.
  { id: "unsent", name: "Unsent", email: "unsent@example.com", rsvp_status: "pending", invited_at: null, first_opened_at: null },
];
const names = (guests: { name: string }[]) => guests.map((g) => g.name);

test("each audience holds the guests with those answers", () => {
  assert.deepEqual(names(messageAudience(listed, "going")), ["Yes"]);
  assert.deepEqual(names(messageAudience(listed, "going_maybe")), ["Yes", "Maybe"]);
  assert.deepEqual(names(messageAudience(listed, "maybe")), ["Maybe"]);
  assert.deepEqual(names(messageAudience(listed, "waitlist")), ["Wait"]);
  assert.deepEqual(names(messageAudience(listed, "declined")), ["No"]);
  assert.deepEqual(names(messageAudience(listed, "not_declined")), ["Yes", "Maybe", "Wait", "Invited", "Texted", "Handed", "Unsent"]);
});

test("no reply yet is only guests who have the invitation: sent it, or opened a link", () => {
  assert.deepEqual(names(messageAudience(listed, "pending")), ["Invited", "Texted", "Handed"]);
});

test("a message goes only to the guests in the audience with an email address", () => {
  assert.deepEqual(names(messageRecipients(listed, "pending")), ["Invited", "Handed"]);
  assert.deepEqual(names(messageRecipients(listed, "declined")), ["No"]);
});

test("the counts say how many are in each audience and how many get the email", () => {
  const counts = audienceCounts(listed);
  assert.deepEqual(counts.pending, { total: 3, emailed: 2, stopped: 0 });
  assert.deepEqual(counts.going, { total: 1, emailed: 1, stopped: 0 });
  assert.deepEqual(counts.not_declined, { total: 7, emailed: 6, stopped: 0 });
  assert.deepEqual(Object.keys(counts), Object.keys(MESSAGE_AUDIENCES));
});

test("the dialog says how many in the audience have no email address", () => {
  assert.equal(noEmailNotice(3, 3), "");
  assert.equal(noEmailNotice(3, 2), "1 of them has no email address, so they won't get it.");
  assert.equal(noEmailNotice(5, 3), "2 of them have no email address, so they won't get it.");
  assert.equal(noEmailNotice(1, 0), "They have no email address, so they won't get it.");
  assert.equal(noEmailNotice(4, 0), "None of the 4 have an email address, so they won't get it.");
  assert.equal(noEmailNotice(0, 0), "");
});

test("only the known audiences, and not 'guest', can be chosen", () => {
  for (const audience of ["going", "going_maybe", "maybe", "pending", "waitlist", "declined", "not_declined"]) {
    assert.equal(isMessageAudience(audience), true, audience);
  }
  assert.equal(isMessageAudience("guest"), false);
  assert.equal(isMessageAudience("toString"), false);
  assert.equal(isMessageAudience(undefined), false);
});

test("messages to the wide audiences show on every link", () => {
  for (const audience of ["going", "going_maybe", "not_declined", null, undefined]) {
    assert.equal(updateShowsTo({ audience }, null), true, String(audience));
    assert.equal(postsForEveryone(audience), true, String(audience));
  }
});

test("a change notice shows on every link, whoever the host emailed it to", () => {
  for (const audience of ["going_maybe", "not_declined", "everyone"]) {
    assert.equal(updateShowsTo({ audience }, null), true, audience);
    assert.equal(updateShowsTo({ audience }, listed[2]), true, audience);
  }
});

test("a message to a narrower audience shows only on the links of guests in it now", () => {
  const nudge = { audience: "pending" };
  assert.equal(updateShowsTo(nudge, null), false);
  assert.equal(updateShowsTo(nudge, listed[4]), true);
  // Once they've replied, the nudge goes away.
  assert.equal(updateShowsTo(nudge, listed[0]), false);
  assert.equal(updateShowsTo({ audience: "declined" }, listed[2]), true);
  assert.equal(updateShowsTo({ audience: "declined" }, listed[0]), false);
  assert.equal(postsForEveryone("pending"), false);
});

test("a message to one guest shows only on that guest's link", () => {
  const note = { audience: "guest", guest_id: "invited" };
  assert.equal(updateShowsTo(note, listed[4]), true);
  assert.equal(updateShowsTo(note, listed[0]), false);
  assert.equal(updateShowsTo(note, null), false);
  assert.equal(updateShowsTo({ audience: "guest", guest_id: null }, listed[4]), false);
  // An audience this code doesn't know shows to nobody but the plain rules.
  assert.equal(updateShowsTo({ audience: "someday" }, listed[4]), false);
});

// ── Reminding guests who haven't replied ─────────────────────

test("the Remind button reaches invited guests with an email who haven't replied or been reminded today", () => {
  const at = Date.parse("2027-03-02T10:00:00Z");
  const guests = [
    { name: "Due", email: "a@example.com", invited_at: now, rsvp_status: "pending", reminded_at: null },
    { name: "Reminded yesterday", email: "b@example.com", invited_at: now, rsvp_status: "pending", reminded_at: "2027-03-01T09:00:00Z" },
    { name: "Reminded today", email: "c@example.com", invited_at: now, rsvp_status: "pending", reminded_at: "2027-03-02T08:00:00Z" },
    { name: "Replied", email: "d@example.com", invited_at: now, rsvp_status: "yes", reminded_at: null },
    { name: "Not sent", email: "e@example.com", invited_at: null, rsvp_status: "pending", reminded_at: null },
    { name: "Texted", email: null, invited_at: now, rsvp_status: "pending", reminded_at: null },
  ];
  assert.deepEqual(names(remindableGuests(guests, at)), ["Due", "Reminded yesterday"]);
  assert.deepEqual(names(unremindableGuests(guests)), ["Texted"]);
  // The host's copy of a guest with a private email shows it as null.
  assert.deepEqual(names(remindableGuests(guests, at, (g) => Boolean(g.email) && g.name !== "Due")), ["Reminded yesterday"]);
});

test("a nudge is due after the automatic reminder, or near the date, and never right after an email", () => {
  const event = { event_date: "2027-04-10", rsvp_by: null, time_zone: "America/Los_Angeles" };
  const invited = (at: string, reminded: string | null = null) => ({ name: "Boq", invited_at: at, reminded_at: reminded });
  const boq = invited("2027-03-01T18:00:00Z");
  const due = (on: string, changes: object = {}, guest = boq) =>
    guestsToNudge([guest], { ...event, ...changes }, Date.parse(`${on}T19:00:00Z`)).length === 1;

  // No reply-by date: a week after the last email, or once the event is within a week.
  assert.equal(due("2027-03-01"), false);
  assert.equal(due("2027-03-07"), false);
  assert.equal(due("2027-03-08"), true);
  assert.equal(due("2027-03-08", { event_date: null }), true);
  assert.equal(due("2027-03-10", {}, invited(boq.invited_at, "2027-03-08T20:00:00Z")), false);
  assert.equal(due("2027-04-02", {}, invited("2027-04-01T18:00:00Z")), false);
  assert.equal(due("2027-04-03", {}, invited("2027-04-02T18:00:00Z")), true);
  assert.equal(due("2027-04-03", {}, invited("2027-04-03T18:00:00Z")), false);

  // With one, Regibee's own reminder goes on March 25. The host is next.
  const replyBy = { rsvp_by: "2027-03-28" };
  assert.equal(due("2027-03-20", replyBy), false);
  assert.equal(due("2027-03-25", replyBy), false);
  assert.equal(due("2027-03-26", { ...replyBy, rsvp_reminded_for: "2027-03-28" }, invited(boq.invited_at, "2027-03-25T15:00:00Z")), true);
  assert.equal(due("2027-03-30", replyBy), true);
  // Turned off, the host is asked from that day.
  assert.equal(due("2027-03-24", { ...replyBy, auto_rsvp_reminder: false }), false);
  assert.equal(due("2027-03-25", { ...replyBy, auto_rsvp_reminder: false }), true);

  // Nobody needs a nudge for an event that's over or cancelled.
  assert.equal(due("2027-04-10"), true);
  assert.equal(due("2027-04-11"), false);
  assert.equal(due("2027-04-05", { cancelled_at: "2027-04-01T00:00:00Z" }), false);
});

test("a reminder note is trimmed, cut to length, and empty means none", () => {
  assert.equal(cleanReminderNote("  See you there!  "), "See you there!");
  assert.equal(cleanReminderNote("   "), null);
  assert.equal(cleanReminderNote(undefined), null);
  assert.equal(cleanReminderNote(42), null);
  assert.equal(cleanReminderNote("x".repeat(2000))?.length, MAX_REMINDER_NOTE_LENGTH);
});

test("the usual reminder note names the event, and an older app build's counts as usual", () => {
  assert.equal(defaultReminderNote("Game night"), "This is a reminder to please RSVP for Game night.");
  assert.equal(defaultReminderNote("Remi is one!"), "This is a reminder to please RSVP for Remi is one!");
  assert.equal(defaultReminderNote(undefined), "This is a reminder to please RSVP.");
  assert.equal(isUsualReminderNote("Hope you can make it! Let me know if you can come.", "Game night"), true);
  assert.equal(isUsualReminderNote(defaultReminderNote("Game night"), "Game night"), true);
  assert.equal(isUsualReminderNote("Bring a chair", "Game night"), false);
});

test("a cancellation skips requests to join, waiting or declined", () => {
  const guest = (rsvp_status: string) => ({ id: rsvp_status, name: rsvp_status, email: `${rsvp_status}@example.com`, invited_at: null, responded_at: "2027-03-01T10:00:00Z", rsvp_status });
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

test("guests whose address Regibee stopped emailing get no message, change notice or cancellation, and are counted apart", () => {
  const guests = [
    { id: "a", name: "A", email: "a@example.com", rsvp_status: "yes", invited_at: "2027-01-01T00:00:00Z" },
    { id: "b", name: "B", email: "b@example.com", rsvp_status: "yes", invited_at: "2027-01-01T00:00:00Z", email_stopped: true },
    { id: "c", name: "C", email: null, rsvp_status: "yes", invited_at: "2027-01-01T00:00:00Z" },
    { id: "d", name: "D", email: "d@example.com", rsvp_status: "no", invited_at: "2027-01-01T00:00:00Z", email_stopped: true },
  ];
  assert.deepEqual(
    messageRecipients(guests, "going").map((g) => g.id),
    ["a"],
  );
  assert.deepEqual(audienceCounts(guests).going, { total: 3, emailed: 1, stopped: 1 });
  assert.deepEqual(changeAudienceCounts(guests), { going_maybe: 1, not_declined: 1, everyone: 1 });
  assert.deepEqual(changeAudienceStopped(guests), { going_maybe: 1, not_declined: 1, everyone: 2 });

  const event = { event_date: null, time_zone: null };
  assert.deepEqual(
    cancellationRecipients(event, guests).map((g) => g.id),
    ["a"],
  );
  // The guest who said no wouldn't get the cancellation anyway.
  assert.equal(skippedForBounces(guests, (list) => cancellationRecipients(event, list)), 1);
  // Without email_stopped, as before, everyone with an address counts.
  assert.equal(skippedForBounces([{ email: "x@example.com" }], (list) => list), 0);
});

test("a guest with no address hears through their family, in one email for both", () => {
  const family = [
    { id: "maria", name: "Maria Garcia", household_id: "f", email: "m@example.com", rsvp_status: "pending", invited_at: "2027-01-01T00:00:00Z" },
    { id: "sofia", name: "Sofia Garcia", household_id: "f", email: null, rsvp_status: "pending", invited_at: "2027-01-01T00:00:00Z" },
    { id: "luis", name: "Luis Garcia", household_id: "f", email: "l@example.com", rsvp_status: "yes", invited_at: "2027-01-01T00:00:00Z" },
  ];
  const sent = messageRecipients(family, "pending");
  assert.deepEqual(
    sent.map((e) => [e.id, e.greeting, e.covers.map((c) => c.id)]),
    [
      ["maria", "Maria & Sofia", ["maria", "sofia"]],
      ["luis", "Luis & Sofia", ["sofia"]],
    ],
  );
  assert.deepEqual(audienceCounts(family).pending, { total: 2, emailed: 2, stopped: 0 });
});

// Where each update shows, for the host's Messages tab.
const reachGuests = [
  // Answered before the change on March 5.
  { id: "early", rsvp_status: "yes", responded_at: "2026-03-01T00:00:00Z", invited_at: "2026-02-01T00:00:00Z", created_at: "2026-02-01T00:00:00Z" },
  // Answered after it.
  { id: "late", rsvp_status: "maybe", responded_at: "2026-03-08T00:00:00Z", invited_at: "2026-02-01T00:00:00Z", created_at: "2026-02-01T00:00:00Z" },
  { id: "quiet", rsvp_status: "pending", responded_at: null, invited_at: null, created_at: "2026-02-01T00:00:00Z" },
];
const dateChange = { kind: "change" as const, body: "New date.", audience: "not_declined", created_at: "2026-03-05T00:00:00Z", recipients: 3 };

test("a change shows only to guests who answered before it, and nobody once they've all answered since", () => {
  const some = updateReach(dateChange, reachGuests)!;
  assert.deepEqual(some, { everyone: false, guests: 1 });
  assert.equal(updateReachText(some), "On 1 guest's invitation");
  assert.equal(deleteUpdateText(dateChange, some), "This update will be removed from 1 guest's invitation. Sent emails can't be deleted.");

  const none = updateReach(dateChange, reachGuests.slice(1))!;
  assert.equal(updateReachText(none), "Not on the invitation now");
  assert.equal(
    deleteUpdateText(dateChange, none),
    "No guest sees this update on the invitation now, so this only removes it from your list. Sent emails can't be deleted.",
  );
  assert.match(editUpdateText(dateChange, none), /^No guest sees this update/);
});

test("a host's message shows to everyone, to its audience, or to one guest", () => {
  const message = { kind: "message" as const, body: "Park out back.", created_at: "2026-03-05T00:00:00Z", recipients: 0 };
  const all = updateReach({ ...message, audience: "going" }, reachGuests)!;
  assert.equal(updateReachText(all), "On the invitation");
  assert.equal(deleteUpdateText(message, all), "This message will be removed from the invitation.");
  // The plain link shows no updates on an event that asks people to join.
  assert.deepEqual(updateReach({ ...message, audience: "going" }, reachGuests, { guestsOnly: true }), { everyone: false, guests: 3 });
  // "No reply yet" counts a guest the host never sent the invitation: their link still shows it.
  assert.deepEqual(updateReach({ ...message, audience: "pending" }, reachGuests), { everyone: false, guests: 1 });
  assert.deepEqual(updateReach({ ...message, audience: "guest", guest_id: "late" }, reachGuests), { everyone: false, guests: 1 });
});

test("a reminder and a message to a tag are never on the invitation", () => {
  assert.equal(updateReach({ ...dateChange, kind: "reminder", body: null }, reachGuests), null);
  assert.equal(updateReach({ ...dateChange, kind: "message", tag_name: "Family" }, reachGuests), null);
});

test("the reminder to reply goes on the day the host picked", () => {
  const event = { rsvp_by: "2026-03-07", time_zone: "America/Los_Angeles" };
  const now = new Date("2026-02-20T18:00:00Z");
  assert.equal(autoReminderDate(event, now), "2026-03-04");
  assert.equal(autoReminderDate({ ...event, rsvp_reminder_days: 7 }, now), "2026-02-28");
  // Something that isn't a number of days falls back to the usual 3.
  assert.equal(autoReminderDate({ ...event, rsvp_reminder_days: 0 }, now), "2026-03-04");
});

test("a message to picked guests shows on their links only, and a nudge to sign up on none", () => {
  const guest = (id: string) => ({ id, rsvp_status: "yes" });
  const picked = { audience: "picked", guest_ids: ["a", "b"] };
  assert.equal(updateShowsTo(picked, guest("a")), true);
  assert.equal(updateShowsTo(picked, guest("c")), false);
  assert.equal(updateShowsTo(picked, null), false);
  assert.equal(showsOnInvitation({ kind: "message", body: "Pick a dish.", audience: "no_signup" }), false);
  assert.equal(showsOnInvitation({ kind: "message", body: "Park out back.", audience: "picked" }), true);
});

test("the day-before reminder has a date only while it's still to come", () => {
  const event = { event_date: "2027-03-14", time_zone: "America/Los_Angeles" };
  assert.equal(dayBeforeReminderDate(event, null, "2027-03-01"), "2027-03-13");
  assert.equal(dayBeforeReminderDate(event, null, "2027-03-13"), "2027-03-13");
  assert.equal(dayBeforeReminderDate(event, null, "2027-03-14"), null);
  // It went already, earlier that day.
  assert.equal(dayBeforeReminderDate({ ...event, reminded_for: "2027-03-14" }, null, "2027-03-13"), null);
  assert.equal(dayBeforeReminderDate({ ...event, remind_day_before: false }, null, "2027-03-01"), null);
  assert.equal(dayBeforeReminderDate({ ...event, cancelled_at: "2027-03-01T10:00:00Z" }, null, "2027-03-01"), null);
  assert.equal(dayBeforeReminderDate({ ...event, event_date: null }, null, "2027-03-01"), null);
  // Mailed gifts have no get-together, so nobody is reminded.
  assert.equal(dayBeforeReminderDate(event, { mailed: true }, "2027-03-01"), null);
  assert.equal(dayBeforeReminderDate(event, { mailed: false }, "2027-03-01"), "2027-03-13");
});

test("the host picks how many days before the event its reminder goes", () => {
  const event = { event_date: "2027-03-14", time_zone: null, day_before_days: 7 };
  assert.equal(dayBeforeReminderDate(event, null, "2027-03-01"), "2027-03-07");
  assert.equal(dayBeforeReminderDate(event, null, "2027-03-07"), "2027-03-07");
  // That day has passed, as after the event moved closer, so it goes the day before.
  assert.equal(dayBeforeReminderDate(event, null, "2027-03-08"), "2027-03-13");
  // It went a week before, so it doesn't go again.
  assert.equal(dayBeforeReminderDate({ ...event, reminded_for: "2027-03-14" }, null, "2027-03-08"), null);
  for (const day_before_days of [null, undefined, 0, 31]) assert.equal(dayBeforeDays({ ...event, day_before_days }, "2027-01-01"), 1);
  assert.equal(dayBeforeSubject("Game night", 1), "Reminder: Game night is tomorrow");
  assert.equal(dayBeforeSubject("Game night", 7), "Reminder: Game night is in 7 days");
});
