import { test } from "node:test";
import assert from "node:assert/strict";
import { drawnCover, listIcon, listLook } from "./list-look.ts";

test("a list's look reads its header, kind, icon and photo", () => {
  const look = listLook({
    registry_type: "baby",
    event_type: null,
    settings: { header: { color: "mint", pattern: "feet" } },
    photo_url: "https://example.com/p.jpg",
  });
  assert.deepEqual(look, {
    header: { color: "mint", pattern: "feet" },
    cover: null,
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

const designed = (design: object, photo_url: string | null = null) =>
  listLook({ registry_type: "personal", event_type: null, settings: { header: { color: "sky", pattern: "stars" }, design }, photo_url });

test("a list with a design shows its scene, or its card's color and pattern", () => {
  const onScene = designed({ scene: "painted-winter", cover: "none", color: "#c3e3e8", pattern: "snowflakes" });
  assert.equal(drawnCover(onScene)?.scene?.id, "painted-winter");
  // With a card, the card covers the scene.
  const withCard = designed({ scene: "painted-winter", color: "#123456", pattern: "waves" });
  assert.deepEqual(drawnCover(withCard), { scene: null, color: "#123456", pattern: "waves", noIcon: false });
  // A photo behind the page takes the scene's place.
  const photoBehind = designed({ scene: "painted-winter", cover: "none", photo_placement: "behind" }, "https://example.com/p.jpg");
  assert.equal(drawnCover(photoBehind)?.scene, null);
});

test("a list with no design has no cover, and nor does a look from an older server", () => {
  assert.equal(drawnCover(listLook({ registry_type: "baby", settings: { header: { color: "mint", pattern: "feet" } } })), null);
  assert.equal(drawnCover({ header: null, kind: "Wishlist", icon: "gift", photoUrl: null }), null);
  assert.equal(drawnCover(null), null);
});

test("a scene this version doesn't know leaves the header to draw", () => {
  const look = designed({ scene: "painted-winter", cover: "none" });
  assert.equal(drawnCover({ ...look, cover: { ...look.cover!, scene: "not-drawn-yet" } }), null);
});

test("the icon picked in the design takes the place of the list's own", () => {
  assert.equal(designed({ icon: "cake" }).icon, "cake");
  assert.equal(designed({}).icon, listIcon("personal", null, "stars"));
  const none = designed({ icon: "none" });
  assert.equal(drawnCover(none)?.noIcon, true);
  // Older app builds still get an icon to draw.
  assert.equal(none.icon, listIcon("personal", null, "stars"));
});
