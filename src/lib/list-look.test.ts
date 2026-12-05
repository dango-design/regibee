import { test } from "node:test";
import assert from "node:assert/strict";
import { listIcon, listLook } from "./list-look.ts";

test("a list's look reads its header, kind, icon and photo", () => {
  const look = listLook({
    registry_type: "baby",
    event_type: null,
    settings: { header: { color: "mint", pattern: "feet" } },
    photo_url: "https://example.com/p.jpg",
  });
  assert.deepEqual(look, {
    header: { color: "mint", pattern: "feet" },
    kind: "Baby registry",
    icon: "baby",
    photoUrl: "https://example.com/p.jpg",
  });
});

test("a list with nothing saved keeps the default band and a gift icon", () => {
  const look = listLook({ registry_type: "personal", event_type: "other", settings: {} });
  assert.equal(look.header, null);
  assert.equal(look.kind, "Wishlist");
  assert.equal(look.icon, "gift");
  assert.equal(look.photoUrl, null);
});

test("each kind of list gets its own icon", () => {
  assert.equal(listIcon("personal", "birthday"), "cake");
  assert.equal(listIcon("personal", "christmas"), "tree");
  assert.equal(listIcon("personal", "wedding"), "heart");
  assert.equal(listIcon("personal", "housewarming"), "home");
  assert.equal(listIcon("personal", "graduation"), "graduation");
  assert.equal(listIcon("personal", null), "gift");
});
