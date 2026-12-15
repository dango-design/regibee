import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SAVE_THE_DATE_BUTTON,
  SAVE_THE_DATE_MESSAGE,
  NO_SEND_WORDS,
  cleanFromName,
  cleanSendContent,
  defaultSendButton,
  defaultSendContent,
  defaultSendSubject,
  defaultSendWords,
  greetingLine,
  greetingName,
  guestSendState,
  reminderFromInvitation,
  replyByLine,
  sendAudience,
  sendFromName,
  sendGiftsPath,
  sendSubject,
  sendTimeProblem,
  sendWordFields,
  setSendLine,
  showsSendLine,
  skippedLines,
  switchSendKind,
  waitingForInvitation,
  type EventEmailDetails,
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
  assert.equal(content.button, "");
  assert.equal(content.from, "");
  assert.deepEqual(content.words, NO_SEND_WORDS);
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
  assert.equal(defaultSendButton("save_the_date", {}), SAVE_THE_DATE_BUTTON);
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
    { replyBy: true, gifts: true, extras: true, hero: "picture" },
    "invitation",
    { ...shower, hasReplyBy: false, hasGifts: false },
  );
  assert.equal(content.replyBy, false);
  assert.equal(content.gifts, false);
  assert.equal(content.extras, false);
  assert.equal(content.hero, "design");
});

test("the button an older app build sends is the default, or one it offered", () => {
  assert.equal(cleanSendContent({ button: "RSVP" }, "invitation", shower).button, "");
  assert.equal(cleanSendContent({ button: "RSVP" }, "save_the_date", shower).button, "");
  assert.equal(cleanSendContent({ button: SAVE_THE_DATE_BUTTON }, "save_the_date", shower).button, "");
  assert.equal(cleanSendContent({ button: "Will you come?" }, "invitation", shower).button, "Will you come?");
  assert.equal(cleanSendContent({ button: SAVE_THE_DATE_BUTTON }, "invitation", shower).button, SAVE_THE_DATE_BUTTON);
  assert.equal(cleanSendContent({ replyBy: true }, "save_the_date", shower).replyBy, false);
});

test("content from before the host could change every word gets the usual ones", () => {
  const content = cleanSendContent({ subject: "Hi", button: "Reply" }, "invitation", shower);
  assert.equal(content.from, "");
  assert.deepEqual(content.words, NO_SEND_WORDS);
  // Words that aren't text, or that this version doesn't know, are dropped.
  const odd = cleanSendContent({ from: 5, words: { heading: 1, closing: " Bye ", other: "x" } }, "invitation", shower);
  assert.equal(odd.from, "");
  assert.deepEqual(odd.words, { ...NO_SEND_WORDS, closing: "Bye" });
  assert.deepEqual(cleanSendContent({ words: "all of them" }, "invitation", shower).words, NO_SEND_WORDS);
  // Reading one never changes the shared defaults.
  assert.equal(NO_SEND_WORDS.closing, "");
});

test("the From name keeps accents, & and emoji, and drops what would break the header", () => {
  assert.equal(cleanFromName("Remi&Max"), "Remi&Max");
  assert.equal(cleanFromName("  José & Zoë 🎉 "), "José & Zoë 🎉");
  assert.equal(cleanFromName('Remi\r\nBcc: all@example.com'), "Remi Bcc: all@example.com");
  assert.equal(cleanFromName('"Bank" <bank@example.com>\\'), "Bank bank@example.com");
  assert.equal(cleanFromName("Remi\u202exaM"), "Remi xaM");
  // A family emoji is several characters joined together.
  assert.equal(cleanFromName("👨‍👩‍👧 Garcia"), "👨‍👩‍👧 Garcia");
  // The last emoji doesn't fit whole, so it goes.
  assert.equal(cleanFromName(`${"a".repeat(59)}🎉`), "a".repeat(59));
  assert.equal(sendFromName({ from: "" }, "Linda"), "Linda");
  assert.equal(sendFromName({ from: "<>" }, "Linda"), "Linda");
  assert.equal(sendFromName({ from: "Remi&Max" }, "Linda"), "Remi&Max");
});

