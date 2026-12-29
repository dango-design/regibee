import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanProductLink, linkToSave } from "./clean-link.ts";
import { exactMatchKey, itemMatchKey } from "./item-match.ts";

const same = (link: string) => assert.equal(cleanProductLink(link), link);

test("an Amazon search link keeps only the product and its size", () => {
  assert.equal(
    cleanProductLink(
      "https://www.amazon.com/Some-Granola/dp/B0EXAMPLE1/ref=sr_1_5?crid=E93&dib=eyJ2.abc-_&dib_tag=se&keywords=some%2Bgranola&qid=1798410925&sprefix=some%2Cgrocery%2C276&sr=1-5&th=1&psc=1",
    ),
    "https://www.amazon.com/Some-Granola/dp/B0EXAMPLE1?th=1&psc=1",
  );
  assert.equal(
    cleanProductLink("https://www.amazon.com/dp/B0EXAMPLE1?pd_rd_w=a&pf_rd_p=b&content-id=amzn1&ref_=x&social_share=y"),
    "https://www.amazon.com/dp/B0EXAMPLE1",
  );
});

test("Amazon's seller, affiliate and unknown settings stay", () => {
  same("https://www.amazon.com/dp/B0EXAMPLE1?smid=A1&tag=someone-20&linkCode=ll1&rsd=a%2Bb&edk=c");
});

test("a registry link isn't touched, even with tracking on it", () => {
  same("https://www.amazon.com/dp/B0EXAMPLE1/ref=x?colid=A&coliid=B&sbo=c%3D&ref_=y&utm_source=z");
  same("https://www.target.com/p/x/-/A-123?registryId=a&lnk=reg&utm_source=z");
  same("https://www.walmart.com/ip/seort/123?listRegistryId=a&utm_source=z");
  same("https://www.potterybarnkids.com/products/x/?wlid=a&wlitemid=b&utm_source=z");
  same("https://www.amazon.com/baby-reg/your-registry?ref_=x&utm_source=z");
});

test("other stores lose ad tracking and keep the size, color and order", () => {
  assert.equal(
    cleanProductLink("https://shop.example/p/hat?utm_source=ig&variant=123&fbclid=abc&color=sea%20blue&gclid=x&_gl=1*a#reviews"),
    "https://shop.example/p/hat?variant=123&color=sea%20blue#reviews",
  );
  assert.equal(cleanProductLink("https://shop.example/p/hat?srsltid=abc"), "https://shop.example/p/hat");
  // These mean something else away from Amazon.
  same("https://shop.example/p?sr=2&keywords=hat&ref=blue");
});

test("a link with nothing to take off comes back exactly", () => {
  same("https://shop.example/p?q=a+b&empty=&flag&x=%C3%A9");
  same("https://shop.example/p?");
  same("https://go.example/r?u=https%3A%2F%2Fshop.example%2F%3Futm_source%3Da");
  same("https://a.co/d/abc123");
  same("not a link");
});

test("a saved link stays as it is, and a new one is cleaned", () => {
  const long = "https://shop.example/p?utm_source=a";
  assert.equal(linkToSave(long, long), long);
  assert.equal(linkToSave(long, "https://shop.example/other"), "https://shop.example/p");
  assert.equal(linkToSave(long), "https://shop.example/p");
  assert.equal(linkToSave(""), null);
});

test("a link matches the same item saved with or without tracking", () => {
  const long = "https://shop.example/p?variant=1&utm_source=a";
  assert.equal(itemMatchKey(long), itemMatchKey("https://shop.example/p?variant=1"));
  assert.notEqual(itemMatchKey(long), itemMatchKey("https://shop.example/p?variant=2"));
  // What extensions from before this compare with.
  assert.equal(exactMatchKey(long), "url:shop.example/p?variant=1&utm_source=a");
});
