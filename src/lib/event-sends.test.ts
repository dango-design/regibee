import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SAVE_THE_DATE_BUTTON,
  SAVE_THE_DATE_MESSAGE,
  NO_SEND_WORDS,
  cleanFromName,
  cleanSendContent,
  defaultGroup,
  defaultSendButton,
  defaultSendContent,
  defaultSendSubject,
  defaultSendWords,
  giftChoice,
  greetingLine,
  greetingName,
  hostsOnCard,
  guestsInGroup,
  isUnsentCopy,
  mayWriteSend,
  messagePosting,
  openSendContent,
  readSendTo,
  sendPurposes,
  guestSendState,
  reminderFromInvitation,
  replyHostIds,
  replyNames,
  replyByLine,
  sendAudience,
  sendForViewer,
  sendFromName,
  sendStart,
  sendGiftsPath,
  sendGroupOptions,
  sendSubject,
  sendTimeProblem,
  sendWordFields,
  setReplyHost,
  setGiftChoice,
  setSendLine,
  showsSendLine,
  skippedLines,
  switchSendKind,
  usualReminder,
  waitingForInvitation,
  type SendContent,
  type EventEmailDetails,
  type EventSendSummary,
  type SendContext,
  type SendGroup,
  type SendKind,
} from "./event-sends.ts";
import { defaultReminderNote } from "./event-updates.ts";

