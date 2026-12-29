// Run with: node --test src/lib/retailers.test.ts
// Node runs TypeScript directly since version 23.6.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  storeToReopen,
  classifyStoreLink,
  copyLinkSteps,
  fullLinkForShortLink,
  getStore,
  isShortStoreLink,
  plainLinksByStore,
  planRegistryPageSwaps,
  registryStoreFor,
  sameItemName,
  storeItemKey,
  storeListPageFor,
  targetRegistryItemLink,
} from "./retailers.ts";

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

test("a link to a store's whole registry is a list page, and an item link isn't", () => {
  assert.equal(storeListPageFor("https://www.target.com/gift-registry/gift-giver?registryId=REG-1&type=BABY#")?.id, "target");
  assert.equal(storeListPageFor("https://www.target.com/gift-registry/my-registry?registryId=REG-1")?.id, "target");
  assert.equal(storeListPageFor("https://www.amazon.com/baby-reg/your-registry/EXAMPLE")?.id, "amazon");
  assert.equal(storeListPageFor("https://www.walmart.com/registry/BR/EXAMPLE")?.id, "walmart");
  assert.equal(storeListPageFor("https://www.potterybarnkids.com/registry/EXAMPLE/registry-list.html")?.id, "potterybarnkids");

  assert.equal(storeListPageFor(`https://www.target.com/p/wool-scarf/-/A-12345678?regMode=GG&registryId=REG-1&itemLineNum=${LINE}`), null);
  assert.equal(storeListPageFor("https://www.amazon.com/dp/B0EXAMPLE1?colid=ABC&coliid=DEF"), null);
  assert.equal(storeListPageFor("https://a.co/d/EXAMPLE"), null);
  assert.equal(storeListPageFor("https://example.com/registry/1"), null);
});

test("a Target item link from the guest view is a registry link", () => {
  const link = `https://www.target.com/p/wool-scarf/-/A-12345678?regMode=GG&registryId=REG-1&lnk=reg_items_view&pageFrom=giftgiver&reg_type=baby&registryType=baby&itemLineNum=${LINE}`;
  assert.equal(classifyStoreLink(link)?.kind, "registry");
});

test("Target's copy steps open the item, since its registry page has no item links", () => {
  const steps = copyLinkSteps(getStore("target")).join(" ");
  assert.match(steps, /Click the item to open it/);
  assert.doesNotMatch(steps, /Right-click/);
  assert.match(copyLinkSteps(getStore("amazon")).join(" "), /Right-click/);
});

test("the phone app's copy steps leave out the mouse", () => {
  for (const id of ["amazon", "target", "walmart"] as const) {
    const steps = copyLinkSteps(getStore(id), { onPhone: true });
    assert.equal(steps.length, 4);
    assert.doesNotMatch(steps.join(" "), /click|top of the browser|on a phone/i);
  }
  assert.match(copyLinkSteps(getStore("amazon"), { onPhone: true })[2], /^Press and hold/);
  assert.match(copyLinkSteps(getStore("target"), { onPhone: true })[2], /^Tap the item/);
});

test("only a store's short links are short links", () => {
  assert.equal(isShortStoreLink("https://a.co/d/EXAMPLE"), true);
  assert.equal(isShortStoreLink("https://amzn.to/EXAMPLE"), true);
  assert.equal(isShortStoreLink("https://www.amazon.com/dp/B0EXAMPLE1"), false);
  assert.equal(isShortStoreLink("https://www.babylist.com/gp/example"), false);
  assert.equal(isShortStoreLink("https://example.com/d/EXAMPLE"), false);
  assert.equal(isShortStoreLink(null), false);
});

test("a short link is swapped for the product page it opened, kept exactly", () => {
  const plain = "https://www.amazon.com/dp/B0EXAMPLE1?ref=cm_sw_r_cp_ud_dp_EXAMPLE&th=1";
  const registry = "https://www.amazon.com/dp/B0EXAMPLE1?colid=ABC&coliid=DEF";
  assert.equal(fullLinkForShortLink("https://a.co/d/EXAMPLE", plain), plain);
  assert.equal(fullLinkForShortLink("http://amzn.to/EXAMPLE", registry), registry);

  // Not a product page at the same store.
  assert.equal(fullLinkForShortLink("https://a.co/d/EXAMPLE", "https://www.amazon.com/errors/validateCaptcha"), null);
  assert.equal(fullLinkForShortLink("https://a.co/d/EXAMPLE", "https://www.amazon.com/baby-reg/your-registry"), null);
  assert.equal(fullLinkForShortLink("https://a.co/d/EXAMPLE", "https://www.target.com/p/wool-scarf/-/A-12345678"), null);
  assert.equal(fullLinkForShortLink("https://a.co/d/EXAMPLE", null), null);
  // A full link stays as it is, even when the store sent the browser elsewhere.
  assert.equal(fullLinkForShortLink(registry, plain), null);
});

