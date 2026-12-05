import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SAVE_THE_DATE_BUTTON,
  SAVE_THE_DATE_MESSAGE,
  cleanSendContent,
  defaultSendContent,
  defaultSendSubject,
  greetingName,
  guestSendState,
  sendAudience,
  sendSubject,
  sendTimeProblem,
  skippedLines,
  waitingForInvitation,
  type SendContext,
} from "./event-sends.ts";
import { DEFAULT_REMINDER_NOTE } from "./event-updates.ts";

const shower: SendContext = {
  message: "Brunch and games!",
  hasPicture: false,
  hasReplyBy: true,
  hasGifts: true,
  giftsByDefault: true,
  hasExtras: false,
};

test("an invitation starts from the event's message, with its design on top", () => {
  const content = defaultSendContent("invitation", shower);
  assert.equal(content.message, "Brunch and games!");
  assert.equal(content.hero, "design");
  assert.equal(content.replyBy, true);
  assert.equal(content.gifts, true);
  assert.equal(content.extras, false);
  assert.equal(content.button, "RSVP");
});

test("an uploaded picture leads by default", () => {
  assert.equal(defaultSendContent("invitation", { ...shower, hasPicture: true }).hero, "picture");
});

test("the gift line is off by default where guests don't usually bring gifts", () => {
  assert.equal(defaultSendContent("invitation", { ...shower, giftsByDefault: false }).gifts, false);
});

test("a save the date has no RSVP, reply-by or gift lines", () => {
  const content = defaultSendContent("save_the_date", { ...shower, hasExtras: true });
  assert.equal(content.message, SAVE_THE_DATE_MESSAGE);
  assert.equal(content.replyBy, false);
  assert.equal(content.gifts, false);
  assert.equal(content.extras, false);
  assert.equal(content.button, SAVE_THE_DATE_BUTTON);
});

test("a reminder starts with the reminder note", () => {
  assert.equal(defaultSendContent("reminder", shower).message, DEFAULT_REMINDER_NOTE);
});

test("cleaning keeps known choices and drops the rest", () => {
  const content = cleanSendContent(
    { subject: "  You're invited!  ", hero: "none", replyBy: false, button: "Will you come?", extra: "x", greeting: "yes" },
    "invitation",
    shower,
  );
  assert.equal(content.subject, "You're invited!");
  assert.equal(content.hero, "none");
  assert.equal(content.replyBy, false);
  assert.equal(content.button, "Will you come?");
  assert.equal(content.greeting, true);
  assert.equal("extra" in content, false);
});

test("cleaning turns off lines the event can't show", () => {
  const content = cleanSendContent(
    { replyBy: true, gifts: true, extras: true, hero: "picture", button: "Click me" },
    "invitation",
    { ...shower, hasReplyBy: false, hasGifts: false },
  );
  assert.equal(content.replyBy, false);
  assert.equal(content.gifts, false);
  assert.equal(content.extras, false);
  assert.equal(content.hero, "design");
  assert.equal(content.button, "RSVP");
});

test("a save the date always says See the details", () => {
  assert.equal(cleanSendContent({ button: "RSVP", replyBy: true }, "save_the_date", shower).button, SAVE_THE_DATE_BUTTON);
  assert.equal(cleanSendContent({ replyBy: true }, "save_the_date", shower).replyBy, false);
});

test("cleaning cuts long words to length", () => {
  const content = cleanSendContent({ subject: "a".repeat(500), message: "b".repeat(5000) }, "invitation", shower);
  assert.equal(content.subject.length, 120);
  assert.equal(content.message.length, 2000);
});

test("the subject falls back to the default for its kind", () => {
  assert.equal(defaultSendSubject("invitation", "Christmas"), "You're invited: Christmas");
  assert.equal(defaultSendSubject("save_the_date", "Christmas"), "Save the date: Christmas");
  assert.equal(defaultSendSubject("reminder", "Christmas"), "Reminder: will you be at Christmas?");
  assert.equal(sendSubject("invitation", { subject: " " }, "Christmas"), "You're invited: Christmas");
  assert.equal(sendSubject("invitation", { subject: "Come!" }, "Christmas"), "Come!");
});

