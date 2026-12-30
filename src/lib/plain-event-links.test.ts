import assert from "node:assert/strict";
import { test } from "node:test";
import { plainEventLinks } from "./plain-event-links.ts";

const gifts = (slugs: string[]) => ({ titles: slugs, note: null, slugs });

test("an email's links work without being any guest's own", () => {
  const links = plainEventLinks("garden-party", "https://example.com");
  assert.equal(links.rsvpUrl, "https://example.com/e/garden-party");
  assert.equal(links.calendarUrl, "https://example.com/e/garden-party#calendar");
  assert.equal(links.giftsUrl(gifts(["mayas-list"]), "link"), "https://example.com/r/mayas-list");
  assert.equal(links.giftsUrl(gifts(["one", "two"]), "link"), "https://example.com/e/garden-party#gifts");
  assert.equal(links.giftsUrl(gifts(["mayas-list"]), "mention"), "https://example.com/e/garden-party#gifts");
});
