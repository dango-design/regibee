import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { hidePhotoAsk, offerPhotoAsk, photoAskText, shownPhotoAsk, subscribePhotoAsk } from "./photo-ask.ts";

const asks = { success: true, photoAsk: { publicId: "k7m2p9qx4t" } };

afterEach(() => hidePhotoAsk());

test("the line names the person, and fits a couple and nobody", () => {
  assert.equal(photoAskText("Sam"), "Add a photo so Sam can see it's you.");
  assert.equal(photoAskText("Remi & Max"), "Add a photo so Remi & Max can see it's you.");
  assert.equal(photoAskText(), "Add a photo so they can see it's you.");
});

test("only a result that asks shows the line", () => {
  for (const result of [undefined, null, "ok", { success: true }, { error: "No" }, { photoAsk: null }, { photoAsk: {} }]) {
    offerPhotoAsk("home", result);
    assert.equal(shownPhotoAsk(), null);
  }
  offerPhotoAsk("home", asks, "Sam");
  assert.deepEqual(shownPhotoAsk(), { spot: "home", publicId: "k7m2p9qx4t", text: "Add a photo so Sam can see it's you." });
});

test("one shows at a time, where the last action was", () => {
  offerPhotoAsk("first", asks, "Sam");
  offerPhotoAsk("second", asks, "Ana");
  assert.equal(shownPhotoAsk()?.spot, "second");
  // The first place going away leaves the second alone.
  hidePhotoAsk("first");
  assert.equal(shownPhotoAsk()?.spot, "second");
  // An action that doesn't ask leaves it too.
  offerPhotoAsk("third", { success: true });
  assert.equal(shownPhotoAsk()?.spot, "second");
  hidePhotoAsk("second");
  assert.equal(shownPhotoAsk(), null);
});

test("listeners hear it come and go, once each", () => {
  let heard = 0;
  const stop = subscribePhotoAsk(() => heard++);
  offerPhotoAsk("home", asks);
  hidePhotoAsk();
  hidePhotoAsk();
  stop();
  offerPhotoAsk("home", asks);
  assert.equal(heard, 2);
});
