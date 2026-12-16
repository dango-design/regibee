// Run with: node --test src/lib/event-design.test.ts
// Node runs TypeScript directly since version 23.6.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DESIGN_KINDS,
  designInUse,
  firstDesigns,
  galleryDesigns,
  sceneAccent,
  styleAccent,
  BACKDROPS,
  bandIcon,
  BODY_FONTS,
  CARD_FRAMES,
  CARD_SHAPES,
  DEFAULT_DESIGN,
  defaultEventIcon,
  EVENT_ICONS,
  eventPatternsFor,
  hasSectionSurface,
  PHOTO_BEHIND_OPACITY,
  photoPlacement,
  sectionOpacity,
  INVITATION_STYLES,
  matchingStyle,
  readTitleFont,
  STYLES_SHOWN,
  stylesFor,
  TITLE_FONTS,
  withStyle,
  designToSend,
  INVITATION_SECTIONS,
  accentColor,
  eventBackdrop,
  eventCardLook,
  giftListsColor,
  hasColoredCover,
  eventDesign,
  eventOccasion,
  listedSections,
  moveSection,
  readEventDesign,
  reorderListed,
  sectionOrder,
  storedDesign,
  COVER_MOTIONS,
  hasPictureBehind,
  invitationScene,
  motionsFor,
  OPENINGS,
  playedCoverMotion,
  playedOpening,
  REPLY_EFFECTS,
  replyBurst,
  SCENE_DESIGNS,
  SCENE_OPACITY,
  sceneDesignsFor,
  startingReplyEffect,
  withScene,
} from "./event-design.ts";
import { OCCASION_IDS } from "./occasions.ts";

const DEFAULT_ORDER = INVITATION_SECTIONS.map((s) => s.id);

test("nothing saved is the default design", () => {
  assert.deepEqual(eventDesign(null), DEFAULT_DESIGN);
  assert.deepEqual(eventDesign({}), DEFAULT_DESIGN);
  assert.deepEqual(eventDesign("arch"), DEFAULT_DESIGN);
  assert.deepEqual(eventDesign([1, 2]), DEFAULT_DESIGN);
});

test("unknown choices fall back to the defaults", () => {
  const design = eventDesign({ backdrop: "plaid", shape: "star", frame: 3, body_font: "script", countdown: "no" });
  assert.deepEqual(design, DEFAULT_DESIGN);
});

test("known choices are read", () => {
  const design = eventDesign({ backdrop: "sage", shape: "arch", frame: "double", body_font: "classic", countdown: false });
  assert.equal(design.backdrop, "sage");
  assert.equal(design.shape, "arch");
  assert.equal(design.frame, "double");
  assert.equal(design.bodyFont, "classic");
  assert.equal(design.countdown, false);
});

test("the section order keeps what was saved and adds the rest where they belong", () => {
  assert.deepEqual(sectionOrder(undefined), DEFAULT_ORDER);
  // A saved order with every section is kept as it is.
  const reversed = [...DEFAULT_ORDER].reverse();
  assert.deepEqual(sectionOrder(reversed), reversed);
  // The message moved to the top. Sections saved before others existed get
  // the missing ones after the section they follow by default.
  assert.deepEqual(sectionOrder(["message", "details", "reply"]), [
    "message",
    "updates",
    "details",
    "reply",
    "guests",
    "wishlists",
    "signup",
    "exchange",
    "comments",
  ]);
  // The first section, when missing, goes first.
  assert.deepEqual(sectionOrder(["reply", "message"])[0], "details");
});

test("the section order skips unknown and repeated ids", () => {
  const order = sectionOrder(["comments", "photos", "comments", 4, "details"]);
  assert.equal(order[0], "comments");
  assert.equal(order.length, DEFAULT_ORDER.length);
  assert.equal(new Set(order).size, order.length);
});

