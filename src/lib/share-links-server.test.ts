// Run with: node --test src/lib/share-links-server.test.ts
//
// The addresses of the pictures in link previews and invitation emails.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { designCardUrl, listCardUrl, profileCardUrl } from "./share-links-server.ts";

/** The version these pictures had before any pattern was redrawn. */
const firstVersion = (parts: unknown[]) => createHash("sha1").update(JSON.stringify(parts)).digest("hex").slice(0, 12);
const version = (url: string) => new URL(url, "https://example.com").searchParams.get("v");

const list = (pattern: string) => {
  const header = { color: "sky", pattern };
  const parts = ["Ada's wishlist", "personal", null, null, header];
  return {
    now: version(listCardUrl({ id: "l1", slug: "ada-abc", title: "Ada's wishlist", registry_type: "personal", event_type: null, photo_url: null, settings: { header } })),
    first: firstVersion(parts),
  };
};
const profile = (pattern: string) => {
  const header = { color: "sky", pattern };
  return {
    now: version(profileCardUrl({ public_id: "p1", full_name: "Ada", avatar_url: null }, header)),
    first: firstVersion(["Ada", null, header]),
  };
};
const invitation = (pattern: string) => ({
  now: version(
    designCardUrl({ id: "e1", title: "Picnic", hosted_by: "Ada", event_type: "party", event_date: null, theme_color: "#ff9f8a", header_pattern: pattern, title_font: null, design: null } as unknown as Parameters<typeof designCardUrl>[0]),
  ),
  first: firstVersion(["Picnic", "Ada", "party", null, "#ff9f8a", pattern, null, null]),
});

test("pictures with Gingham get a new address, so apps fetch the fixed one", () => {
  for (const card of [list, profile, invitation]) assert.notEqual(card("gingham").now, card("gingham").first, card.name);
});

test("pictures with any other pattern keep their address", () => {
  for (const pattern of ["waves", "dots", "toString"]) {
    for (const card of [list, profile, invitation]) assert.equal(card(pattern).now, card(pattern).first, `${card.name} ${pattern}`);
  }
  // A list or a profile whose owner never picked a header.
  assert.equal(version(profileCardUrl({ public_id: "p1", full_name: "Ada", avatar_url: null }, null)), firstVersion(["Ada", null, null]));
});

test("a list's picture gets a new address when its design changes", () => {
  const address = (design?: object) =>
    version(listCardUrl({ id: "l1", slug: "ada-abc", title: "Ada's wishlist", settings: { header: { color: "sky", pattern: "dots" }, ...(design && { design }) } }));
  const winter = address({ scene: "painted-winter", cover: "none" });
  assert.notEqual(winter, address());
  assert.notEqual(winter, address({ scene: "painted-aurora", cover: "none" }));
});
