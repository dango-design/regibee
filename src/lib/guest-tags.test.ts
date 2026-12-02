import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALL_TAGS,
  MAX_TAGS_PER_EVENT,
  NO_TAG,
  cleanTagName,
  countsByTag,
  findTag,
  guestsForMessage,
  guestsWithTag,
  isNewTag,
  liveTagFilter,
  tagCounts,
  tagFilterOptions,
  tagNameProblem,
  tagSuggestions,
  taggedAudienceLabel,
  tagsCsvCell,
  tagsOf,
  tagsOnGuests,
} from "./guest-tags.ts";
import { MESSAGE_AUDIENCES, invitationUpdates, messageRecipients, showsOnInvitation, type MessageAudience } from "./event-updates.ts";

const family = { id: "t1", name: "Family" };
const work = { id: "t2", name: "work" };
const kids = { id: "t3", name: "Kids table" };
const tags = [family, work, kids];

const guests = [
  { id: "g1", name: "Ana", email: "ana@example.com", rsvp_status: "yes", tag_ids: ["t1", "t3"] },
  { id: "g2", name: "Ben", email: "ben@example.com", rsvp_status: "pending", tag_ids: ["t1"] },
  { id: "g3", name: "Cy", email: null, rsvp_status: "pending", tag_ids: ["t1"] },
  { id: "g4", name: "Dee", email: "dee@example.com", rsvp_status: "maybe", tag_ids: ["t2"] },
  { id: "g5", name: "Eli", email: "eli@example.com", rsvp_status: "no", tag_ids: [] },
  { id: "g6", name: "Fay", email: "fay@example.com", rsvp_status: "yes" },
];

test("tag names are trimmed, spaces collapsed and cut to length", () => {
  assert.equal(cleanTagName("  Kids   table "), "Kids table");
  assert.equal(cleanTagName("   "), null);
  assert.equal(cleanTagName(42), null);
  assert.equal(cleanTagName("x".repeat(40))?.length, 30);
  // Cutting doesn't leave a space at the end.
  assert.equal(cleanTagName(`${"a".repeat(29)} b`), "a".repeat(29));
});

test("a name matches a tag whatever its capitals", () => {
  assert.equal(findTag(tags, "FAMILY"), family);
  assert.equal(findTag(tags, " kids  TABLE "), kids);
  assert.equal(findTag(tags, "Friends"), undefined);
  assert.equal(isNewTag(tags, "family"), false);
  assert.equal(isNewTag(tags, "Friends"), true);
  assert.equal(isNewTag(tags, "  "), false);
});

test("a guest's tags show by name, and missing ids are skipped", () => {
  assert.deepEqual(
    tagsOf({ tag_ids: ["t3", "t1", "gone"] }, tags).map((t) => t.name),
    ["Family", "Kids table"],
  );
  assert.deepEqual(tagsOf({}, tags), []);
  assert.equal(tagsCsvCell({ tag_ids: ["t3", "t1"] }, tags), "Family; Kids table");
});

test("suggestions put names that start with the text first and skip the guest's own", () => {
  assert.deepEqual(
    tagSuggestions(tags, "").map((t) => t.name),
    ["Family", "Kids table", "work"],
  );
  assert.deepEqual(
    tagSuggestions([...tags, { id: "t4", name: "Ski trip" }], "k").map((t) => t.name),
    ["Kids table", "Ski trip", "work"],
  );
  assert.deepEqual(
    tagSuggestions(tags, "", ["t1"]).map((t) => t.name),
    ["Kids table", "work"],
  );
});