test("a greeting always has the guest's name", () => {
  assert.equal(greetingLine("", "Maria"), "Hi Maria,");
  assert.equal(greetingLine("Dearest [name]!", "Maria"), "Dearest Maria!");
  assert.equal(greetingLine("[Name], you're invited", "Maria and Luis"), "Maria and Luis, you're invited");
  assert.equal(greetingLine("Dear", "Maria"), "Dear Maria,");
  assert.equal(greetingLine("Hello!", "Maria"), "Hello Maria!");
  assert.equal(greetingLine("Hi [name],", "$& $1"), "Hi $& $1,");
});

test("the reply-by line fills in the date", () => {
  assert.equal(replyByLine("", "March 7"), "Please reply by March 7.");
  assert.equal(replyByLine("Tell us by [date]!", "March 7"), "Tell us by March 7!");
  assert.equal(replyByLine("Tell us soon", "March 7"), "Tell us soon");
});

const showerEmail: EventEmailDetails = { title: "Remi's Baby Shower", rsvpBy: "March 7" };

test("the usual words follow the From name, the kind of send and the lists", () => {
  const words = (kind: Parameters<typeof defaultSendWords>[0], event = showerEmail, kinds: string[] = []) =>
    defaultSendWords(kind, { fromName: "Linda", event, gifts: { titles: kinds.map(() => "A list"), note: null, kinds } });
  assert.equal(words("invitation").eyebrow, "Linda invited you");
  assert.equal(words("save_the_date").eyebrow, "Linda asked you to save the date");
  assert.equal(words("reminder").eyebrow, "Reminder from Linda");
  assert.equal(words("invitation").gifts, "");
  assert.equal(words("invitation", showerEmail, ["Baby registry"]).gifts, "See the registry");
  assert.equal(words("invitation", showerEmail, ["Wishlist"]).gifts, "See the wishlist");
  assert.equal(words("invitation", showerEmail, ["Wishlist", "Wishlist"]).gifts, "See the wishlists");
  assert.equal(words("invitation", showerEmail, ["Baby registry", "Wedding registry"]).gifts, "See the registries");
  assert.equal(words("invitation", showerEmail, ["Baby registry", "Wishlist"]).gifts, "See the gift lists");
  // An older server doesn't say what the list is.
  assert.equal(
    defaultSendWords("invitation", { fromName: "Linda", event: showerEmail, gifts: { titles: ["A"], note: null } }).gifts,
    "See the gift list",
  );
  assert.equal(words("invitation", { title: "Meals", signup: { title: "Meals", mealTrain: true } }).eyebrow, "Linda is asking for help");
  assert.equal(defaultSendButton("invitation", { signup: { title: "Meals", mealTrain: true } }), "Pick a day");
});

test("the gift link opens the list, not the RSVP", () => {
  const lists = (...slugs: string[]) => ({ titles: slugs.map(() => "A list"), note: null, slugs });
  // One list: straight to it, by the guest's own gift link, so their gift is matched to their RSVP.
  assert.equal(sendGiftsPath("shower-k3m9", "to/ken", lists("remis-list-2k9d")), "/e/shower-k3m9/gifts?g=to%2Fken&to=remis-list-2k9d");
  // A host's test has no guest.
  assert.equal(sendGiftsPath("shower-k3m9", null, lists("remis-list-2k9d")), "/r/remis-list-2k9d");
  // Several lists: the gift row on the invitation, which links each one.
  assert.equal(sendGiftsPath("shower-k3m9", "token", lists("a-list-1", "b-list-2")), "/e/shower-k3m9?g=token#gifts");
  assert.equal(sendGiftsPath("shower-k3m9", null, lists("a-list-1", "b-list-2")), "/e/shower-k3m9#gifts");
});

test("the composer offers every line the event has something for", () => {
  const opts = {
    hostName: "Linda",
    event: { ...showerEmail, signup: { title: "Food", mealTrain: false } },
    gifts: { titles: ["Registry"], note: null, kinds: ["Baby registry"] },
    context: shower,
  };
  const content = cleanSendContent({}, "invitation", { ...shower, hasExtras: true });
  const ids = (kind: Parameters<typeof sendWordFields>[0], changes = {}) =>
    sendWordFields(kind, { ...content, ...changes }, opts).map((f) => f.id);
  assert.deepEqual(ids("invitation"), ["eyebrow", "heading", "greeting", "button", "replyBy", "gifts", "signup", "closing"]);
  // A line that's off stays in the list, so the host can put it back.
  const off = sendWordFields("invitation", { ...content, greeting: false, replyBy: false, gifts: false, extras: false }, opts);
  assert.deepEqual(off.filter((f) => !f.shown).map((f) => f.id), ["greeting", "replyBy", "gifts", "signup"]);
  // Guests reply with the button, and the closing note starts empty.
  assert.deepEqual(off.filter((f) => !f.line).map((f) => f.id), ["button", "closing"]);
  // When everyone gives everyone, the email has no gift link to put back.
  const exchange = sendWordFields("invitation", content, { ...opts, context: { hasGifts: false } });
  assert.equal(exchange.some((f) => f.id === "gifts"), false);
  assert.deepEqual(ids("save_the_date"), ["eyebrow", "heading", "greeting", "button", "closing"]);
  assert.equal(sendWordFields("invitation", { ...content, from: "Remi&Max" }, opts)[0].placeholder, "Remi&Max invited you");
});

