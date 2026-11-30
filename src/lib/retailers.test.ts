// Run with: node --test src/lib/retailers.test.ts
// Node runs TypeScript directly since version 23.6.

import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyStoreLink, storeItemKey, targetRegistryItemLink } from "./retailers.ts";

test("an Amazon /clp/ page is a plain product link for the same product as /dp/", () => {
  const clp = "https://www.amazon.com/clp/B0EXAMPLE1?lv=shuf&channelId=500";
  assert.equal(classifyStoreLink(clp)?.kind, "plain");
  assert.equal(storeItemKey(clp), "amazon:B0EXAMPLE1");
  assert.equal(storeItemKey("https://www.amazon.com/dp/B0EXAMPLE1?th=1"), "amazon:B0EXAMPLE1");
});

test("an Amazon registry link is still a registry link", () => {
  const link = "https://www.amazon.com/dp/B0EXAMPLE1?colid=ABC&coliid=DEF&psc=1";
  assert.equal(classifyStoreLink(link)?.kind, "registry");
});

const TARGET_PAGE = "https://www.target.com/gift-registry/my-registry?registryId=REG-1&type=BABY&regMode=REGST";
const LINE = "00000000-0000-4000-8000-000000000001";

test("Target's registry link for an item on the owner's page is built like Target's own", () => {
  const link = targetRegistryItemLink("/p/wool-scarf/-/A-12345678#lnk=sametab", TARGET_PAGE, LINE);
  assert.equal(
    link,
    `https://www.target.com/p/wool-scarf/-/A-12345678?regMode=REGST&registryId=REG-1&lnk=reg_items_view&pageFrom=myitems&reg_type=baby&registryType=baby&itemLineNum=${LINE}`
  );
  assert.equal(classifyStoreLink(link)?.kind, "registry");
  assert.equal(storeItemKey(link), "target:12345678");
});

test("a Target item with a chosen size or color links to that one", () => {
  const link = targetRegistryItemLink("/p/sleep-sack/-/A-11111111?preselect=22222222#lnk=sametab", TARGET_PAGE, LINE);
  assert.equal(storeItemKey(link), "target:22222222");
  assert.equal(new URL(link!).searchParams.has("preselect"), false);
});

test("no Target registry link without a registryId, an item id or a product path", () => {
  assert.equal(targetRegistryItemLink("/p/wool-scarf/-/A-12345678", "https://www.target.com/gift-registry/my-registry", LINE), null);
  assert.equal(targetRegistryItemLink("/p/wool-scarf/-/A-12345678", TARGET_PAGE, ""), null);
  assert.equal(targetRegistryItemLink("/c/baby/-/N-5xtly", TARGET_PAGE, LINE), null);
});
