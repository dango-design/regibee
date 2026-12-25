import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanInspirationLink, inspirationName, inspirationSite, isSocialPost, parseInspiration } from "./inspiration.ts";

test("knows a post on a social site", () => {
  for (const url of [
    "https://www.instagram.com/reel/abc123/?igsh=xyz",
    "https://www.instagram.com/someone/reel/abc123/",
    "https://www.instagram.com/p/abc123/",
    "https://vm.tiktok.com/ZMabc/",
    "https://www.tiktok.com/t/ZTabc/",
    "https://www.tiktok.com/@someone/video/123",
    "https://youtube.com/shorts/abc?si=xyz",
    "https://www.youtube.com/watch?v=abc",
    "https://youtu.be/abc",
    "https://pin.it/abc",
    "https://www.pinterest.com/pin/123/",
    "https://www.facebook.com/reel/123",
    "https://www.facebook.com/share/r/abc/",
    "https://www.threads.com/@someone/post/abc",
    "https://x.com/someone/status/123",
  ]) {
    assert.equal(isSocialPost(url), true, url);
  }
});

test("leaves shops, profiles and lookalike addresses to the item form", () => {
  for (const url of [
    "https://a.co/d/abc",
    "https://www.target.com/p/lamp/-/A-1",
    "https://shop.tiktok.com/view/product/123",
    "https://www.tiktok.com/view/product/123",
    "https://www.instagram.com/someone/",
    "https://www.facebook.com/marketplace/item/123",
    "https://nottiktok.com/t/abc/",
    "https://tiktok.com.example.com/t/abc/",
    "https://netflix.com/title/1",
    "javascript:alert(1)",
    "",
    null,
  ]) {
    assert.equal(isSocialPost(url), false, String(url));
  }
});

test("the same video shared twice has one link", () => {
  assert.equal(
    cleanInspirationLink("https://www.instagram.com/reel/abc/?igsh=me&utm_source=ig_web_copy_link"),
    "https://www.instagram.com/reel/abc/",
  );
  assert.equal(cleanInspirationLink("https://youtube.com/shorts/abc?si=me"), "https://youtube.com/shorts/abc");
  // The part that says which video stays.
  assert.equal(cleanInspirationLink("https://www.youtube.com/watch?v=abc&si=me"), "https://www.youtube.com/watch?v=abc");
  // On another site, the same setting may matter.
  assert.equal(cleanInspirationLink("https://shop.example.com/?source=2"), "https://shop.example.com/?source=2");
});

test("a save needs a link, a name or a note", () => {
  assert.deepEqual(parseInspiration({ url: "https://pin.it/abc" }).fields, { url: "https://pin.it/abc", title: null, note: null });
  assert.deepEqual(parseInspiration({ note: "  Cozy reading corner " }).fields, {
    url: null,
    title: null,
    note: "Cozy reading corner",
  });
  assert.equal(parseInspiration({ url: " ", title: "", note: "" }).error, "Add a link or a note.");
  assert.equal(parseInspiration(null).error, "Add a link or a note.");
});

test("checks the link, and adds https:// to one typed without it", () => {
  assert.equal(parseInspiration({ url: "example.com/room" }).fields?.url, "https://example.com/room");
  for (const url of ["javascript:alert(1)", "not a link", "ftp://example.com/x"]) {
    assert.match(parseInspiration({ url }).error ?? "", /doesn't look right/, url);
  }
  assert.match(parseInspiration({ note: "a".repeat(1001) }).error ?? "", /under 1000/);
  assert.match(parseInspiration({ title: "a".repeat(301) }).error ?? "", /under 300/);
});

test("names a save from its title, or from what the link is", () => {
  assert.equal(inspirationName({ url: "https://pin.it/a", title: "Green kitchen" }), "Green kitchen");
  assert.equal(inspirationName({ url: "https://vm.tiktok.com/a/", title: null }), "TikTok video");
  assert.equal(inspirationName({ url: "https://www.example.com/a", title: null }), "example.com");
  assert.equal(inspirationName({ url: null, title: null }), "Note");
  assert.equal(inspirationSite("https://m.youtube.com/watch?v=a"), "YouTube");
  // A site's own name isn't the post's.
  assert.equal(parseInspiration({ url: "https://vm.tiktok.com/a/", title: "TikTok - Make Your Day" }).fields?.title, null);
});