test("only what differs from the defaults is saved", () => {
  assert.equal(storedDesign(DEFAULT_DESIGN), null);
  assert.deepEqual(storedDesign({ ...DEFAULT_DESIGN, frame: "line", countdown: false }), { frame: "line", countdown: false });
  const sections = sectionOrder(["comments", "details"]);
  assert.deepEqual(storedDesign({ ...DEFAULT_DESIGN, sections }), { sections });
});

test("a form's design is cleaned before it's saved", () => {
  assert.equal(readEventDesign(""), null);
  assert.equal(readEventDesign("not json"), null);
  assert.equal(readEventDesign(JSON.stringify({ backdrop: "none", shape: "rounded" })), null);
  assert.deepEqual(readEventDesign(JSON.stringify({ backdrop: "cream", extra: "<script>" })), { backdrop: "cream" });
  assert.deepEqual(readEventDesign({ body_font: "typewriter" }), { body_font: "typewriter" });
});

test("a backdrop follows the band when it matches", () => {
  assert.equal(eventBackdrop({ backdrop: "none" }, "#f9b8b9", "birthday"), null);
  const host = eventBackdrop({ backdrop: "match" }, "#a0e4d4", "birthday");
  const other = eventBackdrop({ backdrop: "match" }, "#f9b8b9", "birthday");
  assert.ok(host && other);
  assert.notEqual(host.light, other.light);
  // With no color of the host's, the occasion's.
  const occasion = eventBackdrop({ backdrop: "match" }, null, "baby_shower");
  assert.ok(occasion);
  // A fixed backdrop doesn't change with the band.
  assert.deepEqual(eventBackdrop({ backdrop: "sage" }, "#a0e4d4", "birthday"), eventBackdrop({ backdrop: "sage" }, null, "other"));
});

test("moving a section skips the ones the form doesn't list", () => {
  const order = sectionOrder(null);
  const listed = ["details", "reply", "guests", "comments"] as const;
  // Comments up, past guests.
  const up = moveSection(order, "comments", -1, [...listed]);
  assert.deepEqual(
    up.filter((id) => (listed as readonly string[]).includes(id)),
    ["details", "reply", "comments", "guests"],
  );
  // The unlisted sections keep their places.
  assert.equal(up.indexOf("message"), order.indexOf("message"));
  // The first can't go up, and the last can't go down.
  assert.deepEqual(moveSection(order, "details", -1, [...listed]), order);
  assert.deepEqual(moveSection(order, "comments", 1, [...listed]), order);
});

test("the form lists only the sections an event can show", () => {
  const order = sectionOrder(null);
  assert.deepEqual(listedSections(order, { hasMessage: false, editing: false, exchange: null, hasSignup: false }), [
    "details",
    "reply",
    "guests",
    "comments",
  ]);
  assert.deepEqual(listedSections(order, { hasMessage: true, editing: true, exchange: "draw", hasSignup: true }), [
    "details",
    "message",
    "updates",
    "reply",
    "guests",
    "signup",
    "exchange",
    "comments",
  ]);
  assert.ok(listedSections(order, { hasMessage: false, editing: false, exchange: "everyone", hasSignup: false }).includes("wishlists"));
});

test("a dragged order fills the listed sections' places", () => {
  const order = sectionOrder(null);
  const next = reorderListed(order, ["comments", "details", "reply", "guests"]);
  assert.equal(next[0], "comments");
  assert.equal(next[next.length - 1], "guests");
  assert.equal(next.indexOf("message"), order.indexOf("message"));
  assert.equal(new Set(next).size, order.length);
});

test("a form keeps choices it doesn't know and changes only what the host changed", () => {
  const saved = { backdrop: "confetti-paper", frame: "line", future: true };
  const edited = { ...eventDesign(saved), shape: "arch" };
  assert.deepEqual(designToSend(saved, edited), { backdrop: "confetti-paper", frame: "line", future: true, shape: "arch" });
  // Back to the default takes the key away.
  assert.deepEqual(designToSend(saved, { ...eventDesign(saved), frame: "none" }), { backdrop: "confetti-paper", future: true });
  assert.deepEqual(designToSend(null, DEFAULT_DESIGN), {});
});

