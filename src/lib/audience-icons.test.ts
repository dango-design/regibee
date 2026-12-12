// Run with: node --test src/lib/audience-icons.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  audienceIcon,
  giftProfileAudienceButtonLabel,
  giftProfileAudienceNote,
  giftProfileAudienceOptions,
  giftProfileAudienceTitle,
  profileAudienceButtonLabel,
  profileAudienceNote,
  profileAudienceOptions,
  RSVP_MESSAGE_AUDIENCE_OPTIONS,
} from "./audience-icons.ts";

test("each choice has its own icon, and nobody shares the lock with only me", () => {
  assert.equal(audienceIcon("private"), "lock");
  assert.equal(audienceIcon("hidden"), "lock");
  assert.equal(audienceIcon("friends"), "users");
  assert.equal(audienceIcon("followers"), "user-check");
  assert.equal(audienceIcon("everyone"), "globe");
});

test("an RSVP message's choices don't use the friends icon", () => {
  assert.deepEqual(
    RSVP_MESSAGE_AUDIENCE_OPTIONS.map((o) => [o.value, o.icon]),
    [
      ["comments", "message"],
      ["hosts", "lock"],
    ],
  );
});

test("a gift profile part offers all four choices, in order", () => {
  const options = giftProfileAudienceOptions();
  assert.deepEqual(
    options.map((o) => o.label),
    ["Only me", "Friends", "Followers", "Everyone"],
  );
  assert.ok(options.every((o) => o.detail && !o.disabled));
});

test("the gift profile words name the part", () => {
  assert.equal(giftProfileAudienceTitle("birthday"), "Who can see your birthday?");
  assert.equal(giftProfileAudienceButtonLabel("likes", "friends"), "Who sees your likes and dislikes: Friends");
  assert.match(giftProfileAudienceNote("birthday"), /reminder 10 days before/);
  assert.equal(giftProfileAudienceNote("sizes"), "");
});

test("only a public list can pick Everyone; a link-only list shows it turned off", () => {
  const publicList = profileAudienceOptions("public");
  assert.deepEqual(
    publicList.map((o) => [o.value, Boolean(o.disabled)]),
    [
      ["hidden", false],
      ["friends", false],
      ["followers", false],
      ["everyone", false],
    ],
  );
  const linkOnly = profileAudienceOptions("link");
  const everyone = linkOnly.find((o) => o.value === "everyone");
  assert.equal(everyone?.disabled, true);
  assert.match(everyone?.detail ?? "", /Only a public list/);
  assert.deepEqual(profileAudienceOptions("private"), []);
});

test("the list words say the link still opens it, and warn about the address", () => {
  assert.equal(profileAudienceButtonLabel(null, "hidden"), "Who sees it on your profile: Nobody");
  assert.equal(profileAudienceButtonLabel("Birthday wishlist", "followers"), "Who sees Birthday wishlist on your profile: Followers");
  assert.equal(profileAudienceNote(), "Anyone with the link can still open it.");
  assert.match(profileAudienceNote(true), /shipping address/);
});