test("a new tag or a rename can't take another tag's name", () => {
  assert.equal(tagNameProblem(tags, " "), "Type a name for the tag.");
  assert.equal(tagNameProblem(tags, "Friends"), null);
  // Picking an existing name isn't a problem when adding: it picks that tag.
  assert.match(tagNameProblem(tags, "family", "t2") ?? "", /already a tag called “Family”/);
  // A tag can change its own capitals.
  assert.equal(tagNameProblem(tags, "WORK", "t2"), null);
  const full = Array.from({ length: MAX_TAGS_PER_EVENT }, (_, i) => ({ id: `x${i}`, name: `Tag ${i}` }));
  assert.match(tagNameProblem(full, "One more") ?? "", /up to 50 tags/);
  assert.equal(tagNameProblem(full, "Tag 3", "x3"), null);
});

test("the tag filter keeps the guests with the tag, or with none", () => {
  assert.deepEqual(
    guestsWithTag(guests, "t1").map((g) => g.id),
    ["g1", "g2", "g3"],
  );
  assert.deepEqual(
    guestsWithTag(guests, NO_TAG).map((g) => g.id),
    ["g5", "g6"],
  );
  assert.equal(guestsWithTag(guests, ALL_TAGS).length, guests.length);
  assert.equal(guestsWithTag(guests, null).length, guests.length);
});

test("the filter's choices count each tag", () => {
  assert.deepEqual(tagCounts(guests), { t1: 3, t3: 1, t2: 1 });
  assert.deepEqual(
    tagFilterOptions(tags, guests).map((o) => o.label),
    ["All tags", "Family (3)", "Kids table (1)", "work (1)", "No tag (2)"],
  );
  assert.equal(liveTagFilter(tags, "t2"), "t2");
  assert.equal(liveTagFilter(tags, "deleted"), ALL_TAGS);
  assert.equal(liveTagFilter(tags, NO_TAG), NO_TAG);
});

test("the selected guests' tags count how many of them have each", () => {
  assert.deepEqual(
    tagsOnGuests([guests[0], guests[1], guests[4]], tags).map((t) => [t.name, t.count]),
    [
      ["Family", 2],
      ["Kids table", 1],
    ],
  );
});

test("a message to a tag goes to the audience among the guests with it", () => {
  // "Family" who haven't said no, with an email.
  const notDeclined = messageRecipients(guestsForMessage(guests, "t1"), "not_declined");
  assert.deepEqual(
    notDeclined.map((g) => g.id),
    ["g1", "g2"],
  );
  // "Family" who are going.
  assert.deepEqual(
    messageRecipients(guestsForMessage(guests, "t1"), "going").map((g) => g.id),
    ["g1"],
  );
  // With no tag, the audience alone decides.
  assert.equal(guestsForMessage(guests, null).length, guests.length);
});

test("counts by tag cover every audience, so new ones work too", () => {
  const audiences = Object.keys(MESSAGE_AUDIENCES) as MessageAudience[];
  const counts = countsByTag(guests, tags, audiences, (list, a) => messageRecipients(list, a).length);
  assert.deepEqual(Object.keys(counts.t1).sort(), [...audiences].sort());
  assert.equal(counts.t1.going, 1);
  assert.equal(counts.t1.not_declined, 2);
  assert.equal(counts.t2.going_maybe, 1);
  assert.equal(counts.t3.going, 1);
});

test("a tagged message's audience names its tag", () => {
  assert.equal(taggedAudienceLabel("Everyone going", "Family"), "Everyone going, tagged Family");
  assert.equal(taggedAudienceLabel("Everyone going", null), "Everyone going");
});

test("a message to a tag never shows on the invitation", () => {
  const tagged = { id: "m2", kind: "message" as const, subject: "Kids", body: "Bring a swimsuit.", created_at: "2027-03-01T10:00:00Z", tag_name: "Kids table" };
  const plain = { ...tagged, id: "m3", tag_name: null };
  assert.equal(showsOnInvitation(tagged), false);
  assert.equal(showsOnInvitation(plain), true);
  assert.deepEqual(
    invitationUpdates([tagged, plain]).map((u) => u.id),
    ["m3"],
  );
  // The invitation's update leaves the tag out.
  assert.equal("tag_name" in invitationUpdates([plain])[0], false);
});
