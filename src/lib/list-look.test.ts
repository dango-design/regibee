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

test("a wishlist's icon follows its header, not the occasion it was made for", () => {
  const christmas = { registry_type: "personal", event_type: "christmas" };
  const holiday = listLook({ ...christmas, settings: { header: { color: "mint", pattern: "holiday" } } });
  assert.equal(holiday.icon, "tree");
  assert.equal(holiday.kind, "Wishlist");
  assert.equal(listLook({ ...christmas, settings: { header: { color: "mint", pattern: "dots" } } }).icon, "gift");
  assert.equal(listLook({ ...christmas, settings: {} }).icon, "gift");
});

test("baby and wedding registries keep their own icons", () => {
  assert.equal(listIcon("baby", null, "holiday"), "baby");
  assert.equal(listIcon("personal", "wedding", "flowers"), "heart");
  assert.equal(listIcon("personal", "wedding"), "heart");
});
