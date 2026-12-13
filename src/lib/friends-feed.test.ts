// Run with: node --test src/lib/friends-feed.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  birthdayText,
  buildFriendsFeed,
  faceLabel,
  feedBirthdays,
  feedFilters,
  friendFaces,
  hasNewItems,
  postText,
  POST_ITEMS,
  readFeedFilter,
  type FeedItemRow,
  type FeedListRow,
} from "./friends-feed.ts";
import type { UpcomingBirthday } from "./gift-profile.ts";
import { plainText } from "./home-feed.ts";
import type { FollowPerson } from "./people-page-types.ts";

const TODAY = "2026-12-10";
const NOW = new Date("2026-12-10T18:00:00Z");
const SINCE = "2026-11-10T18:00:00Z";

const maya = { public_id: "maya", full_name: "Maya Chen" };
const leo = { public_id: "leo", full_name: "Leo Alvarez" };

function list(id: string, overrides: Partial<FeedListRow> = {}): FeedListRow {
  return {
    id,
    owner: maya,
    created_at: "2026-01-01T00:00:00Z",
    registry: {
      slug: `${id}-slug`,
      title: "Birthday wishlist",
      event_date: null,
      registry_type: "personal",
      event_type: "birthday",
      is_public: true,
    },
    ...overrides,
  };
}

function item(id: string, created_at: string, registry_id = "a"): FeedItemRow {
  return { id, registry_id, title: `Item ${id}`, image_url: null, price: 20, created_at };
}

function birthday(publicId: string | undefined, date: string, name = "Sam Okafor"): UpcomingBirthday {
  return { key: `${name}:${date}`, name, date, href: "/u/sam", linkTo: "profile", publicId };
}

const build = (input: Partial<Parameters<typeof buildFriendsFeed>[0]>) =>
  buildFriendsFeed({ lists: [], items: [], friends: [], since: SINCE, ...input });

test("items added close together are one post, and a day apart are two", () => {
  const posts = build({
    lists: [list("a")],
    items: [
      item("1", "2026-12-10T10:00:00Z"),
      item("2", "2026-12-10T09:00:00Z"),
      item("3", "2026-12-07T09:00:00Z"),
    ],
  });
  assert.deepEqual(
    posts.map((post) => post.kind === "items" && post.count),
    [2, 1],
  );
  assert.equal(plainText(postText(posts[0])), "Maya Chen added 2 items to Birthday wishlist");
  assert.equal(plainText(postText(posts[1])), "Maya Chen added an item to Birthday wishlist");
  assert.equal(posts[0].at, "2026-12-10T10:00:00Z");
});

test("a new list is one post with its first day's items, and later items get their own", () => {
  const created = list("a", { created_at: "2026-12-01T12:00:00Z" });
  const posts = build({
    lists: [created],
    items: [
      item("3", "2026-12-09T12:00:00Z"),
      item("2", "2026-12-01T13:00:00Z"),
      item("1", "2026-12-01T12:30:00Z"),
    ],
  });
  assert.deepEqual(
    posts.map((post) => [post.kind, post.kind !== "friends" && post.count]),
    [
      ["items", 1],
      ["list", 2],
    ],
  );
  assert.equal(plainText(postText(posts[1])), "Maya Chen started a wishlist");
});

test("a new baby registry is called one, even with nothing on it", () => {
  const base = list("a", { created_at: "2026-12-09T00:00:00Z", owner: leo });
  const posts = build({ lists: [{ ...base, registry: { ...base.registry, registry_type: "baby", event_type: null } }] });
  assert.equal(plainText(postText(posts[0])), "Leo Alvarez started a baby registry");
  assert.equal(hasNewItems(posts[0]), false);
});

test("nothing from before the feed starts shows", () => {
  const posts = build({
    lists: [list("a")],
    items: [item("1", "2026-11-01T00:00:00Z")],
    friends: [{ person: leo, at: "2026-11-01T00:00:00Z" }],
  });
  assert.deepEqual(posts, []);
});

