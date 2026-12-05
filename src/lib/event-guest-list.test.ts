import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildFeed,
  cleanComment,
  commentAnswer,
  commentsSummary,
  feedRsvpSentences,
  guestListCounts,
  guestListName,
  guestListShows,
  guestListSummary,
  invitationGuestList,
  MAX_COMMENT_LENGTH,
  seesGuestNames,
} from "./event-guest-list.ts";
import { cleanPhone, formatPhone, smsLink, smsPlatform, textInviteMessage, textQueue } from "./text-invites.ts";

const guests = [
  { id: "a", name: "Maya", rsvp_status: "yes", party_size: 3 },
  { id: "b", name: "Leo", rsvp_status: "maybe", party_size: 1 },
  { id: "c", name: "Ana", rsvp_status: "yes", party_size: 1 },
  { id: "d", name: "Sam", rsvp_status: "waitlist", party_size: 2 },
  { id: "e", name: "Kai", rsvp_status: "no", party_size: 0 },
];

test("guests on their own link see names, with themselves first", () => {
  const list = invitationGuestList(guests, { you: "c", showNames: true });
  assert.equal(list.goingCount, 4);
  assert.equal(list.waitlistCount, 2);
  assert.deepEqual(
    list.going?.map((g) => guestListName(g)),
    ["Ana (you)", "Maya +2"],
  );
  assert.deepEqual(
    list.maybe?.map((g) => g.name),
    ["Leo"],
  );
});

test("someone on the plain link sees only how many are going", () => {
  const list = invitationGuestList(guests, { you: null, showNames: false });
  assert.equal(list.going, null);
  assert.equal(list.maybe, null);
  assert.equal(list.goingCount, 4);
});

test("the host picks which answers the guest list shows", () => {
  const going = invitationGuestList(guests, { you: null, showNames: true, shows: "going" });
  assert.equal(going.maybe, null);
  assert.equal(going.cantGo, undefined);
  assert.equal(guestListCounts(going), "4 going · 2 on the waitlist");

  const all = invitationGuestList(guests, { you: null, showNames: true, shows: "all" });
  assert.deepEqual(all.cantGo?.map((g) => g.name), ["Kai"]);
  assert.equal(guestListCounts(all), "4 going · 1 maybe · 1 can't go · 2 on the waitlist");
});

test("an event saved before the choice shows going and maybe", () => {
  assert.equal(guestListShows({}), "going_maybe");
  assert.equal(guestListShows({ guest_list_shows: "nonsense" }), "going_maybe");
  assert.equal(guestListShows({ guest_list_shows: "all" }), "all");
});

test("names wait for an answer only when the host asks", () => {
  assert.equal(seesGuestNames({ isHost: false, guestStatus: "pending", afterRsvp: false }), true);
  assert.equal(seesGuestNames({ isHost: false, guestStatus: "pending", afterRsvp: true }), false);
  assert.equal(seesGuestNames({ isHost: false, guestStatus: "no", afterRsvp: true }), true);
  assert.equal(seesGuestNames({ isHost: true, guestStatus: null, afterRsvp: true }), true);
  assert.equal(seesGuestNames({ isHost: false, guestStatus: null, afterRsvp: false }), false);
  assert.equal(seesGuestNames({ isHost: false, guestStatus: "requested", afterRsvp: false }), false);
  const waiting = invitationGuestList(guests, { you: "e", showNames: false, afterRsvp: true });
  assert.equal(waiting.afterRsvp, true);
  assert.equal(waiting.going, null);
});

test("the host's settings say what each choice is", () => {
  assert.equal(guestListSummary({ show_guest_list: false }), "Off");
  assert.equal(guestListSummary({ show_guest_list: true }), "Going and maybe");
  assert.equal(guestListSummary({ show_guest_list: true, guest_list_shows: "going", guest_list_after_rsvp: true }), "Going, after they RSVP");
  assert.equal(commentsSummary({ allow_comments: true, show_guest_list: true }), "On, with RSVPs");
  assert.equal(commentsSummary({ allow_comments: true, show_guest_list: false, feed_times: false }), "On, no times");
});

const comment = (id: string, at: string) => ({ id, name: "Ana", body: "Yay", created_at: at, fromHost: false, mine: false });
const rsvp = (name: string, status: "yes" | "maybe" | "no", at: string, isYou = false) => ({ name, status, isYou, at });

