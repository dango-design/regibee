import assert from "node:assert/strict";
import { test } from "node:test";
import { contrast } from "./event-colors.ts";
import { INVITATION_STYLES, SCENE_DESIGNS, withScene, withStyle } from "./event-design.ts";
import {
  LIST_PICTURE_OPACITY,
  accentWithStyle,
  designFromHeader,
  designOccasion,
  designWithHeader,
  giftsOnSheet,
  giftsOpacity,
  headerColorOf,
  headerFromDesign,
  listCoverIcon,
  listDesign,
  readListDesign,
  sameListDesign,
  storeListDesign,
  styleAccent,
  stylesWithoutAccent,
  type ListDesign,
} from "./list-design.ts";
import { HEADER_COLORS, listHeader, parseHeaderChoice } from "./list-headers.ts";

const styled = (id: string): ListDesign => {
  const style = [...INVITATION_STYLES, ...SCENE_DESIGNS].find((s) => s.id === id)!;
  const start = designFromHeader(listHeader());
  return { color: style.color, pattern: style.pattern, font: style.font, design: withStyle(start.design, style) };
};

test("a list nobody designed has no design", () => {
  for (const settings of [null, undefined, {}, { header: { color: "rose", pattern: "dots" } }, { design: null }, { design: "x" }, { design: [] }]) {
    assert.equal(listDesign(settings), null);
  }
});

test("every header becomes a design and the same header again", () => {
  for (const color of HEADER_COLORS) {
    for (const photo of ["circle", "cover"] as const) {
      const header = { color: color.id, pattern: "hearts", font: "script", photo };
      const look = designFromHeader(listHeader(header));
      assert.deepEqual(headerFromDesign(look), header);
      assert.equal(headerColorOf(look.color)?.id, color.id);
      assert.equal(look.design.shape, "band");
    }
  }
});

test("every ready-made design saves and reads back the same, with a header older apps accept", () => {
  for (const style of [...INVITATION_STYLES, ...SCENE_DESIGNS]) {
    const look = styled(style.id);
    const read = listDesign({ design: JSON.parse(JSON.stringify(storeListDesign(look))) })!;
    assert.ok(sameListDesign(read, look), style.id);
    assert.equal(read.design.scene, look.design.scene);
    assert.equal(read.design.shape, look.design.shape);
    assert.deepEqual(parseHeaderChoice(headerFromDesign(look)), headerFromDesign(look));
  }
});

test("values it doesn't know fall back, and nothing only an invitation has is kept", () => {
  const read = readListDesign({
    color: "red; background: url(x)",
    pattern: "plaid",
    font: "wingdings",
    shape: "blob",
    scene: "../../etc",
    accent: "javascript:",
    opening: "envelope",
    reply_effect: "confetti",
    countdown: false,
    extra: "<script>",
  })!;
  assert.match(read.color, /^#[0-9a-f]{6}$/);
  assert.equal(read.pattern, "dots");
  assert.equal(read.font, "modern");
  assert.equal(read.design.shape, "band");
  assert.equal(read.design.photoPlacement, "frame");
  assert.deepEqual(Object.keys(storeListDesign(read)).sort(), ["color", "font", "pattern", "photo_placement", "section_opacity", "shape"]);
});

test("a scene's header has the scene's color and pattern, not the hidden cover's", () => {
  const start = designFromHeader(listHeader({ color: "iris", pattern: "waves" }));
  const look = { ...start, design: withScene(start.design, "painted-winter") };
  assert.equal(headerFromDesign(look).pattern, "snowflakes");
  assert.notEqual(headerFromDesign(look).color, "iris");
  // With the card back, its own color and pattern show again.
  assert.equal(headerFromDesign({ ...look, design: { ...look.design, cover: "card" } }).pattern, "waves");
});

test("a header changed in the phone app moves only what changed", () => {
  const look = styled("painted-winter");
  const before = headerFromDesign(look);
  const font = designWithHeader(look, before, { ...before, font: "poster" });
  assert.equal(font.font, "poster");
  assert.equal(font.color, look.color);
  assert.equal(font.design.scene, "painted-winter");
  const color = designWithHeader(look, before, { ...before, color: "rose" });
  assert.equal(headerColorOf(color.color)?.id, "rose");
  assert.equal(designWithHeader(look, before, { ...before, photo: "cover" }).design.photoPlacement, "top");
  // An app build from before fonts and photos sends neither.
  assert.deepEqual(designWithHeader(look, before, { color: before.color, pattern: before.pattern }), look);
  // A photo behind it all is "cover" to the app, so saving again there leaves it.
  const behind = { ...look, design: { ...look.design, photoPlacement: "behind" as const } };
  const saved = headerFromDesign(behind);
  assert.equal(designWithHeader(behind, saved, saved).design.photoPlacement, "behind");
});

test("gifts sit on a nearly solid sheet on any picture", () => {
  const scene = { ...styled("paper-woodland").design, sectionOpacity: 10 };
  assert.ok(giftsOnSheet(scene, null));
  assert.equal(giftsOpacity(scene, null), LIST_PICTURE_OPACITY);
  const photo = { ...styled("simple").design, photoPlacement: "behind" as const, sectionOpacity: 10 };
  assert.ok(giftsOnSheet(photo, "/photo.jpg"));
  assert.equal(giftsOpacity(photo, "/photo.jpg"), LIST_PICTURE_OPACITY);
  assert.equal(giftsOnSheet(photo, null), false);
  const picnic = styled("picnic").design;
  assert.equal(giftsOnSheet(picnic, null), false);
  assert.equal(giftsOnSheet({ ...picnic, sectionLayout: "sheet" }, null), true);
});

test("a design's accent reads on white, and replaces only another design's", () => {
  const [first, second] = INVITATION_STYLES;
  assert.deepEqual(stylesWithoutAccent(), []);
  for (const style of [...INVITATION_STYLES, ...SCENE_DESIGNS]) assert.ok(contrast(styleAccent(style), "#ffffff") >= 4.5, style.id);
  assert.equal(accentWithStyle("", first), styleAccent(first));
  assert.equal(accentWithStyle(styleAccent(first), second), styleAccent(second));
  assert.equal(accentWithStyle("#123abc", second), "#123abc");
});

test("the list's icon shows on a card, and across the page only when picked", () => {
  const { design } = designFromHeader(listHeader());
  assert.equal(listCoverIcon(design, "baby"), null);
  assert.equal(listCoverIcon({ ...design, icon: "cake" }, "baby"), "cake");
  assert.equal(listCoverIcon({ ...design, shape: "arch" }, "baby"), "baby");
  assert.equal(listCoverIcon({ ...design, shape: "arch", icon: "none" }, "baby"), null);
});

test("what shows first follows the registry's kind, or a wishlist's pattern", () => {
  assert.equal(designOccasion("baby", "holiday"), "baby");
  assert.equal(designOccasion(null, "holiday"), "christmas");
  assert.equal(designOccasion(null, "dots"), null);
});
