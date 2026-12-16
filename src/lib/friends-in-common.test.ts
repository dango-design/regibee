import assert from "node:assert/strict";
import { test } from "node:test";
import { friendsInCommon, SHOW_BY_DEFAULT, showsFriendsInCommon, shownFriends } from "./friends-in-common.ts";

const account = (name: string, show: boolean | null = true) => ({ id: name, full_name: name, show_friends_in_common: show });
const PAT = account("Pat");

/** The names Vera sees on Pat's profile. Pat is friends with everyone but Wes unless `over` says otherwise. */
function names(over: Partial<Parameters<typeof friendsInCommon>[0]> = {}): string[] {
  return friendsInCommon({
    viewerId: "Vera",
    person: PAT,
    viewerFriends: [PAT, account("Oz"), account("Glinda"), account("Wes")],
    personFriendIds: new Set(["Vera", "Glinda", "Oz", "Dorothy"]),
    blocks: [],
    ...over,
  }).map((friend) => friend.full_name as string);
}

test("it names the people who are friends with both, by name", () => {
  // Not Wes, who is only Vera's friend, and not Dorothy, who is only Pat's.
  assert.deepEqual(names(), ["Glinda", "Oz"]);
});

test("the person turning it off hides it on their profile", () => {
  assert.deepEqual(names({ person: account("Pat", false) }), []);
});

test("a friend turning it off isn't named", () => {
  assert.deepEqual(names({ viewerFriends: [account("Oz", false), account("Glinda")] }), ["Glinda"]);
});

test("someone who never chose follows the default", () => {
  assert.equal(showsFriendsInCommon(null), SHOW_BY_DEFAULT);
  assert.equal(showsFriendsInCommon(undefined), SHOW_BY_DEFAULT);
  assert.equal(showsFriendsInCommon(true), true);
  assert.equal(showsFriendsInCommon(false), false);
});

test("a block with the viewer or the person leaves someone out, either way round", () => {
  assert.deepEqual(names({ blocks: [{ blocker_id: "Oz", blocked_id: "Pat" }] }), ["Glinda"]);
  assert.deepEqual(names({ blocks: [{ blocker_id: "Pat", blocked_id: "Oz" }] }), ["Glinda"]);
  assert.deepEqual(names({ blocks: [{ blocker_id: "Vera", blocked_id: "Glinda" }] }), ["Oz"]);
  assert.deepEqual(names({ blocks: [{ blocker_id: "Glinda", blocked_id: "Vera" }] }), ["Oz"]);
});

test("nobody sees it on their own profile", () => {
  assert.deepEqual(names({ viewerId: "Pat" }), []);
});

test("a long list shows two names and counts the rest", () => {
  assert.deepEqual(shownFriends(["a", "b", "c"]), { shown: ["a", "b", "c"], more: 0 });
  assert.deepEqual(shownFriends(["a", "b", "c", "d"]), { shown: ["a", "b"], more: 2 });
  assert.deepEqual(shownFriends([]), { shown: [], more: 0 });
});