test("a short link never counts toward a store registry, even a linked one", () => {
  assert.equal(registryStoreFor("https://a.co/d/EXAMPLE", ["amazon"]), null);
  assert.equal(registryStoreFor("https://www.amazon.com/dp/B0EXAMPLE1", ["amazon"]), null);
  assert.equal(registryStoreFor("https://www.amazon.com/dp/B0EXAMPLE1?colid=ABC&coliid=DEF", [])?.id, "amazon");
  // Babylist's links can't be told apart, so a linked one still counts.
  assert.equal(registryStoreFor("https://www.babylist.com/gp/example", ["babylist"])?.id, "babylist");
});

const REGISTRY_PAGE = "https://www.target.com/gift-registry/gift-giver?registryId=REG-1&type=BABY";
const itemLink = (slug: string, tcin: string) =>
  `https://www.target.com/p/${slug}/-/A-${tcin}?regMode=REGST&registryId=REG-1&itemLineNum=${LINE}`;

test("names match when the shorter one's words are all in the longer one", () => {
  assert.equal(sameItemName("Cotton Fitted Crib Sheet - Dragons - Cloud Island™", "cotton fitted crib sheet dragons cloud island"), true);
  assert.equal(sameItemName("Crib sheet", "Cotton Fitted Crib Sheet - Dragons - Cloud Island™"), true);
  assert.equal(sameItemName("Stroller", "Stroller"), true);
  // One word fits too many items.
  assert.equal(sameItemName("Stroller", "Jogging Stroller - Gray"), false);
  assert.equal(sameItemName("Crib mattress", "Cotton Fitted Crib Sheet"), false);
  assert.equal(sameItemName("", "Crib sheet"), false);
});

test("an item with the whole registry's link gets the link of the item with its name", () => {
  const existing = [
    { id: "a", title: "Crib sheet", external_url: REGISTRY_PAGE },
    { id: "b", title: "Sound machine", external_url: "https://www.target.com/p/sound-machine/-/A-22222222" },
    { id: "c", title: "Bottle brush", external_url: "https://example.com/brush" },
  ];
  const sheet = itemLink("cotton-fitted-crib-sheet", "11111111");
  const swaps = planRegistryPageSwaps(existing, [
    { url: sheet, title: "Cotton Fitted Crib Sheet - Dragons" },
    { url: itemLink("sound-machine", "22222222"), title: "Sound Machine" },
    { url: itemLink("bottle-brush", "33333333"), title: "Bottle Brush" },
  ]);
  assert.deepEqual(swaps, [{ id: "a", title: "Crib sheet", key: "target:11111111", from: REGISTRY_PAGE, to: sheet }]);
});

test("no swap when the name fits two items, two list items fit one, or the product is on the list", () => {
  const sheet = { url: itemLink("crib-sheet-dragons", "11111111"), title: "Crib Sheet - Dragons" };
  const stars = { url: itemLink("crib-sheet-stars", "44444444"), title: "Crib Sheet - Stars" };
  const row = { id: "a", title: "Crib sheet", external_url: REGISTRY_PAGE };

  assert.deepEqual(planRegistryPageSwaps([row], [sheet, stars]), []);
  assert.deepEqual(planRegistryPageSwaps([row, { ...row, id: "b" }], [sheet]), []);
  const onList = { id: "c", title: "Sheet", external_url: "https://www.target.com/p/crib-sheet-dragons/-/A-11111111" };
  assert.deepEqual(planRegistryPageSwaps([row, onList], [sheet]), []);
  // Another store's registry page.
  const walmart = { ...row, external_url: "https://www.walmart.com/registry/BR/EXAMPLE" };
  assert.deepEqual(planRegistryPageSwaps([walmart], [sheet]), []);
  // No names, as older extension versions send.
  assert.deepEqual(planRegistryPageSwaps([row], [{ url: sheet.url }]), []);
});

test("short links count as plain links, only at a store where the owner has a registry", () => {
  const short = { external_url: "https://a.co/d/EXAMPLE" };
  const plain = { external_url: "https://www.amazon.com/dp/B0EXAMPLE1" };
  const registry = { external_url: "https://www.amazon.com/dp/B0EXAMPLE2?colid=ABC&coliid=DEF" };
  const listPage = { external_url: "https://www.amazon.com/baby-reg/your-registry" };
  assert.deepEqual(plainLinksByStore([short, plain, registry, listPage], []).get("amazon"), [short, plain]);
  assert.deepEqual(plainLinksByStore([short], ["amazon"]).get("amazon"), [short]);
  assert.equal(plainLinksByStore([short, plain], ["target"]).size, 0);
});

test("only an Amazon link, short ones included, is offered again after a guest comes back", () => {
  assert.equal(storeToReopen("https://www.amazon.com/dp/B0EXAMPLE1?colid=A&coliid=B")?.name, "Amazon");
  assert.equal(storeToReopen("https://a.co/d/abc123")?.name, "Amazon");
  assert.equal(storeToReopen("https://www.target.com/p/x/-/A-12345"), null);
  assert.equal(storeToReopen("https://littlenest.example/products/swaddle"), null);
  assert.equal(storeToReopen(null), null);
});
