// Run with: node --test src/lib/event-design.test.ts
// Node runs TypeScript directly since version 23.6.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bandIcon,
  DEFAULT_DESIGN,
  defaultEventIcon,
  EVENT_ICONS,
  hasSectionSurface,
  designToSend,
  INVITATION_SECTIONS,
  eventBackdrop,
  eventDesign,
  listedSections,
  moveSection,
  readEventDesign,
  reorderListed,
  sectionOrder,
  storedDesign,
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