test("answers in a row share one line between comments, newest first", () => {
  const feed = buildFeed(
    [comment("c1", "2027-03-05T10:00:00Z"), comment("c2", "2027-03-01T10:00:00Z")],
    [rsvp("Maya", "yes", "2027-03-04T10:00:00Z"), rsvp("Leo", "no", "2027-03-03T10:00:00Z"), rsvp("Sam", "yes", "2027-02-28T10:00:00Z")],
    { showTimes: true },
  );
  assert.deepEqual(
    feed.map((item) => (item.kind === "comment" ? item.comment.id : item.rsvps.map((r) => r.name).join("+"))),
    ["c1", "Maya+Leo", "c2", "Sam"],
  );
  assert.equal(feed[1].kind === "rsvps" && feed[1].created_at, "2027-03-04T10:00:00Z");
});

test("with times hidden, nothing in the feed keeps its time", () => {
  const feed = buildFeed([comment("c1", "2027-03-05T10:00:00Z")], [rsvp("Maya", "yes", "2027-03-04T10:00:00Z")], {
    showTimes: false,
  });
  for (const item of feed) assert.equal(item.kind === "comment" ? item.comment.created_at : item.created_at, null);
});

test("a line of answers reads as sentences, going first", () => {
  assert.deepEqual(feedRsvpSentences([rsvp("Leo", "no", ""), rsvp("Maya", "yes", "")]), ["Maya is going", "Leo can't go"]);
  assert.deepEqual(feedRsvpSentences([rsvp("Me", "yes", "", true)]), ["You're going"]);
  assert.deepEqual(feedRsvpSentences([rsvp("Me", "yes", "", true), rsvp("Maya", "yes", "")]), ["You and Maya are going"]);
  assert.deepEqual(
    feedRsvpSentences(["A", "B", "C", "D"].map((n) => rsvp(n, "maybe", ""))),
    ["A, B and 2 others might go"],
  );
});

test("a comment posted with a waitlisted yes gets no tag", () => {
  assert.equal(commentAnswer("yes"), "yes");
  assert.equal(commentAnswer("waitlist"), null);
});

test("a comment must have words and fit", () => {
  assert.deepEqual(cleanComment("  hi  "), { body: "hi" });
  assert.ok("error" in cleanComment("   "));
  assert.ok("error" in cleanComment("x".repeat(MAX_COMMENT_LENGTH + 1)));
  assert.deepEqual(cleanComment("a\n\n\n\nb"), { body: "a\n\nb" });
});

test("phone numbers keep only digits and a leading plus", () => {
  assert.equal(cleanPhone(""), null);
  assert.equal(cleanPhone("(415) 555-0134"), "4155550134");
  assert.equal(cleanPhone("+44 20 7946 0958"), "+442079460958");
  assert.equal(cleanPhone("123"), "invalid");
  assert.equal(formatPhone("+14155550134"), "(415) 555-0134");
  assert.equal(formatPhone("+442079460958"), "+442079460958");
});

test("a text invite opens the messaging app with the guest's link", () => {
  const body = textInviteMessage({ eventTitle: "Game night", hostName: "Jo", url: "https://regibee.com/e/x?g=t" });
  assert.equal(body, "Jo invited you to Game night! RSVP here: https://regibee.com/e/x?g=t");
  assert.equal(
    textInviteMessage({ eventTitle: "Game night", hostName: null, url: "u" }),
    "You're invited to Game night! RSVP here: u",
  );
  assert.equal(smsLink("4155550134", "hi there", "ios"), "sms:4155550134&body=hi%20there");
  assert.equal(smsLink("4155550134", "hi", "android"), "sms:4155550134?body=hi");
  assert.equal(smsLink(null, "hi", "ios"), "sms:&body=hi");
  assert.equal(smsPlatform("Mozilla/5.0 (Linux; Android 14; Pixel 8)"), "android");
  assert.equal(smsPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"), "ios");
});

test("Text invitations walks through guests with a number who haven't been invited or answered", () => {
  const list = [
    { id: "a", phone: "4155550134", invited_at: null, rsvp_status: "pending" },
    { id: "b", phone: null, invited_at: null, rsvp_status: "pending" },
    { id: "c", phone: "4155550135", invited_at: "2026-11-01T00:00:00Z", rsvp_status: "pending" },
    { id: "d", phone: "4155550136", invited_at: null, rsvp_status: "yes" },
    { id: "e", phone: "4155550137", invited_at: null, rsvp_status: "pending" },
  ];
  assert.deepEqual(
    textQueue(list).map((g) => g.id),
    ["a", "e"],
  );
});
