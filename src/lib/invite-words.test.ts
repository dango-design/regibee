import assert from "node:assert/strict";
import { test } from "node:test";

import { plainText } from "./home-feed.ts";
import type { EventCoverData, InvitePerson } from "./invite-page-types.ts";
import { followInviteWords, hostInviteWords, listRequestWords, managerInviteWords } from "./invite-words.ts";

const EVENT: EventCoverData = {
  title: "Game Night",
  event_date: "2027-05-15",
  event_type: "gathering",
  image_url: null,
  theme_color: null,
  header_pattern: null,
  title_font: null,
  design: null,
};
const ANA: InvitePerson = { name: "Ana", photoUrl: null, header: null };

test("a list invite says who asked, and asks someone signed out to sign in", () => {
  const open = { status: "open" as const, signedIn: true, ownerName: "Ana", listTitle: "Ana's Wishlist", look: null, inviter: ANA };
  const words = managerInviteWords(open);
  assert.equal(plainText(words.body), "Ana invited you to help manage Ana's Wishlist.");
  assert.equal(words.note, undefined);
  assert.equal(managerInviteWords({ ...open, signedIn: false }).note, "Sign in or create an account to accept.");
  assert.equal(plainText(managerInviteWords({ status: "used", ownerName: "Ana" }).body), "Ask Ana to send a new one.");
});

test("a co-host invite has the date when the event has one", () => {
  const page = { status: "open" as const, signedIn: true, event: EVENT, inviter: ANA, viewOnly: false };
  assert.equal(plainText(hostInviteWords(page).body), "Ana asked you to co-host Game Night on Saturday, May 15, 2027.");
  assert.equal(plainText(hostInviteWords({ ...page, event: { ...EVENT, event_date: null } }).body), "Ana asked you to co-host Game Night.");
});

test("a list request says when the list is already made", () => {
  const page = { status: "open" as const, signedIn: true, event: EVENT, eventSlug: "game-night", host: ANA, noun: "wishlist" };
  assert.match(plainText(listRequestWords(page).body), /^Ana is planning Game Night on .* and asked you to make a wishlist\.$/);
  assert.match(listRequestWords(page).note ?? "", /Ana can't change it/);
  assert.match(listRequestWords({ ...page, status: "done" }).note ?? "", /already made/);
});

test("declining a follow invite promises not to tell them", () => {
  assert.equal(plainText(followInviteWords("declined", "Ana").body), "We won't tell Ana.");
});
