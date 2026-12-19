import { test } from "node:test";
import assert from "node:assert/strict";
import {
  COMMENT_REACTIONS,
  REACTION_NAMES_SENT,
  isCommentReaction,
  reactionLabel,
  summarizeReactions,
  toggleReaction,
  buildFeed,
  cleanComment,
  commentAnswer,
  commentsSummary,
  feedRsvpSentences,
  foldPlusOnes,
  friendsAmong,
  friendsGoingLine,
  guestListCounts,
  cleanGuestListGroups,
  guestListGroups,
  guestListName,
  guestListSummary,
  guestsWhoMayBeFriends,
  invitationGuestList,
  isInvitedGuest,
  legacyGuestListShows,
  MAX_COMMENT_LENGTH,
  seeAfterRsvpLine,
  seesFriendsGoing,
  seesGuestNames,
  replySubject,
  threadFeed,
  type InvitationComment,
} from "./event-guest-list.ts";
import { cleanPhone, editedPhone, formatPhone, smsLink, smsPlatform, textInviteMessage, textQueue } from "./text-invites.ts";

const guests = [
  { id: "a", name: "Maya", rsvp_status: "yes", party_size: 3 },
  { id: "b", name: "Leo", rsvp_status: "maybe", party_size: 1 },
  { id: "c", name: "Ana", rsvp_status: "yes", party_size: 1 },
  { id: "d", name: "Sam", rsvp_status: "waitlist", party_size: 2 },
  { id: "e", name: "Kai", rsvp_status: "no", party_size: 0 },
  { id: "f", name: "Noor", rsvp_status: "pending", party_size: 1, invited_at: "2027-03-01T10:00:00Z" },
  { id: "g", name: "Ravi", rsvp_status: "pending", party_size: 1, first_opened_at: "2027-03-02T10:00:00Z" },
  { id: "h", name: "Tess", rsvp_status: "pending", party_size: 1 },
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

test("someone added without a name is a +1 on whoever brought them", () => {
  const family = [
    { id: "t", name: "Theresa Ray", rsvp_status: "yes", party_size: 1, household_id: "f1" },
    { id: "m", name: "Max Ray", rsvp_status: "yes", party_size: 1, household_id: "f1" },
    { id: "mg", name: "Max's guest", rsvp_status: "yes", party_size: 1, household_id: "f1", unnamed: true },
    { id: "s", name: "Sandra", rsvp_status: "yes", party_size: 1 },
  ];
  const going = (rows: typeof family, you: string | null = null) => {
    const list = invitationGuestList(rows, { you, showNames: true });
    return { count: list.goingCount, names: list.going?.map((g) => guestListName(g)) };
  };
  assert.deepEqual(going(family), { count: 4, names: ["Theresa Ray", "Max Ray +1", "Sandra"] });
  assert.deepEqual(going(family, "m").names, ["Max Ray (you) +1", "Theresa Ray", "Sandra"]);
  // Max was renamed since: the first named person in the family has the +1.
  const renamed = family.map((g) => (g.id === "m" ? { ...g, name: "Maxine Ray" } : g));
  assert.deepEqual(going(renamed).names, ["Theresa Ray +1", "Maxine Ray", "Sandra"]);
  // The guest on their own link still sees their own entry.
  assert.deepEqual(going(family, "mg").names, ["Max's guest (you)", "Theresa Ray", "Max Ray", "Sandra"]);
  // Nobody they came with gave the same answer, so they keep their own entry.
  const alone = family.map((g) => (g.household_id && !g.unnamed ? { ...g, rsvp_status: "no" } : g));
  assert.deepEqual(going(alone), { count: 2, names: ["Max's guest", "Sandra"] });
  assert.deepEqual(foldPlusOnes(family, null).map((f) => [f.guest.id, f.plusOnes]), [["t", 0], ["m", 1], ["s", 0]]);
});

test("a name links to a profile only for the guests the viewer may open, never their own", () => {
  const profiles = new Map([["a", "/u/a"], ["c", "/u/c"]]);
  const names = (showNames: boolean) => {
    const list = invitationGuestList(guests, { you: "c", showNames, profiles });
    return [...(list.going ?? []), ...(list.maybe ?? [])].filter((g) => g.profile);
  };
  assert.deepEqual(names(true).map((g) => g.profile), ["/u/a"]);
  assert.deepEqual(names(false), []);
});

test("someone on the plain link sees only how many are going", () => {
  const list = invitationGuestList(guests, { you: null, showNames: false });
  assert.equal(list.going, null);
  assert.equal(list.maybe, null);
  assert.equal(list.goingCount, 4);
});

test("the host picks which groups the guest list shows", () => {
  const going = invitationGuestList(guests, { you: null, showNames: true, groups: ["yes"] });
  assert.equal(going.maybe, null);
  assert.equal(going.cantGo, undefined);
  assert.equal(going.invited, undefined);
  assert.equal(guestListCounts(going), "4 going · 2 on the waitlist");

  const all = invitationGuestList(guests, { you: null, showNames: true, groups: ["yes", "maybe", "no", "invited"] });
  assert.deepEqual(all.cantGo?.map((g) => g.name), ["Kai"]);
  assert.equal(guestListCounts(all), "4 going · 1 maybe · 1 can't go · 2 invited · 2 on the waitlist");

  const cantGoOnly = invitationGuestList(guests, { you: null, showNames: true, groups: ["no"] });
  assert.equal(cantGoOnly.maybe, null);
  assert.deepEqual(cantGoOnly.cantGo?.map((g) => g.name), ["Kai"]);
});

test("leaving Going off the guest list hides who and how many are going", () => {
  const list = invitationGuestList(guests, { you: "a", showNames: true, groups: ["maybe", "invited"] });
  assert.equal(list.going, null);
  assert.equal(list.goingHidden, true);
  assert.equal(list.goingCount, 0);
  assert.equal(guestListCounts(list), "1 maybe · 2 invited · 2 on the waitlist");
  assert.ok(!JSON.stringify(list).includes("Maya"));
  // Someone who sees only the counts gets none for going either.
  const plain = invitationGuestList(guests, { you: null, showNames: false, groups: ["maybe"] });
  assert.equal(guestListCounts(plain), "1 maybe · 2 on the waitlist");
  // With nobody in the other groups, there's nothing to show.
  const empty = invitationGuestList(guests.slice(0, 1), { you: null, showNames: true, groups: ["maybe"] });
  assert.equal(guestListCounts(empty), "");
  // With Going on the list, "0 going" still shows.
  const nobodyYet = invitationGuestList([], { you: null, showNames: true, groups: ["yes"] });
  assert.equal(nobodyYet.goingHidden, undefined);
  assert.equal(guestListCounts(nobodyYet), "0 going");
  assert.equal(seeAfterRsvpLine(list), "RSVP to see the guest list.");
  assert.equal(seeAfterRsvpLine(nobodyYet), "RSVP to see who's coming.");
});

test("invited lists guests who have the invitation and haven't replied", () => {
  const list = invitationGuestList(guests, { you: null, showNames: true });
  assert.deepEqual(list.invited?.map((g) => g.name), ["Noor", "Ravi"]);
  assert.equal(list.invitedCount, 2);
  // The viewer on their own link has it, even before their open is saved.
  const mine = invitationGuestList(guests, { you: "h", showNames: true });
  assert.deepEqual(mine.invited?.map((g) => guestListName(g)), ["Tess (you)", "Noor", "Ravi"]);
  // Someone on the plain link gets the count only.
  const plain = invitationGuestList(guests, { you: null, showNames: false });
  assert.equal(plain.invited, null);
  assert.equal(plain.invitedCount, 2);
  assert.equal(isInvitedGuest({ rsvp_status: "yes", invited_at: "2027-03-01T10:00:00Z" }), false);
});

test("a new event shows going, maybe and invited", () => {
  const list = invitationGuestList(guests, { you: null, showNames: true });
  assert.ok(list.maybe);
  assert.equal(list.cantGo, undefined);
  assert.ok(list.invited);
});

test("an event saved before the groups keeps its single choice", () => {
  assert.deepEqual(guestListGroups({}), ["yes", "maybe"]);
  assert.deepEqual(guestListGroups({ guest_list_shows: "nonsense" }), ["yes", "maybe"]);
  assert.deepEqual(guestListGroups({ guest_list_shows: "all" }), ["yes", "maybe", "no"]);
  assert.deepEqual(guestListGroups({ guest_list_shows: "all", guest_list_groups: ["invited", "yes"] }), ["yes", "invited"]);
  assert.deepEqual(guestListGroups({ guest_list_shows: "going", guest_list_groups: [] }), ["yes"]);
});

test("groups from a form keep their order and drop what isn't one", () => {
  assert.deepEqual(cleanGuestListGroups("invited,yes,yes,nope"), ["yes", "invited"]);
  assert.deepEqual(cleanGuestListGroups(["no", "maybe"]), ["maybe", "no"]);
  assert.equal(cleanGuestListGroups(""), null);
  assert.equal(cleanGuestListGroups(null), null);
});

test("older app builds get the nearest single choice", () => {
  assert.equal(legacyGuestListShows(["yes", "maybe", "invited"]), "going_maybe");
  assert.equal(legacyGuestListShows(["yes"]), "going");
  assert.equal(legacyGuestListShows(["invited"]), "going");
  assert.equal(legacyGuestListShows(["yes", "no"]), "all");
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

const signedInGuest = {
  signedIn: true,
  guestStatus: "pending",
  isHost: false,
  showGuestList: true,
  groups: ["yes", "maybe", "invited"] as ("yes" | "maybe" | "no" | "invited")[],
  afterRsvp: false,
  cancelled: false,
};

test("friends going show only to a signed-in guest who sees the names of guests going", () => {
  assert.equal(seesFriendsGoing(signedInGuest), true);
  assert.equal(seesFriendsGoing({ ...signedInGuest, signedIn: false }), false);
  // The plain link, or someone still asking to join.
  assert.equal(seesFriendsGoing({ ...signedInGuest, guestStatus: null }), false);
  assert.equal(seesFriendsGoing({ ...signedInGuest, guestStatus: "requested" }), false);
  assert.equal(seesFriendsGoing({ ...signedInGuest, guestStatus: "declined" }), false);
  // The host hides the list, or leaves Going off it.
  assert.equal(seesFriendsGoing({ ...signedInGuest, showGuestList: false }), false);
  assert.equal(seesFriendsGoing({ ...signedInGuest, groups: ["maybe", "no", "invited"] }), false);
  // The host shows names only after an answer.
  assert.equal(seesFriendsGoing({ ...signedInGuest, afterRsvp: true }), false);
  assert.equal(seesFriendsGoing({ ...signedInGuest, afterRsvp: true, guestStatus: "no" }), true);
  assert.equal(seesFriendsGoing({ ...signedInGuest, cancelled: true }), false);
  // A host is held to the same settings.
  assert.equal(seesFriendsGoing({ ...signedInGuest, isHost: true, showGuestList: false }), false);
  assert.equal(seesFriendsGoing({ ...signedInGuest, isHost: true, guestStatus: null }), false);
});

test("only named guests who said yes can be friends going", () => {
  const rows = [
    ...["yes", "maybe", "no", "pending", "waitlist", "requested", "declined"].map((rsvp_status) => ({ id: rsvp_status, rsvp_status })),
    { id: "you", rsvp_status: "yes" },
    { id: "plus-one", rsvp_status: "yes", unnamed: true },
  ];
  assert.deepEqual(guestsWhoMayBeFriends(rows, "you").map((g) => g.id), ["yes"]);
});

test("friends going leaves out strangers, blocks and the viewer, and names each account once", () => {
  const rows = ["me", "glinda", "stranger", "blocked", "oz", "oz-again", "no-account"].map((id) => ({ id }));
  const friends = friendsAmong(rows, {
    viewerId: "acct-me",
    accountOf: new Map([
      ["me", "acct-me"],
      ["glinda", "acct-glinda"],
      ["stranger", "acct-stranger"],
      ["blocked", "acct-blocked"],
      ["oz", "acct-oz"],
      ["oz-again", "acct-oz"],
    ]),
    friendIds: new Set(["acct-me", "acct-glinda", "acct-blocked", "acct-oz"]),
    blockedIds: new Set(["acct-blocked"]),
  });
  assert.deepEqual(friends.map((f) => f.guest.id), ["glinda", "oz"]);
});

test("the friends line names up to three, then counts the rest", () => {
  const line = (...names: string[]) => friendsGoingLine(names.map((name) => ({ name })));
  assert.equal(line("Glinda"), "Glinda is going");
  assert.equal(line("Glinda", "Oz"), "Glinda and Oz are going");
  assert.equal(line("Glinda", "Oz", "Boq"), "Glinda, Oz and Boq are going");
  assert.equal(line("Glinda", "Oz", "Boq", "Nessa"), "Glinda, Oz and 2 other friends are going");
});

test("the host's settings say what each choice is", () => {
  assert.equal(guestListSummary({ show_guest_list: false }), "Off");
  assert.equal(guestListSummary({ show_guest_list: true }), "Going and maybe");
  assert.equal(guestListSummary({ show_guest_list: true, guest_list_shows: "going", guest_list_after_rsvp: true }), "Going, after they RSVP");
  assert.equal(
    guestListSummary({ show_guest_list: true, guest_list_groups: ["yes", "maybe", "invited"] }),
    "Going, maybe and invited",
  );
  assert.equal(guestListSummary({ show_guest_list: true, guest_list_groups: ["no", "invited"] }), "Can't go and invited");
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

test("opening a guest's phone number to edit doesn't change it", () => {
  for (const saved of ["4155550134", "14155550134", "+14155550134", "+442079460958"]) {
    assert.equal(editedPhone(formatPhone(saved), saved), saved);
  }
  assert.equal(editedPhone("", null), null);
  assert.equal(editedPhone("415-555-0134", "+14155550134"), "+14155550134", "same digits, typed another way");
});

test("an edited phone number keeps the +1 the form didn't show", () => {
  assert.equal(editedPhone("(415) 555-0199", "+14155550134"), "+14155550199");
  assert.equal(editedPhone("(415) 555-0199", "4155550134"), "4155550199");
  assert.equal(editedPhone("+44 20 7946 0958", "+14155550134"), "+442079460958");
  assert.equal(editedPhone("(415) 555-0199", "+442079460958"), "4155550199");
  assert.equal(editedPhone("(415) 555-0199", null), "4155550199");
  assert.equal(editedPhone(" ", "+14155550134"), null);
  assert.equal(editedPhone("123", "4155550134"), "123", "the save refuses it");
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

test("only the offered emoji count as reactions", () => {
  for (const emoji of COMMENT_REACTIONS) assert.equal(isCommentReaction(emoji), true);
  assert.equal(isCommentReaction("💩"), false);
  assert.equal(isCommentReaction("❤"), false);
  assert.equal(isCommentReaction(""), false);
  assert.equal(isCommentReaction(null), false);
});

test("reaction rows become one chip per emoji, in the offered order", () => {
  const chips = summarizeReactions([
    { emoji: "🎉", name: "Maya", mine: false },
    { emoji: "❤️", name: "Leo", mine: false },
    { emoji: "🎉", name: "Jo", mine: true },
    { emoji: "🎉", name: "Sam", mine: false },
    { emoji: "🦄", name: "Old", mine: false },
  ]);
  assert.deepEqual(chips, [
    { emoji: "❤️", count: 1, mine: false, names: ["Leo"] },
    { emoji: "🎉", count: 3, mine: true, names: ["Maya", "Sam"] },
  ]);
  const many = summarizeReactions(Array.from({ length: 15 }, (_, i) => ({ emoji: "👍", name: `G${i}`, mine: false })));
  assert.equal(many[0].count, 15);
  assert.equal(many[0].names.length, REACTION_NAMES_SENT);
});

test("a reaction's label names who added it", () => {
  assert.equal(reactionLabel({ emoji: "❤️", count: 1, mine: true, names: [] }), "You reacted with ❤️");
  assert.equal(reactionLabel({ emoji: "❤️", count: 2, mine: true, names: ["Maya"] }), "You and Maya reacted with ❤️");
  assert.equal(reactionLabel({ emoji: "🎉", count: 1, mine: false, names: ["Maya"] }), "Maya reacted with 🎉");
  assert.equal(
    reactionLabel({ emoji: "🎉", count: 3, mine: false, names: ["Maya", "Leo", "Sam"] }),
    "Maya, Leo and 1 other reacted with 🎉",
  );
  assert.equal(
    reactionLabel({ emoji: "👍", count: 14, mine: true, names: ["Maya", "Leo"] }),
    "You, Maya and 12 others reacted with 👍",
  );
  assert.equal(reactionLabel({ emoji: "👍", count: 2, mine: false, names: [] }), "2 people reacted with 👍");
});

test("toggling a reaction adds or takes away the viewer's own", () => {
  const start = [{ emoji: "🎉" as const, count: 1, mine: false, names: ["Maya"] }];
  const added = toggleReaction(start, "❤️");
  assert.deepEqual(added.map((r) => [r.emoji, r.count, r.mine]), [
    ["❤️", 1, true],
    ["🎉", 1, false],
  ]);
  const joined = toggleReaction(added, "🎉");
  assert.deepEqual(joined.find((r) => r.emoji === "🎉"), { emoji: "🎉", count: 2, mine: true, names: ["Maya"] });
  const removed = toggleReaction(toggleReaction(joined, "🎉"), "❤️");
  assert.deepEqual(removed, start);
});

// ── Replies ──────────────────────────────────────────────────

function threadComment(id: string, minute: number, threadId: string | null = null): InvitationComment & { created_at: string } {
  return {
    id,
    name: id,
    body: id,
    created_at: `2027-03-01T10:${String(minute).padStart(2, "0")}:00Z`,
    fromHost: false,
    mine: false,
    threadId,
  };
}

test("replies go under the comment they answer, oldest first", () => {
  const feed = buildFeed(
    [threadComment("ask", 1), threadComment("other", 2), threadComment("first", 3, "ask"), threadComment("second", 4, "ask")],
    [],
    { showTimes: true },
  );
  const threaded = threadFeed(feed);
  assert.deepEqual(
    threaded.map((item) => item.kind === "comment" && [item.comment.id, item.replies.map((r) => r.id)]),
    [["other", []], ["ask", ["first", "second"]]],
  );
});

test("a reply whose first comment is gone stands on its own", () => {
  const threaded = threadFeed(buildFeed([threadComment("left", 3, "deleted")], [], { showTimes: true }));
  assert.equal(threaded.length, 1);
  assert.equal(threaded[0].kind === "comment" && threaded[0].comment.id, "left");
});

test("answers on both sides of a reply share one line once it moves to its thread", () => {
  const feed = buildFeed(
    [threadComment("ask", 1), threadComment("reply", 5, "ask")],
    [
      { name: "Maya", status: "yes", isYou: false, at: "2027-03-01T10:04:00Z" },
      { name: "Leo", status: "yes", isYou: false, at: "2027-03-01T10:06:00Z" },
    ],
    { showTimes: true },
  );
  assert.deepEqual(feed.map((item) => item.kind), ["rsvps", "comment", "rsvps", "comment"]);
  const threaded = threadFeed(feed);
  assert.deepEqual(threaded.map((item) => item.kind), ["rsvps", "comment"]);
  assert.deepEqual(threaded[0].kind === "rsvps" && threaded[0].rsvps.map((r) => r.name), ["Leo", "Maya"]);
});

test("the reply email's subject names who replied, each once", () => {
  assert.equal(replySubject([{ name: "Maya" }], "Remi's Shower"), "Maya replied to your comment on Remi's Shower");
  assert.equal(
    replySubject([{ name: "Maya" }, { name: "Leo" }, { name: "Maya" }], "Remi's Shower"),
    "Maya and Leo replied to your comments on Remi's Shower",
  );
});