test("every ready-made style uses choices that exist, and ids are unique", () => {
  assert.equal(new Set(INVITATION_STYLES.map((s) => s.id)).size, INVITATION_STYLES.length);
  const patterns = eventPatternsFor("other").map((p) => p.id);
  for (const style of INVITATION_STYLES) {
    assert.match(style.color, /^#[0-9a-f]{6}$/, style.id);
    assert.ok(patterns.includes(style.pattern), style.id);
    assert.ok(TITLE_FONTS.some((f) => f.id === style.font), style.id);
    const look = style.look ?? {};
    if (look.backdrop) assert.ok(BACKDROPS.some((b) => b.id === look.backdrop), style.id);
    if (look.shape) assert.ok(CARD_SHAPES.some((b) => b.id === look.shape), style.id);
    if (look.frame) assert.ok(CARD_FRAMES.some((b) => b.id === look.frame), style.id);
    if (look.bodyFont) assert.ok(BODY_FONTS.some((b) => b.id === look.bodyFont), style.id);
  }
});

test("a style sets the whole look but keeps the countdown and the sections", () => {
  const picnic = INVITATION_STYLES.find((s) => s.id === "picnic")!;
  const mine = { ...DEFAULT_DESIGN, shape: "arch", countdown: false, sections: [...DEFAULT_DESIGN.sections].reverse() };
  const design = withStyle(mine, picnic);
  assert.equal(design.frame, "dashed");
  assert.equal(design.backdrop, "cream");
  assert.equal(design.bodyFont, "handwritten");
  // Picnic doesn't set a shape, so it goes back to the default.
  assert.equal(design.shape, "rounded");
  assert.equal(design.countdown, false);
  assert.deepEqual(design.sections, mine.sections);
});

test("the chosen style is found only when the whole look matches", () => {
  const picnic = INVITATION_STYLES.find((s) => s.id === "picnic")!;
  const value = { color: picnic.color.toUpperCase(), pattern: picnic.pattern, font: picnic.font };
  assert.equal(matchingStyle(value, withStyle(DEFAULT_DESIGN, picnic))?.id, "picnic");
  assert.equal(matchingStyle(value, DEFAULT_DESIGN), undefined);
  assert.equal(matchingStyle(value, { ...withStyle(DEFAULT_DESIGN, picnic), frame: "line" }), undefined);
  // The first styles set nothing past the color, pattern and font, so they
  // still match a design that's otherwise the default, as saved before.
  const garden = INVITATION_STYLES.find((s) => s.id === "garden")!;
  assert.equal(matchingStyle({ color: garden.color, pattern: garden.pattern, font: garden.font }, DEFAULT_DESIGN)?.id, "garden");
});

test("styles that suit the event come first, and none go missing", () => {
  const potluck = stylesFor("potluck");
  assert.equal(potluck[0].id, "picnic");
  assert.equal(potluck.length, INVITATION_STYLES.length);
  assert.equal(new Set(potluck.map((s) => s.id)).size, INVITATION_STYLES.length);
  assert.equal(stylesFor("graduation")[0].id, "grad");
  assert.deepEqual(stylesFor("other"), INVITATION_STYLES);
  assert.ok(STYLES_SHOWN < INVITATION_STYLES.length);
});

test("new fonts are kept, and capital-only Poster isn't offered for the other words", () => {
  assert.equal(readTitleFont("poster"), "poster");
  assert.equal(readTitleFont("elegant"), "elegant");
  assert.equal(readTitleFont("handwritten"), "handwritten");
  assert.equal(readTitleFont("modern"), null);
  assert.ok(!BODY_FONTS.some((f) => f.id === "poster" || f.id === "script"));
  assert.equal(eventDesign({ body_font: "poster" }).bodyFont, DEFAULT_DESIGN.bodyFont);
  assert.equal(eventDesign({ body_font: "handwritten", frame: "dotted", backdrop: "stone" }).frame, "dotted");
});

test("party and food events see their patterns first", () => {
  assert.equal(eventPatternsFor("potluck")[0].id, "gingham");
  assert.equal(eventPatternsFor("gathering")[0].id, "confetti");
});

test("the band's icon follows the occasion until the host picks one", () => {
  assert.equal(bandIcon(eventDesign(null), "birthday"), "cake");
  assert.equal(bandIcon(eventDesign(null), "gathering"), "people");
  assert.equal(bandIcon(eventDesign(null), "other"), "party");
  assert.equal(bandIcon(eventDesign({ icon: "music" }), "birthday"), "music");
  assert.equal(bandIcon(eventDesign({ icon: "none" }), "birthday"), null);
  // An icon this version doesn't know is the occasion's.
  assert.equal(bandIcon(eventDesign({ icon: "rocket" }), "birthday"), "cake");
  assert.deepEqual(storedDesign({ ...DEFAULT_DESIGN, icon: "none" }), { icon: "none" });
  assert.deepEqual(designToSend({ backdrop: "sage" }, { ...eventDesign({ backdrop: "sage" }), icon: "sun" }), { backdrop: "sage", icon: "sun" });
});

test("an event's card gets its scene, or its background when there's no card", () => {
  const event = { event_type: "birthday", theme_color: "#a0e6d2", header_pattern: "flowers" };
  assert.deepEqual(eventCardLook(event), {
    themeColor: "#a0e6d2",
    headerPattern: "flowers",
    icon: "cake",
    scene: null,
    backdrop: null,
    titleFont: null,
    photoPlacement: null,
  });
  assert.equal(eventCardLook({ ...event, title_font: "script" }).titleFont, "script");
  // The scene shows with a card on it too, as at the top of the event's own page.
  assert.equal(eventCardLook({ ...event, design: { scene: "painted-winter", cover: "none" } }).scene, "painted-winter");
  assert.equal(eventCardLook({ ...event, design: { scene: "painted-winter" } }).scene, "painted-winter");
  // A photo behind it all takes the scene's place.
  const behind = { ...event, image_url: "https://example.com/p.jpg", design: { scene: "painted-winter", photo_placement: "behind" } };
  assert.equal(eventCardLook(behind).scene, null);
  assert.equal(eventCardLook(behind).photoPlacement, "behind");
  assert.equal(eventCardLook({ ...event, image_url: "https://example.com/p.jpg" }).photoPlacement, "top");
  // With a card, the cover's color is drawn, not the background's.
  assert.equal(eventCardLook({ ...event, design: { backdrop: "sage" } }).backdrop, null);
  const noCard = { ...event, design: { backdrop: "sage", cover: "none" } };
  assert.deepEqual(eventCardLook(noCard).backdrop, eventBackdrop(eventDesign(noCard.design), event.theme_color, "birthday"));
  assert.ok(eventCardLook(noCard).backdrop);
});

test("every occasion's icon is one the host can pick", () => {
  const ids = EVENT_ICONS.map((icon) => icon.id);
  for (const occasion of OCCASION_IDS) {
    assert.ok(ids.includes(defaultEventIcon(occasion)), occasion);
  }
});

test("the sections' opacity is a step of 5 between 0 and 100", () => {
  assert.equal(eventDesign(null).sectionOpacity, 55);
  assert.equal(eventDesign({ section_opacity: 0 }).sectionOpacity, 0);
  assert.equal(eventDesign({ section_opacity: 100 }).sectionOpacity, 100);
  assert.equal(eventDesign({ section_opacity: 63 }).sectionOpacity, 65);
  assert.equal(eventDesign({ section_opacity: 140 }).sectionOpacity, 100);
  assert.equal(eventDesign({ section_opacity: -3 }).sectionOpacity, 0);
  assert.equal(eventDesign({ section_opacity: "70" }).sectionOpacity, 55);
  assert.deepEqual(storedDesign({ ...DEFAULT_DESIGN, sectionOpacity: 0 }), { section_opacity: 0 });
});

test("the sections' layout and border are saved only when they differ", () => {
  const design = eventDesign({ section_layout: "sheet", section_border: "shadow" });
  assert.equal(design.sectionLayout, "sheet");
  assert.equal(design.sectionBorder, "shadow");
  assert.equal(eventDesign({ section_layout: "grid", section_border: "dotted" }).sectionLayout, "cards");
  assert.equal(eventDesign({ section_border: "dotted" }).sectionBorder, "light");
  assert.deepEqual(storedDesign(design), { section_layout: "sheet", section_border: "shadow" });
});

test("sections take the host's look only on a background", () => {
  assert.equal(hasSectionSurface(eventDesign(null)), false);
  assert.equal(hasSectionSurface(eventDesign({ backdrop: "sage" })), true);
});

test("the photo goes on top unless the host picks another place", () => {
  assert.equal(eventDesign(null).photoPlacement, "top");
  assert.equal(eventDesign({ photo_placement: "behind" }).photoPlacement, "behind");
  assert.equal(eventDesign({ photo_placement: "frame" }).photoPlacement, "frame");
  // A place a newer version saved falls back to the top.
  assert.equal(eventDesign({ photo_placement: "corner" }).photoPlacement, "top");
  assert.equal(storedDesign({ ...DEFAULT_DESIGN, photoPlacement: "top" }), null);
  assert.deepEqual(storedDesign({ ...DEFAULT_DESIGN, photoPlacement: "frame" }), { photo_placement: "frame" });
  assert.deepEqual(readEventDesign(JSON.stringify({ photo_placement: "behind" })), { photo_placement: "behind" });
});

test("the photo's place only counts with a photo", () => {
  const behind = eventDesign({ photo_placement: "behind" });
  assert.equal(photoPlacement(behind, null), null);
  assert.equal(photoPlacement(behind, "https://example.com/a.jpg"), "behind");
  assert.equal(photoPlacement(eventDesign(null), "https://example.com/a.jpg"), "top");
});

test("a photo behind the invitation gives the sections a solid fill", () => {
  const photo = "https://example.com/a.jpg";
  const behind = eventDesign({ photo_placement: "behind" });
  assert.equal(hasSectionSurface(behind, photo), true);
  assert.equal(hasSectionSurface(behind, null), false);
  assert.equal(hasSectionSurface(eventDesign({ photo_placement: "frame" }), photo), false);
  assert.equal(sectionOpacity(behind, photo), PHOTO_BEHIND_OPACITY);
  assert.equal(sectionOpacity({ ...behind, sectionOpacity: 100 }, photo), 100);
  assert.equal(sectionOpacity(behind, null), behind.sectionOpacity);
});

test("changing another choice keeps the photo's place", () => {
  const saved = { photo_placement: "behind", frame: "line" };
  assert.deepEqual(designToSend(saved, { ...eventDesign(saved), frame: "dashed" }), { photo_placement: "behind", frame: "dashed" });
  assert.deepEqual(designToSend(saved, { ...eventDesign(saved), photoPlacement: "top" }), { frame: "line" });
});

test("the accent is read, saved and sent only when it's a color", () => {
  assert.equal(eventDesign({ accent: "#FF9F8A" }).accent, "#ff9f8a");
  assert.equal(eventDesign({ accent: "red" }).accent, "");
  assert.deepEqual(storedDesign({ ...DEFAULT_DESIGN, accent: "#ff9f8a" }), { accent: "#ff9f8a" });
  assert.equal(storedDesign(DEFAULT_DESIGN), null);
  assert.equal(accentColor(DEFAULT_DESIGN), null);
  // An older form that doesn't know the accent keeps it.
  assert.deepEqual(designToSend({ accent: "#ff9f8a" }, { ...DEFAULT_DESIGN, accent: "#ff9f8a", backdrop: "sage" }), {
    accent: "#ff9f8a",
    backdrop: "sage",
  });
  assert.deepEqual(designToSend({ accent: "#ff9f8a" }, DEFAULT_DESIGN), {});
});

test("a photo on top or behind takes the cover's place, so its color shows nowhere", () => {
  assert.equal(hasColoredCover(DEFAULT_DESIGN, null), true);
  assert.equal(hasColoredCover({ photoPlacement: "frame" }, "photo.jpg"), true);
  assert.equal(hasColoredCover({ photoPlacement: "top" }, "photo.jpg"), false);
  assert.equal(hasColoredCover({ photoPlacement: "behind" }, "photo.jpg"), false);
  // The gift lists follow the accent, else the cover's color while there is a cover.
  assert.equal(giftListsColor(DEFAULT_DESIGN, "#a0e4d4", null), "#a0e4d4");
  assert.equal(giftListsColor(DEFAULT_DESIGN, "#a0e4d4", "photo.jpg"), null);
  assert.equal(giftListsColor({ ...DEFAULT_DESIGN, accent: "#ff9f8a" }, "#a0e4d4", "photo.jpg"), "#ff9f8a");
  assert.equal(giftListsColor({ ...DEFAULT_DESIGN, accent: "#ff9f8a" }, "#a0e4d4", null), "#ff9f8a");
});

test("a matching background follows the accent when a photo takes the cover's place", () => {
  const accent = eventBackdrop({ backdrop: "match", accent: "#ff9f8a", photoPlacement: "top" }, "#a0e4d4", "birthday", "photo.jpg");
  assert.deepEqual(accent, eventBackdrop({ backdrop: "match" }, "#ff9f8a", "birthday"));
  const cover = eventBackdrop({ backdrop: "match", accent: "#ff9f8a", photoPlacement: "frame" }, "#a0e4d4", "birthday", "photo.jpg");
  assert.deepEqual(cover, eventBackdrop({ backdrop: "match" }, "#a0e4d4", "birthday"));
  // No accent: the occasion's tint, not a cover color the host can't see.
  const tint = eventBackdrop({ backdrop: "match", accent: "", photoPlacement: "top" }, "#a0e4d4", "birthday", "photo.jpg");
  assert.deepEqual(tint, eventBackdrop({ backdrop: "match" }, null, "birthday"));
});

const onScene = { ...DEFAULT_DESIGN, scene: "painted-winter", cover: "none" as const };

test("the first scene drops the card, and taking the scene away brings it back", () => {
  const first = withScene(DEFAULT_DESIGN, "paper-woodland");
  assert.equal(first.scene, "paper-woodland");
  assert.equal(first.cover, "none");
  // The host turns the card on, then tries another scene: the card stays.
  const another = withScene({ ...first, cover: "card" }, "painted-moon");
  assert.equal(another.cover, "card");
  assert.deepEqual(withScene(first, ""), DEFAULT_DESIGN);
});

test("a scene this version doesn't know is none, and the form keeps it", () => {
  assert.equal(eventDesign({ scene: "oil-volcano" }).scene, "");
  assert.deepEqual(designToSend({ scene: "oil-volcano" }, eventDesign({ scene: "oil-volcano" })), { scene: "oil-volcano" });
});

test("the scene, the card and what moves are saved only when they differ", () => {
  assert.equal(storedDesign(DEFAULT_DESIGN), null);
  const saved = { scene: "paper-garden", cover: "none", opening: "words", cover_motion: "foil", reply_effect: "scene" };
  assert.deepEqual(readEventDesign(JSON.stringify(saved)), saved);
  assert.equal(readEventDesign({ opening: "explode", cover_motion: "spin", reply_effect: "stamp", cover: "box" }), null);
});

test("a photo behind it all takes the scene's place", () => {
  assert.equal(invitationScene(onScene)?.id, "painted-winter");
  assert.equal(invitationScene({ ...onScene, photoPlacement: "behind" }, "photo.jpg"), null);
  assert.equal(invitationScene({ ...onScene, photoPlacement: "top" }, "photo.jpg")?.id, "painted-winter");
  assert.equal(hasPictureBehind(DEFAULT_DESIGN), false);
  assert.equal(hasPictureBehind({ ...DEFAULT_DESIGN, photoPlacement: "behind" }, "photo.jpg"), true);
});

test("on a scene, the sections get a nearly solid fill", () => {
  assert.equal(hasSectionSurface(onScene), true);
  assert.equal(sectionOpacity(onScene), SCENE_OPACITY);
  assert.equal(sectionOpacity({ ...onScene, sectionOpacity: 100 }), 100);
});

test("without a card, the cover's color shows nowhere", () => {
  assert.equal(hasColoredCover(onScene, null), false);
  assert.equal(hasColoredCover({ ...onScene, cover: "card" }, null), true);
  assert.equal(giftListsColor(onScene, "#d9c8f0", null), null);
});

test("only motion that works with the invitation is offered", () => {
  const ids = (list: typeof OPENINGS, design: typeof DEFAULT_DESIGN, pattern = "dots", photo?: string) =>
    motionsFor(list, design, pattern, photo).map((choice) => choice.id);
  assert.deepEqual(ids(OPENINGS, onScene), ["none", "words", "write", "settle", "puff"]);
  assert.deepEqual(ids(COVER_MOTIONS, onScene), ["none", "foil"]);
  const card = { ...DEFAULT_DESIGN, frame: "line" };
  assert.deepEqual(ids(OPENINGS, card), ["none", "words", "write", "puff", "envelope", "fold", "sweep", "frame", "bloom"]);
  // A plain card has no pattern to bloom or drift, and no frame to draw.
  assert.ok(!ids(OPENINGS, DEFAULT_DESIGN, "plain").includes("bloom"));
  assert.ok(!ids(OPENINGS, DEFAULT_DESIGN, "plain").includes("frame"));
  assert.ok(!ids(COVER_MOTIONS, DEFAULT_DESIGN, "plain").includes("drift"));
  // In a frame, the photo takes the icon's place.
  assert.ok(!ids(COVER_MOTIONS, { ...DEFAULT_DESIGN, photoPlacement: "frame" }, "dots", "photo.jpg").includes("icon"));
  assert.deepEqual(ids(REPLY_EFFECTS, DEFAULT_DESIGN), ["none", "confetti"]);
});

test("a choice that no longer works falls back", () => {
  assert.equal(playedOpening({ ...onScene, opening: "envelope" }, "dots"), "words");
  assert.equal(playedOpening({ ...onScene, opening: "none" }, "dots"), "none");
  assert.equal(playedCoverMotion({ ...onScene, coverMotion: "snow" }, "dots"), "none");
  assert.equal(playedCoverMotion({ ...onScene, coverMotion: "foil" }, "dots"), "foil");
});

test("a reply brings down what the scene has, or confetti", () => {
  assert.equal(replyBurst({ ...onScene, replyEffect: "none" }), null);
  assert.equal(replyBurst({ ...onScene, replyEffect: "scene" }), "snow");
  assert.equal(replyBurst({ ...onScene, replyEffect: "confetti" }), "confetti");
  // Stars don't fall, and an invitation without a scene has nothing to match.
  assert.equal(replyBurst({ ...onScene, scene: "painted-moon", replyEffect: "scene" }), "confetti");
  assert.equal(replyBurst({ ...DEFAULT_DESIGN, replyEffect: "scene" }), "confetti");
});

test("new parties start with a reply effect, and quieter events don't", () => {
  assert.equal(startingReplyEffect("baby_shower"), "scene");
  for (const type of ["meal_train", "gathering", "other"]) assert.equal(startingReplyEffect(type), "none");
});

test("every scene is a design with no card, and baby showers see theirs first", () => {
  for (const style of SCENE_DESIGNS) {
    const value = { color: style.color, pattern: style.pattern, font: style.font };
    assert.equal(matchingStyle(value, withStyle(DEFAULT_DESIGN, style))?.id, style.id);
    assert.equal(withStyle(DEFAULT_DESIGN, style).cover, "none");
  }
  const baby = sceneDesignsFor("baby_shower");
  assert.equal(baby.length, SCENE_DESIGNS.length);
  assert.ok(baby.slice(0, 6).every((style) => style.suits?.length === 1 && style.suits[0] === "baby"));
});

const designNamed = (id: string) => [...INVITATION_STYLES, ...SCENE_DESIGNS].find((style) => style.id === id)!;

test("the gallery has every design once, the ones that suit first, with a card among the first few", () => {
  const baby = galleryDesigns("baby");
  assert.equal(baby.length, INVITATION_STYLES.length + SCENE_DESIGNS.length);
  assert.equal(new Set(baby.map((style) => style.id)).size, baby.length);
  assert.deepEqual(
    baby.slice(0, 5).map((style) => style.id),
    ["painted-moon", "paper-woodland", "sweet", "print-stork", "painted-ducks"],
  );
  const firstOther = baby.findIndex((style) => !style.suits?.includes("baby"));
  assert.ok(baby.slice(firstOther).every((style) => !style.suits?.includes("baby")));
  // A wishlist for no occasion doesn't open on storks and cribs.
  const any = galleryDesigns(null);
  assert.equal(any.length, baby.length);
  assert.ok(any.slice(0, 20).every((style) => style.suits?.join() !== "baby"));
  for (const kind of DESIGN_KINDS) assert.ok(baby.some((style) => style.suits?.includes(kind.id)), kind.id);
});

test("a get-together opens on a cookout and a game night, and can be narrowed down to games or outdoors", () => {
  const first = galleryDesigns(eventOccasion("gathering")).slice(0, 2);
  assert.deepEqual(first.map((style) => style.id), ["print-cookout", "paper-games"]);
  // Weddings and birthdays still open on their own.
  assert.equal(galleryDesigns("wedding")[0].id, "paper-garden");
  assert.equal(galleryDesigns("birthday")[0].id, "painted-balloons");
  for (const kind of ["games", "outdoors"] as const) {
    const designs = galleryDesigns(null).filter((style) => style.suits?.includes(kind));
    assert.ok(designs.some((style) => style.look?.scene) && designs.some((style) => !style.look?.scene), kind);
  }
});

test("the picked design is always among the first few", () => {
  const designs = galleryDesigns("baby");
  assert.deepEqual(firstDesigns(designs, 5, null), designs.slice(0, 5));
  assert.deepEqual(firstDesigns(designs, 5, designs[2].id), designs.slice(0, 5));
  assert.deepEqual(firstDesigns(designs, 5, "spooky"), [...designs.slice(0, 4), designNamed("spooky")]);
});

test("an invitation with a few things changed still counts as its design", () => {
  const picnic = designNamed("picnic");
  const value = { color: picnic.color, pattern: picnic.pattern, font: picnic.font };
  const design = withStyle(DEFAULT_DESIGN, picnic);
  assert.equal(designInUse(value, design, null), picnic);
  assert.equal(designInUse({ ...value, font: "script" }, design, picnic), picnic);
  assert.equal(designInUse({ ...value, font: "script" }, design, null), null);
  // Another scene is another design.
  assert.equal(designInUse(value, withScene(design, "painted-sea"), picnic)?.id, "painted-sea");
});

test("a scene's accent is its ready-made design's", () => {
  assert.equal(sceneAccent("painted-sea"), styleAccent(designNamed("painted-sea")));
  assert.equal(sceneAccent("nowhere"), "");
});

test("a scene moves until the host makes it still, whichever scene it is", () => {
  assert.equal(eventDesign({ scene: "painted-sea" }).sceneMotion, true);
  const still = eventDesign({ scene: "painted-sea", scene_motion: false });
  assert.equal(still.sceneMotion, false);
  assert.deepEqual(storedDesign(still), { scene: "painted-sea", scene_motion: false });
  assert.equal(withStyle(still, designNamed("painted-moon")).sceneMotion, false);
  // Moving again leaves nothing saved.
  assert.deepEqual(designToSend({ scene: "painted-sea", scene_motion: false }, { ...still, sceneMotion: true }), { scene: "painted-sea" });
});