test("a post sends only the newest few items, but counts them all", () => {
  const items = Array.from({ length: 8 }, (_, i) => item(String(i), `2026-12-10T0${i}:00:00Z`));
  const [post] = build({ lists: [list("a")], items });
  assert.ok(post.kind === "items");
  assert.equal(post.count, 8);
  assert.equal(post.items.length, POST_ITEMS);
  assert.equal(post.items[0].id, "7");
});

test("posts of every kind are newest first", () => {
  const posts = build({
    lists: [list("a")],
    items: [item("1", "2026-12-08T00:00:00Z")],
    friends: [{ person: leo, at: "2026-12-09T00:00:00+00:00" }],
  });
  assert.deepEqual(
    posts.map((post) => post.kind),
    ["friends", "items"],
  );
  assert.equal(plainText(postText(posts[0])), "You and Leo Alvarez are friends now");
});

test("a birthday says how soon it is, and only close ones join the feed", () => {
  assert.equal(plainText(birthdayText(birthday("sam", TODAY), TODAY)), "Sam Okafor's birthday is today");
  assert.equal(plainText(birthdayText(birthday("sam", "2026-12-11"), TODAY)), "Sam Okafor's birthday is tomorrow");
  assert.equal(plainText(birthdayText(birthday("sam", "2026-12-16"), TODAY)), "Sam Okafor's birthday is in 6 days");
  const near = birthday("sam", "2026-12-24");
  assert.deepEqual(feedBirthdays([birthday("sam", "2026-12-25"), near], TODAY), [near]);
});

test("faces go birthdays, then new posts, then the rest, then people who haven't approved", () => {
  const person = (public_id: string, status: FollowPerson["status"] = "approved"): FollowPerson => ({
    public_id,
    full_name: public_id,
    status,
    mutual: public_id === "quiet",
  });
  const posts = build({
    lists: [list("a"), list("b", { owner: leo })],
    items: [item("1", "2026-12-09T00:00:00Z"), item("2", "2026-12-10T00:00:00Z", "b")],
    friends: [{ person: { public_id: "quiet", full_name: "quiet" }, at: "2026-12-10T00:00:00Z" }],
  });
  const faces = friendFaces({
    people: [person("waiting", "pending"), person("quiet"), person("maya"), person("leo"), person("sam")],
    posts,
    birthdays: [birthday("sam", "2026-12-16"), birthday(undefined, "2026-12-11", "Toto")],
    today: TODAY,
    now: NOW,
  });
  assert.deepEqual(
    faces.map((face) => [face.person.public_id, face.ring]),
    [
      ["sam", "birthday"],
      ["leo", "new"],
      ["maya", "new"],
      ["quiet", null],
      ["waiting", null],
    ],
  );
  assert.equal(faceLabel(faces[0]), "sam, birthday soon");
  assert.equal(faceLabel(faces[3]), "quiet, friends");
  assert.equal(faceLabel(faces[4]), "waiting, waiting for approval");
});

test("a post older than a week leaves no ring", () => {
  const posts = build({ lists: [list("a")], items: [item("1", "2026-12-02T00:00:00Z")] });
  const [face] = friendFaces({ people: [{ ...maya, status: "approved" }], posts, birthdays: [], today: TODAY, now: NOW });
  assert.equal(face.ring, null);
});

test("only filters with something behind them show, and none on a quiet page", () => {
  const posts = build({ lists: [list("a")], items: [item("1", "2026-12-09T00:00:00Z")] });
  assert.deepEqual(feedFilters({ posts, birthdays: [], hasLists: true, today: TODAY }), ["all", "items", "lists"]);
  // A birthday a month off doesn't make the page busy.
  const far = [birthday("sam", "2027-01-08")];
  assert.deepEqual(feedFilters({ posts: [], birthdays: far, hasLists: true, today: TODAY }), []);
  assert.deepEqual(feedFilters({ posts, birthdays: far, hasLists: false, today: TODAY }), ["all", "items", "birthdays"]);
  assert.equal(readFeedFilter("lists", ["all", "lists"]), "lists");
  assert.equal(readFeedFilter("birthdays", ["all", "lists"]), "all");
  assert.equal(readFeedFilter(null, []), "all");
});
