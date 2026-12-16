import { test } from "node:test";
import assert from "node:assert/strict";
import { linkReviewHeading, linkReviewMessage, linkSide, swapsToMake, turnedBack } from "./link-swaps.ts";

const PLAIN = "https://www.amazon.com/dp/B0EXAMPLE1";
const REGISTRY = `${PLAIN}?colid=EXAMPLE&coliid=IEXAMPLE`;
const swap = { from_url: PLAIN, to_url: REGISTRY };

test("says which link an item has now", () => {
  assert.equal(linkSide(swap, REGISTRY), "after");
  assert.equal(linkSide(swap, PLAIN), "before");
  assert.equal(linkSide(swap, "https://www.target.com/p/-/A-12345678"), null);
  assert.equal(linkSide(swap, null), null);
});

test("an old link counts as put back only while the item has it", () => {
  assert.equal(turnedBack(swap, PLAIN), true);
  assert.equal(turnedBack(swap, REGISTRY), false);
  // Someone gave the item another plain link, which can be swapped.
  assert.equal(turnedBack(swap, "https://www.amazon.com/dp/B0EXAMPLE2"), false);
  assert.equal(turnedBack(undefined, PLAIN), false);
});

test("leaves an old link that was put back alone while another item wants the same registry link", () => {
  const kept = { id: "kept", key: "amazon:B0EXAMPLE1" };
  const fresh = { id: "fresh", key: "amazon:B0EXAMPLE1" };
  assert.deepEqual(swapsToMake([kept, fresh], new Set(["kept"])), [fresh]);
  // Asked for on its own, from the product's page.
  assert.deepEqual(swapsToMake([kept], new Set(["kept"])), [kept]);
  // Other products are swapped as usual.
  const other = { id: "other", key: "amazon:B0EXAMPLE2" };
  assert.deepEqual(swapsToMake([other, fresh], new Set()), [other, fresh]);
});

test("names the store when every link is for one", () => {
  const amazon = { storeName: "Amazon" };
  const target = { storeName: "Target" };
  assert.equal(linkReviewHeading([amazon]), "Amazon registry link added to 1 item");
  assert.equal(linkReviewHeading([amazon, amazon]), "Amazon registry links added to 2 items");
  assert.equal(linkReviewHeading([amazon, target]), "Registry links added to 2 items");
  assert.equal(linkReviewMessage([amazon]), "Gifts bought through a registry link count toward your Amazon registry.");
  assert.equal(linkReviewMessage([amazon, target]), "Gifts bought through a registry link count toward your store registries.");
});