test("the greeting uses first names", () => {
  assert.equal(greetingName("Maria Garcia"), "Maria");
  assert.equal(greetingName("Maria & Luis Garcia"), "Maria and Luis");
  assert.equal(greetingName("Maria and Luis Garcia"), "Maria and Luis");
  assert.equal(greetingName("The Garcias"), "The Garcias");
  assert.equal(
    greetingName("Garcia family", [
      { name: "Maria Garcia" },
      { name: "Luis Garcia" },
      { name: "Leo Garcia", kid: true },
    ]),
    "Maria and Luis",
  );
  assert.equal(
    greetingName("Big family", [{ name: "Ana" }, { name: "Ben" }, { name: "Cy" }]),
    "Ana, Ben and Cy",
  );
  assert.equal(
    greetingName("Bigger family", [{ name: "Ana" }, { name: "Ben" }, { name: "Cy" }, { name: "Di" }]),
    "Ana, Ben and family",
  );
});

const guest = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  email: `${id}@example.com`,
  rsvp_status: "pending",
  ...extra,
});

test("a send skips guests it can't or shouldn't email", () => {
  const now = Date.parse("2026-12-05T12:00:00Z");
  const guests = [
    guest("a"),
    guest("b", { email: null }),
    guest("c", { email: null, email_hidden: true }),
    guest("d", { invite_method: "in_person" }),
    guest("e", { email_stopped: true }),
    guest("f", { rsvp_status: "yes" }),
    guest("g", { reminded_at: "2026-12-05T01:00:00Z" }),
    guest("h", { rsvp_status: "requested" }),
  ];
  const invitation = sendAudience("invitation", guests, now);
  assert.deepEqual(invitation.send.map((g) => g.id), ["a", "c", "f", "g"]);
  assert.deepEqual(invitation.skipped, { no_email: 1, stopped: 1, in_person: 1, replied: 0, reminded: 0 });

  const reminder = sendAudience("reminder", guests, now);
  assert.deepEqual(reminder.send.map((g) => g.id), ["a", "c"]);
  assert.equal(reminder.skipped.replied, 1);
  assert.equal(reminder.skipped.reminded, 1);
});

test("skipped lines say why, once each", () => {
  assert.deepEqual(skippedLines({ no_email: 2, stopped: 1, in_person: 1, replied: 0, reminded: 0 }), [
    "2 have no email address. Text them their link instead.",
    "1 is invited in person or by mail.",
    "1 address bounced twice, so Regibee stopped emailing it.",
  ]);
});

test("a scheduled time has to be ahead, and not too far", () => {
  const now = Date.parse("2026-12-05T12:00:00Z");
  assert.equal(sendTimeProblem("2026-12-06T09:00:00Z", now), null);
  assert.equal(sendTimeProblem("2026-12-05T11:00:00Z", now), "Pick a time later than now.");
  assert.equal(sendTimeProblem("2027-06-01T09:00:00Z", now), "Pick a time in the next 90 days.");
  assert.equal(sendTimeProblem("soon", now), "Pick a day and time.");
});

test("the guest list says what each guest was sent", () => {
  assert.deepEqual(guestSendState({ invited_at: null }), { label: "Not sent yet", at: null });
  assert.deepEqual(guestSendState({ invited_at: null, save_the_date_at: "2026-10-15T00:00:00Z" }), {
    label: "Save the date sent",
    at: "2026-10-15T00:00:00Z",
  });
  assert.deepEqual(guestSendState({ invited_at: "2026-11-15T00:00:00Z", save_the_date_at: "2026-10-15T00:00:00Z" }), {
    label: "Invited",
    at: "2026-11-15T00:00:00Z",
  });
  assert.equal(guestSendState({ invited_at: "2026-11-15T00:00:00Z", invite_method: "mail" }).label, "Invited by mail");
});

test("only a guest with just a save the date waits for the invitation", () => {
  assert.equal(waitingForInvitation({ invited_at: null, save_the_date_at: "x", rsvp_status: "pending" }), true);
  assert.equal(waitingForInvitation({ invited_at: "y", save_the_date_at: "x", rsvp_status: "pending" }), false);
  assert.equal(waitingForInvitation({ invited_at: null, save_the_date_at: "x", rsvp_status: "yes" }), false);
  assert.equal(waitingForInvitation({ invited_at: null, rsvp_status: "pending" }), false);
});