const shower: SendContext = {
  title: "Remi's Baby Shower",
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

test("where guests don't usually bring gifts, a list is mentioned and a note alone stays out", () => {
  const potluck = { ...shower, giftsByDefault: false };
  assert.equal(giftChoice(defaultSendContent("invitation", shower)), "link");
  assert.equal(giftChoice(defaultSendContent("invitation", { ...potluck, hasGiftLists: true })), "mention");
  assert.equal(giftChoice(defaultSendContent("invitation", { ...potluck, hasGiftLists: false })), "none");
  // An older server doesn't say whether there's a list.
  assert.equal(giftChoice(defaultSendContent("invitation", potluck)), "none");
});

test("the host's choice for the gift lists is kept, and older emails stay as they were", () => {
  const potluck = { ...shower, giftsByDefault: false, hasGiftLists: true };
  const start = defaultSendContent("invitation", shower);
  for (const choice of ["link", "mention", "none"] as const) {
    const saved = JSON.parse(JSON.stringify(setGiftChoice(start, choice)));
    assert.equal(giftChoice(cleanSendContent(saved, "invitation", shower)), choice);
    assert.equal(giftChoice(openSendContent(saved, "invitation", potluck)), choice);
    assert.equal(giftChoice(cleanSendContent(reminderFromInvitation(saved), "reminder", shower)), choice);
  }
  // From before the choice: on was a link to the list, and off was off.
  assert.equal(giftChoice(cleanSendContent({ gifts: true }, "invitation", potluck)), "link");
  assert.equal(giftChoice(cleanSendContent({ gifts: false }, "invitation", potluck)), "none");
  assert.equal(giftChoice(cleanSendContent({ gifts: true, giftsVia: "other" }, "invitation", potluck)), "link");
  // Leaving it out from "Change other words" and adding it back keeps how it was shown.
  const back = setSendLine(setSendLine(setGiftChoice(start, "mention"), "gifts", false), "gifts", true);
  assert.equal(giftChoice(back), "mention");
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
  const usual = defaultSendContent("reminder", shower);
  assert.equal(usual.message, "This is a reminder to please RSVP for Remi's Baby Shower.");
  // The note names the event, so there's no title over it. The host can put it back.
  assert.equal(showsSendLine(usual, "heading"), false);
  assert.equal(showsSendLine(setSendLine(usual, "heading", true), "heading"), true);
  assert.equal(showsSendLine(defaultSendContent("invitation", shower), "heading"), true);
});

test("a reminder keeps its title when it was saved with one, or has the host's own note", () => {
  const { leftOut: _, ...older } = defaultSendContent("reminder", shower);
  assert.equal(showsSendLine(cleanSendContent(older, "reminder", shower), "heading"), true);
  const invitation = { ...defaultSendContent("invitation", shower), leftOut: ["footer"] };
  const reminder = (message?: string) => cleanSendContent(reminderFromInvitation(invitation, message), "reminder", shower);
  assert.deepEqual(reminder().leftOut, ["heading", "footer"]);
  assert.deepEqual(reminder("Coming?").leftOut, ["footer"]);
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
  const mention = (...kinds: string[]) => words("invitation", showerEmail, kinds).giftsMention;
  assert.equal(mention(), "");
  assert.equal(mention("Baby registry"), "The registry is on the invitation");
  assert.equal(mention("Wishlist", "Wishlist"), "The wishlists are on the invitation");
  assert.equal(mention("Baby registry", "Wishlist"), "The gift lists are on the invitation");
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
  assert.equal(sendGiftsPath("shower-k3m9", "to/ken", lists("remis-list-2k9d"), "link"), "/e/shower-k3m9/gifts?g=to%2Fken&to=remis-list-2k9d");
  // A host's test has no guest.
  assert.equal(sendGiftsPath("shower-k3m9", null, lists("remis-list-2k9d"), "link"), "/r/remis-list-2k9d");
  // Several lists: the gift row on the invitation, which links each one.
  assert.equal(sendGiftsPath("shower-k3m9", "token", lists("a-list-1", "b-list-2"), "link"), "/e/shower-k3m9?g=token#gifts");
  assert.equal(sendGiftsPath("shower-k3m9", null, lists("a-list-1", "b-list-2"), "link"), "/e/shower-k3m9#gifts");
  // Only mentioned: the invitation, however many lists there are.
  assert.equal(sendGiftsPath("shower-k3m9", "token", lists("remis-list-2k9d"), "mention"), "/e/shower-k3m9?g=token#gifts");
  assert.equal(sendGiftsPath("shower-k3m9", null, lists("remis-list-2k9d"), "mention"), "/e/shower-k3m9#gifts");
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
  assert.deepEqual(ids("invitation"), ["eyebrow", "heading", "greeting", "button", "replyBy", "gifts", "signup", "closing", "footer"]);
  // A line that's off stays in the list, so the host can put it back.
  const off = sendWordFields("invitation", { ...content, greeting: false, replyBy: false, gifts: false, extras: false }, opts);
  assert.deepEqual(off.filter((f) => !f.shown).map((f) => f.id), ["greeting", "replyBy", "gifts", "signup"]);
  // A mention has words of its own, and leaves with the same switch.
  const mention = sendWordFields("invitation", { ...content, giftsVia: "mention" }, opts).find((f) => f.line === "gifts");
  assert.equal(mention?.id, "giftsMention");
  assert.equal(mention?.placeholder, "The registry is on the invitation");
  // Guests reply with the button, and the closing note starts empty.
  assert.deepEqual(off.filter((f) => !f.line).map((f) => f.id), ["button", "closing"]);
  // When everyone gives everyone, the email has no gift link to put back.
  const exchange = sendWordFields("invitation", content, { ...opts, context: { hasGifts: false } });
  assert.equal(exchange.some((f) => f.id === "gifts"), false);
  assert.deepEqual(ids("save_the_date"), ["eyebrow", "heading", "greeting", "button", "closing", "footer"]);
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

test("the Hosted by line can be reworded, left out and put back", () => {
  const event = { ...showerEmail, hostedBy: "Linda & Jo" };
  const of = (content: SendContent) =>
    sendWordFields("invitation", content, { hostName: "Linda & Jo", event, context: shower }).find((f) => f.id === "hosted");
  const start = cleanSendContent({ from: "Remi&Max", hero: "none" }, "invitation", shower);
  assert.equal(of(start)?.placeholder, "Hosted by Linda & Jo");
  assert.equal(of(start)?.line, "hosted");
  const without = cleanSendContent(setSendLine(start, "hosted", false), "invitation", shower);
  assert.equal(showsSendLine(without, "hosted"), false);
  assert.equal(of(without)?.shown, false);
  // It stays out when the host picks another kind, and in the reminder Regibee sends.
  assert.deepEqual(switchSendKind(without, defaultSendContent("reminder", shower)).leftOut, ["heading", "hosted"]);
  assert.equal(showsSendLine(cleanSendContent(reminderFromInvitation(without), "reminder", shower), "hosted"), false);
  // The From name says it already, so there's no line until the host writes one.
  const same = cleanSendContent({ hero: "none" }, "invitation", shower);
  assert.equal(of(same)?.placeholder, "");
  assert.equal(of(same)?.line, undefined);
  assert.equal(of({ ...same, words: { ...same.words, hosted: "Hosted with love" } })?.line, "hosted");
  // The design says it as well, so it can be left out of the picture.
  const design = { ...same, hero: "design" as const };
  assert.equal(of(design)?.line, "hosted");
  assert.equal(of(design)?.placeholder, "Hosted by Linda & Jo");
  assert.equal(hostsOnCard(design), true);
  assert.equal(hostsOnCard(setSendLine(design, "hosted", false)), false);
  assert.equal(hostsOnCard({ ...design, words: { ...design.words, hosted: "Hosted with love" } }), false);
});

function summary(partial: Partial<EventSendSummary> & Pick<EventSendSummary, "id" | "status">): EventSendSummary {
  return {
    kind: "invitation",
    content: cleanSendContent({ subject: partial.id }, partial.kind ?? "invitation", shower),
    guestIds: ["g1"],
    sendAt: null,
    sentAt: null,
    createdAt: "2026-02-01T00:00:00Z",
    sentCount: 0,
    emailCount: 0,
    error: null,
    automatic: false,
    delivered: 0,
    opened: 0,
    bounced: 0,
    ...partial,
  };
}

test("replies go to the sender, the hosts they pick, or nobody", () => {
  const hosts = [
    { id: "linda", name: "Linda" },
    { id: "jo", name: "Jo" },
  ];
  const ids = hosts.map((h) => h.id);
  const start = cleanSendContent({}, "invitation", shower);
  assert.deepEqual(replyHostIds(start, "linda", ids), ["linda"]);
  const both = setReplyHost(start, "jo", true, "linda", ids);
  assert.deepEqual(both.replyTo, ["linda", "jo"]);
  // Only the sender is the usual, so another host who sends it next gets their own replies.
  assert.equal(setReplyHost(both, "jo", false, "linda", ids).replyTo, null);
  const nobody = cleanSendContent(setReplyHost(start, "linda", false, "linda", ids), "invitation", shower);
  assert.deepEqual(replyHostIds(nobody, "linda", ids), []);
  // Jo stopped hosting. Nobody left means the sender, not nobody.
  assert.deepEqual(replyHostIds({ replyTo: ["jo"] }, "linda", ["linda"]), ["linda"]);
  assert.deepEqual(cleanSendContent({ replyTo: ["jo", "jo", 3] }, "invitation", shower).replyTo, ["jo"]);
  assert.equal(cleanSendContent({ replyTo: "jo" }, "invitation", shower).replyTo, null);
  // The choice goes along to another kind, and to Regibee's own reminder.
  assert.deepEqual(switchSendKind(nobody, defaultSendContent("reminder", shower)).replyTo, []);
  assert.deepEqual(cleanSendContent(reminderFromInvitation(nobody), "reminder", shower).replyTo, []);

  const footer = (content: SendContent, kind: Parameters<typeof defaultSendWords>[0] = "invitation") =>
    defaultSendWords(kind, {
      fromName: "Remi&Max",
      hostName: "Linda & Jo",
      event: showerEmail,
      replyNames: replyNames(content, "linda", hosts),
    }).footer;
  assert.equal(footer(start), "This link is just for you. Reply to reach Linda & Jo, who invited you on Regibee.");
  assert.equal(footer(start, "save_the_date"), "This link is just for you. Reply to reach Linda & Jo, who sent this on Regibee.");
  assert.equal(
    footer({ ...start, replyTo: ["jo"] }),
    "This link is just for you. Reply to reach Jo. Linda & Jo invited you on Regibee.",
  );
  assert.equal(footer(nobody), "This link is just for you. Linda & Jo invited you on Regibee. Replies to this email won't reach them.");
});

test("the last line can be reworded or left out", () => {
  const start = cleanSendContent({ words: { footer: "See you there!" } }, "invitation", shower);
  assert.equal(start.words.footer, "See you there!");
  const without = cleanSendContent(setSendLine(start, "footer", false), "invitation", shower);
  assert.equal(showsSendLine(without, "footer"), false);
  assert.equal(switchSendKind(without, defaultSendContent("reminder", shower)).leftOut.includes("footer"), true);
});

test("the next email opens exactly as the host last left it", () => {
  const content = cleanSendContent(
    setSendLine({ ...defaultSendContent("invitation", shower), from: "Remi&Max", gifts: false, message: "" }, "eyebrow", false),
    "invitation",
    shower,
  );
  const old = summary({ id: "old", status: "sent", sentAt: "2026-02-02T00:00:00Z" });
  const sent = summary({ id: "sent", status: "sent", sentAt: "2026-02-03T00:00:00Z", content });
  assert.deepEqual(sendStart("invitation", [old, sent], shower), { content, draftId: null, own: true });

  // One waiting to go, or in its undo wait, counts already.
  const waiting = summary({ id: "waiting", status: "scheduled", updatedAt: "2026-02-04T00:00:00Z" });
  assert.equal(sendStart("invitation", [waiting, sent], shower).content.subject, "waiting");
  // So does a draft for some guests, which stays theirs.
  const forSome = summary({ id: "forSome", status: "draft", updatedAt: "2026-02-05T00:00:00Z" });
  assert.equal(sendStart("invitation", [forSome, waiting, sent], shower).content.subject, "forSome");
  assert.equal(sendStart("invitation", [forSome, waiting, sent], shower).draftId, null);
  // What the host changed and didn't send comes first, and sending takes its place.
  const unsent = summary({ id: "unsent", status: "draft", guestIds: [] });
  assert.equal(sendStart("invitation", [forSome, waiting, sent, unsent], shower).draftId, "unsent");
});

test("a line the event gained since shows, and one the host left out stays out", () => {
  const none = { ...shower, hasReplyBy: false, hasGifts: false, hasExtras: false, hasSignup: false, hasExchange: false };
  const all = { ...shower, hasReplyBy: true, hasGifts: true, hasExtras: true, hasSignup: true, hasExchange: true };
  const lines = (content: SendContent) =>
    (["replyBy", "gifts", "signup", "exchange"] as const).filter((line) => showsSendLine(content, line));
  const saved = (content: SendContent, context: SendContext) => cleanSendContent(JSON.parse(JSON.stringify(content)), "invitation", context);

  // Sent before the event had any of them.
  const bare = saved(defaultSendContent("invitation", none), none);
  assert.deepEqual(lines(openSendContent(bare, "invitation", all)), ["replyBy", "gifts", "signup", "exchange"]);
  // The email that went out stays as it was.
  assert.deepEqual(lines(cleanSendContent(bare, "invitation", all)), []);
  // Only the sign-up sheet came, then the gift exchange.
  const signups = { ...none, hasExtras: true, hasSignup: true };
  const withSignups = openSendContent(bare, "invitation", signups);
  assert.deepEqual(lines(withSignups), ["signup"]);
  assert.deepEqual(lines(openSendContent(saved(withSignups, signups), "invitation", all)), ["replyBy", "gifts", "signup", "exchange"]);

  // The host left these out, so they stay out however often it opens.
  const without = saved(setSendLine(setSendLine(defaultSendContent("invitation", all), "replyBy", false), "signup", false), all);
  const opened = openSendContent(without, "invitation", all);
  assert.deepEqual(lines(opened), ["gifts", "exchange"]);
  assert.deepEqual(lines(openSendContent(saved(opened, all), "invitation", all)), ["gifts", "exchange"]);

  // Never a line a new email wouldn't show: gifts at an event that has none by default, or any on a save the date.
  assert.equal(openSendContent(bare, "invitation", { ...all, giftsByDefault: false }).gifts, false);
  // A list added to a potluck is mentioned in the next email.
  const potluck = { ...none, giftsByDefault: false };
  const first = saved(defaultSendContent("invitation", potluck), potluck);
  assert.equal(giftChoice(openSendContent(first, "invitation", { ...potluck, hasGifts: true, hasGiftLists: true })), "mention");
  assert.deepEqual(lines(openSendContent(defaultSendContent("save_the_date", none), "save_the_date", all)), []);
  // An email from before this was kept can't say why a line is off.
  const { offered: _offered, ...older } = bare;
  assert.deepEqual(lines(openSendContent(older, "invitation", all)), []);
});

test("a kind the host hasn't written yet starts from the usual words", () => {
  assert.deepEqual(sendStart("invitation", [], shower), {
    content: defaultSendContent("invitation", shower),
    draftId: null,
    own: false,
  });
  // The first reminder looks like the one Regibee sends.
  const content = cleanSendContent({ hero: "none", from: "Remi&Max", subject: "Come!", message: "Cake" }, "invitation", shower);
  const invitation = summary({ id: "i", status: "sent", sentAt: "2026-02-03T00:00:00Z", content });
  const reminder = sendStart("reminder", [invitation], shower);
  assert.deepEqual(reminder.content, openSendContent(reminderFromInvitation(content), "reminder", shower));
  assert.equal(reminder.content.message, defaultReminderNote(shower.title));
  // Regibee's own reminder isn't the host's.
  const automatic = summary({ id: "auto", kind: "reminder", status: "sent", automatic: true, sentAt: "2026-02-04T00:00:00Z" });
  assert.equal(sendStart("reminder", [automatic, invitation], shower).own, false);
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
  assert.equal(next.message, defaultReminderNote(shower.title));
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
  assert.equal(automatic.message, defaultReminderNote(shower.title));
  assert.equal(automatic.hero, "none");
  assert.equal(automatic.from, "Remi&Max");
  assert.deepEqual(automatic.words, { ...NO_SEND_WORDS, greeting: "Dear [name],", closing: "Love, Remi" });
  assert.equal(cleanSendContent(reminderFromInvitation(invitation, "Coming?"), "reminder", shower).message, "Coming?");
  // An event whose invitation went out before sends existed.
  assert.deepEqual(openSendContent(reminderFromInvitation(null), "reminder", shower), defaultSendContent("reminder", shower));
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

// ── Messages and groups ──────────────────────────────────────

const messageContext = shower;

const summaryOf = (kind: SendKind, content: SendContent): EventSendSummary => ({
  id: "s",
  kind,
  status: "sent",
  content,
  guestIds: ["a"],
  sendAt: null,
  sentAt: "2026-02-10T18:00:00Z",
  createdAt: "2026-02-10T18:00:00Z",
  sentCount: 1,
  emailCount: 1,
  error: null,
  automatic: false,
  delivered: 0,
  opened: 0,
  bounced: 0,
});

test("a message starts as the host's words alone, from the same sender as the last email", () => {
  const last = { ...defaultSendContent("invitation", messageContext), from: "Linda", message: "Come!", replyTo: ["x"] };
  const started = sendStart("message", [summaryOf("invitation", last)], messageContext);
  assert.equal(started.draftId, null);
  assert.equal(started.content.from, "Linda");
  assert.deepEqual(started.content.replyTo, ["x"]);
  assert.equal(started.content.message, "");
  assert.equal(started.content.hero, "none");
  assert.equal(started.content.details, false);
  assert.equal(defaultSendSubject("message", "Tea"), "About Tea");
  assert.equal(defaultSendButton("message", {}), "See the invitation");
  // It never starts from another message's words.
  const another = { ...defaultSendContent("message", messageContext), message: "Park out back." };
  assert.equal(sendStart("message", [summaryOf("message", another)], messageContext).content.message, "");
});

test("a message can be longer than an invitation's", () => {
  const long = "a".repeat(6000);
  assert.equal(cleanSendContent({ message: long }, "message", messageContext).message.length, 5000);
  assert.equal(cleanSendContent({ message: long }, "invitation", messageContext).message.length, 2000);
});

test("a group is worked out from the guests as they are now", () => {
  const guests = [
    { id: "a", rsvp_status: "yes", tag_ids: ["family"] },
    { id: "b", rsvp_status: "maybe" },
    { id: "c", rsvp_status: "pending", invited_at: "2026-02-01T00:00:00Z" },
    { id: "d", rsvp_status: "pending", invited_at: null },
    { id: "e", rsvp_status: "requested" },
  ];
  const ids = (group: SendGroup, tagId: string | null = null, signedUp: string[] = []) =>
    guestsInGroup({ group, tagId }, guests, new Set(signedUp)).map((g) => g.id);
  assert.deepEqual(ids("going"), ["a"]);
  assert.deepEqual(ids("pending"), ["c"]);
  assert.deepEqual(ids("going_maybe", "family"), ["a"]);
  assert.deepEqual(ids("no_signup", null, ["a"]), ["b"]);
});

test("one person signing up counts for their whole family", () => {
  const guests = [
    { id: "mom", rsvp_status: "yes", household_id: "h" },
    { id: "kid", rsvp_status: "yes", household_id: "h" },
    { id: "solo", rsvp_status: "yes" },
  ];
  assert.deepEqual(guestsInGroup({ group: "no_signup", tagId: null }, guests, new Set(["mom"])).map((g) => g.id), ["solo"]);
});

test("a message shows on the invitation for who it was for", () => {
  assert.equal(messagePosting({ group: "going", tagId: null }), "everyone");
  assert.equal(messagePosting({ group: "pending", tagId: null }), "guests");
  assert.equal(messagePosting({ group: "going", tagId: "t" }), "nowhere");
  assert.equal(messagePosting({ group: "no_signup", tagId: null }), "nowhere");
  assert.equal(messagePosting(null), "guests");
});

test("a group from the database or an older page is checked", () => {
  assert.deepEqual(readSendTo({ group: "going" }), { group: "going", tagId: null });
  assert.equal(readSendTo({ group: "everyone on earth" }), null);
  assert.equal(readSendTo(null), null);
});

test("a message reaches guests invited in person, and an invitation doesn't", () => {
  const guest = { id: "a", email: "a@example.com", rsvp_status: "yes", invite_method: "in_person" };
  assert.equal(sendAudience("message", [guest]).send.length, 1);
  assert.equal(sendAudience("invitation", [guest]).send.length, 0);
});

test("a message or a send to a group is a draft of its own, not the copy the next email opens with", () => {
  assert.equal(isUnsentCopy({ status: "draft", guestIds: [], kind: "invitation" }), true);
  assert.equal(isUnsentCopy({ status: "draft", guestIds: [], kind: "message" }), false);
  assert.equal(isUnsentCopy({ status: "draft", guestIds: [], kind: "reminder", to: { group: "pending", tagId: null } }), false);
});

test("only an event with a sign-up sheet offers a reminder to sign up", () => {
  assert.equal(sendPurposes({ signup: null }).some((p) => p.id === "signup"), false);
  assert.equal(sendPurposes({ signup: { title: "Food", mealTrain: false } }).some((p) => p.id === "signup"), true);
  assert.equal(sendPurposes({ signup: { title: "Meals", mealTrain: true } }).some((p) => p.id === "signup"), false);
});

test("a message starts with the people going, and a reminder with the people who haven't replied", () => {
  const going = [{ rsvp_status: "yes" }, { rsvp_status: "pending" }];
  assert.deepEqual(defaultGroup("message", going), { group: "going", tagId: null });
  assert.deepEqual(defaultGroup("message", [{ rsvp_status: "pending" }]), { group: "not_declined", tagId: null });
  assert.deepEqual(defaultGroup("reminder", going), { group: "pending", tagId: null });
  // The host picks an invitation's guests by name.
  assert.equal(defaultGroup("invitation", going), null);
});

test("only an event with a sign-up sheet offers the guests who haven't signed up", () => {
  assert.deepEqual(sendGroupOptions("reminder", true, undefined), ["pending"]);
  assert.equal(sendGroupOptions("message", false, undefined).includes("no_signup"), false);
  assert.equal(sendGroupOptions("message", true, undefined).includes("no_signup"), true);
  // A draft for them still shows its group once the sheet is gone.
  assert.equal(sendGroupOptions("message", false, "no_signup").includes("no_signup"), true);
});

test("the reminder Regibee sends looks like the latest invitation, with the usual note", () => {
  assert.equal(usualReminder([], shower).message, defaultReminderNote(shower.title));
  const sent = (id: string, sentAt: string, hero: "none" | "design") =>
    ({
      id,
      kind: "invitation",
      status: "sent",
      sentAt,
      createdAt: sentAt,
      guestIds: ["g1"],
      content: { ...defaultSendContent("invitation", shower), hero },
    }) as unknown as EventSendSummary;
  const reminder = usualReminder([sent("new", "2026-02-02T10:00:00Z", "none"), sent("old", "2026-01-02T10:00:00Z", "design")], shower);
  assert.equal(reminder.hero, "none");
  assert.equal(reminder.message, defaultReminderNote(shower.title));
});

test("a co-host who can only add guests changes only the emails they wrote", () => {
  const viewer = { id: "me", role: "add_guests" as const };
  const theirs = { createdBy: "owner", ownGuestsOnly: false, kind: "invitation" as const };
  const mine = { createdBy: "me", ownGuestsOnly: true, kind: "invitation" as const };
  assert.deepEqual(sendForViewer(viewer, { ...mine, status: "draft" }), { can_change: true, not_a_start: false });
  // They start from the invitation the host sent, but never take over the host's draft.
  assert.deepEqual(sendForViewer(viewer, { ...theirs, status: "sent" }), { can_change: false, not_a_start: false });
  assert.deepEqual(sendForViewer(viewer, { ...theirs, status: "draft" }), { can_change: false, not_a_start: true });
  assert.equal(sendForViewer({ id: "venue", role: "view" }, { ...theirs, status: "draft" }).can_change, false);
  // A message or a group send they wrote while they managed every guest isn't theirs anymore.
  assert.equal(sendForViewer(viewer, { ...mine, kind: "message", status: "draft" }).can_change, false);
  assert.equal(sendForViewer(viewer, { ...mine, kind: "reminder", to: { group: "pending", tagId: null }, status: "draft" }).can_change, false);
});

test("a co-host who can only add guests writes no messages and emails no groups", () => {
  const pending = { group: "pending" as const, tagId: null };
  for (const kind of ["invitation", "save_the_date", "reminder"] as const) {
    assert.equal(mayWriteSend("add_guests", { kind }), true);
    assert.equal(mayWriteSend("add_guests", { kind, to: pending }), false);
    assert.equal(mayWriteSend("view", { kind }), false);
  }
  assert.equal(mayWriteSend("add_guests", { kind: "message" }), false);
  for (const role of ["manage_guests", "edit", "owner"] as const) {
    assert.equal(mayWriteSend(role, { kind: "message", to: pending }), true);
  }
  const signup = { title: "Food", mealTrain: false };
  assert.deepEqual(sendPurposes({ signup }, "add_guests").map((p) => p.id), ["invitation", "reminder", "save_the_date"]);
  assert.equal(sendPurposes({ signup }, "manage_guests").length, 5);
});

test("nobody else's next email starts from one a co-host sent to their own guests", () => {
  const limited = { createdBy: "co-host", ownGuestsOnly: true, kind: "invitation" as const, status: "sent" as const };
  assert.deepEqual(sendForViewer({ id: "owner", role: "owner" }, limited), { can_change: true, not_a_start: true });
  assert.equal(sendForViewer({ id: "other", role: "add_guests" }, limited).not_a_start, true);

  const send = (id: string, sentAt: string, extra: Partial<EventSendSummary> = {}) =>
    ({
      id,
      kind: "invitation",
      status: "sent",
      content: { ...defaultSendContent("invitation", shower), subject: id },
      guestIds: ["g1"],
      sentAt,
      createdAt: sentAt,
      automatic: false,
      ...extra,
    }) as EventSendSummary;
  const owners = send("owners", "2026-02-01T00:00:00Z");
  const coHosts = send("co-hosts", "2026-02-02T00:00:00Z", { not_a_start: true });
  assert.equal(sendStart("invitation", [coHosts, owners], shower).content.subject, "owners");
  // Nor do a message's sender and the reminder Regibee sends.
  const from = (s: EventSendSummary, name: string) => ({ ...s, content: { ...s.content, from: name } });
  const both = [from(coHosts, "Co-host"), from(owners, "Owner")];
  assert.equal(sendStart("message", both, shower).content.from, "Owner");
  assert.equal(usualReminder(both, shower).from, "Owner");
});

test("a saved reminder with the old usual words gets the new ones, and keeps what the host changed", () => {
  const context = { ...shower, title: "Game night" };
  const old = { message: "Hope you can make it! Let me know if you can come.", button: "Tell us", leftOut: [] };
  const opened = openSendContent(old, "reminder", context);
  assert.equal(opened.message, "This is a reminder to please RSVP for Game night.");
  assert.equal(opened.button, "Tell us");
  assert.ok(opened.leftOut.includes("heading"));
  // Their own title stays, and so do their own words.
  assert.ok(!openSendContent({ ...old, words: { heading: "Last call" } }, "reminder", context).leftOut.includes("heading"));
  const own = openSendContent({ ...old, message: "Let us know by Friday." }, "reminder", context);
  assert.equal(own.message, "Let us know by Friday.");
  assert.ok(!own.leftOut.includes("heading"));
});
