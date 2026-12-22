import { test } from "node:test";
import assert from "node:assert/strict";
import { findSameItem, itemMatchKey, sameItemMessage } from "./item-match.ts";

const target = {
  id: "1",
  title: "Hatch Rest",
  external_url: "https://www.target.com/p/hatch-rest/-/A-12345678",
  gtin: "00819956000350",
};
const typed = { id: "2", title: "Socks", external_url: null, gtin: null };

test("a store's links match by product number, other links by address", () => {
  assert.equal(
    itemMatchKey("https://www.target.com/p/hatch-rest/-/A-12345678?registryId=abc"),
    itemMatchKey("https://www.target.com/p/new-name/-/A-12345678"),
  );
  assert.equal(itemMatchKey("https://www.shop.example/thing/#reviews"), itemMatchKey("https://shop.example/thing"));
  assert.notEqual(itemMatchKey("https://shop.example/thing?color=1"), itemMatchKey("https://shop.example/thing?color=2"));
  assert.equal(itemMatchKey("not a link"), null);
  assert.equal(itemMatchKey(null), null);
});

test("the same link is the same item, whatever its barcode", () => {
  assert.deepEqual(findSameItem([typed, target], { url: "https://www.target.com/p/x/-/A-12345678", gtin: null }), {
    id: "1",
    title: "Hatch Rest",
    by: "link",
    store: "Target",
  });
});

test("the same barcode at another store is the same product", () => {
  const amazon = "https://www.amazon.com/dp/B06XMXV8TT";
  // The 12-digit UPC and the saved 14 digits are the same number.
  const same = findSameItem([typed, target], { url: amazon, gtin: "819956000350" });
  assert.equal(same?.by, "barcode");
  assert.equal(same?.store, "Target");
  // Another barcode is another product, or another color of it.
  assert.equal(findSameItem([typed, target], { url: amazon, gtin: "00036000291452" }), null);
});

test("no barcode, or a bad one, matches nothing", () => {
  const items = [typed, { ...target, gtin: null }, { ...target, id: "3", gtin: undefined }];
  assert.equal(findSameItem(items, { url: "https://www.amazon.com/dp/B06XMXV8TT", gtin: null }), null);
  assert.equal(findSameItem([typed], { url: null, gtin: "" }), null);
  assert.equal(findSameItem([{ ...target, gtin: "123" }], { url: null, gtin: "123" }), null);
});

test("the message names the store when the product is from another page", () => {
  assert.equal(sameItemMessage({ title: "Hatch Rest", by: "link", store: "Target" }), "“Hatch Rest” is already on this list.");
  assert.equal(
    sameItemMessage({ title: "Hatch Rest", by: "barcode", store: "Target" }),
    "“Hatch Rest” from Target is the same product, and it's already on this list.",
  );
  // An item whose link was taken off keeps no barcode, but a message still has to work.
  assert.equal(sameItemMessage({ title: "Hatch Rest", by: "barcode", store: null }), "“Hatch Rest” is already on this list.");
});