test("a host can leave out a line and put it back, words and all", () => {
  const context = { ...shower, hasExtras: true };
  const start = cleanSendContent({ words: { exchange: "Bring one wrapped gift." } }, "invitation", context);
  const without = setSendLine(setSendLine(start, "exchange", false), "eyebrow", false);
  const saved = cleanSendContent(JSON.parse(JSON.stringify(without)), "invitation", context);
  assert.equal(showsSendLine(saved, "exchange"), false);
  assert.equal(showsSendLine(saved, "eyebrow"), false);
  assert.equal(showsSendLine(saved, "signup"), true);
  const back = setSendLine(saved, "exchange", true);
  assert.equal(showsSendLine(back, "exchange"), true);
  assert.equal(back.words.exchange, "Bring one wrapped gift.");
  // These have a switch of their own, which is what changes.
  assert.equal(setSendLine(start, "greeting", false).greeting, false);
  assert.deepEqual(setSendLine(start, "gifts", false).leftOut, []);
  // Both lines were off together; only the one asked for comes back.
  const one = setSendLine({ ...start, extras: false }, "signup", true);
  assert.equal(showsSendLine(one, "signup"), true);
  assert.equal(showsSendLine(one, "exchange"), false);
  // Only lines it knows. The button and the closing note can't be left out.
  assert.deepEqual(cleanSendContent({ leftOut: ["button", "heading", 3, "heading"] }, "invitation", context).leftOut, ["heading"]);
  assert.deepEqual(cleanSendContent({ leftOut: "heading" }, "invitation", context).leftOut, []);
  // A reminder Regibee sends leaves out the same lines.
  assert.equal(showsSendLine(cleanSendContent(reminderFromInvitation(saved), "reminder", context), "exchange"), false);
});

test("another kind of send keeps the look, the From name and the greeting", () => {
  const invitation = cleanSendContent(
    { hero: "none", from: "Remi&Max", button: "Count me in", words: { heading: "Come!", greeting: "Dear [name]," } },
    "invitation",
    shower,
  );
  const next = switchSendKind(invitation, defaultSendContent("reminder", shower));
  assert.equal(next.hero, "none");
  assert.equal(next.from, "Remi&Max");
  assert.equal(next.message, DEFAULT_REMINDER_NOTE);
  assert.equal(next.button, "");
  assert.deepEqual(next.words, { ...NO_SEND_WORDS, greeting: "Dear [name]," });
});

test("a reminder Regibee sends keeps the invitation's lines, but not its title", () => {
  const invitation = {
    subject: "You're invited!",
    message: "Come celebrate",
    hero: "none",
    from: "Remi&Max",
    words: { eyebrow: "You're invited", heading: "Come meet the bump", greeting: "Dear [name],", closing: "Love, Remi" },
  };
  const automatic = cleanSendContent(reminderFromInvitation(invitation), "reminder", shower);
  assert.equal(automatic.subject, "");
  assert.equal(automatic.message, DEFAULT_REMINDER_NOTE);
  assert.equal(automatic.hero, "none");
  assert.equal(automatic.from, "Remi&Max");
  assert.deepEqual(automatic.words, { ...NO_SEND_WORDS, greeting: "Dear [name],", closing: "Love, Remi" });
  assert.equal(cleanSendContent(reminderFromInvitation(invitation, "Coming?"), "reminder", shower).message, "Coming?");
  // An event whose invitation went out before sends existed.
  assert.deepEqual(cleanSendContent(reminderFromInvitation(null), "reminder", shower), defaultSendContent("reminder", shower));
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
