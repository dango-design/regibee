// Run with: node --test src/lib/event-email-colors.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { THEME_COLOR_PRESETS, contrast } from "./event-colors.ts";
import { EMAIL_COLORS, EMAIL_MUTED, EMAIL_TEXT, emailBoxStyle, emailButton, emailLayout, emailLink } from "./email-font.ts";
import { coverColors, eventEmailColors, type EmailColorsEvent } from "./event-email-colors.ts";
import { BACKDROPS } from "./event-design.ts";
import { EVENT_SCENES } from "./event-scenes.ts";
import { OCCASIONS } from "./occasions.ts";

const COLORS = [
  "#000000",
  "#ffffff",
  "#fffef0",
  "#ff0000",
  "#00ff00",
  "#0000ff",
  "#ffff00",
  "#1b2a4a",
  "#777777",
  "#888888",
  ...THEME_COLOR_PRESETS.map((p) => p.color),
];

/** Every pair of text and what's behind it in the email passes WCAG AA. */
function assertReadable(event: EmailColorsEvent) {
  const colors = eventEmailColors(event);
  const about = `${JSON.stringify(event)} gave ${JSON.stringify(colors)}`;
  for (const surface of ["#ffffff", colors.tint]) {
    for (const text of [colors.link, EMAIL_TEXT, EMAIL_MUTED]) {
      assert.ok(contrast(text, surface) >= 4.5, `${text} on ${surface}: ${about}`);
    }
  }
  assert.ok(contrast(colors.onButton, colors.button) >= 4.5, `the button: ${about}`);
  // A pale button has a line around it, so it still looks like a button.
  assert.ok(contrast(colors.button, "#ffffff") >= 3 || colors.buttonBorder, `the button's edge: ${about}`);
}

test("every text color reads, whatever the host picks", () => {
  for (const { id } of OCCASIONS) assertReadable({ event_type: id });
  for (const color of COLORS) {
    assertReadable({ event_type: "birthday", theme_color: color });
    for (const accent of COLORS) assertReadable({ event_type: "birthday", theme_color: color, design: { accent } });
    for (const { id } of BACKDROPS) assertReadable({ event_type: "birthday", theme_color: color, design: { backdrop: id } });
  }
  for (const { id } of EVENT_SCENES) assertReadable({ event_type: "birthday", design: { scene: id, cover: "none" } });
});

test("the colors are the cover's: the host's, or the occasion's when they picked none", () => {
  const shower = eventEmailColors({ event_type: "baby_shower" });
  assert.equal(shower.link, coverColors(null, "baby_shower").ink);
  assert.equal(shower.button, shower.link);
  const green = eventEmailColors({ event_type: "baby_shower", theme_color: "#a0e4d4" });
  assert.notEqual(green.link, shower.link);
  assert.equal(green.border, "#a0e4d4");
  // The card keeps an edge on a nearly white color.
  const pale = eventEmailColors({ event_type: "baby_shower", theme_color: "#fffef0" });
  assert.ok(contrast(pale.border, "#ffffff") > 1.1);
});

test("a scene with no card, or an accent on a photo, takes the hidden cover color's place", () => {
  const scene = { event_type: "baby_shower", theme_color: "#1b2a4a", design: { scene: "paper-woodland", cover: "none" } };
  assert.deepEqual(eventEmailColors(scene), eventEmailColors({ ...scene, theme_color: null }));
  const photo = { event_type: "baby_shower", theme_color: "#1b2a4a", image_url: "photo.jpg", design: { accent: "#ff9f8a" } };
  assert.deepEqual(eventEmailColors(photo), eventEmailColors({ ...photo, theme_color: null }));
  assert.equal(eventEmailColors(photo).button, "#ff9f8a");
});

test("an email with no colors of its own keeps Regibee's", () => {
  assert.equal(emailButton("#", "Go"), emailButton("#", "Go", EMAIL_COLORS));
  assert.match(emailButton("#", "Go"), /background-color:#004659;color:#ffffff;padding/);
  assert.match(emailLink("#", "Go"), /color:#004659/);
  assert.match(emailBoxStyle(), /background:#F0FAFC/);
  const email = emailLayout({ heading: "Hi", body: "<p>Hello</p>" });
  assert.match(email, /background:#F0FAFC;padding:24px/);
  assert.match(email, /border:1px solid #D5E9EE;border-radius:16px;padding:26px 24px/);
});
