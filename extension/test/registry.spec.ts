// The extension on saved store registry pages: the reader (src/reader.ts)
// finds every item, and the toolbar button counts the new ones.

import type { Worker } from "@playwright/test";
import type { StoreItem } from "../../src/lib/extension";
import { classifyStoreLink, storeItemKey, targetRegistryItemLink } from "../../src/lib/retailers";
import type { ReadResult } from "../src/messages";
import { connect, expect, openSavedPage, tabIdFor, test } from "./extension";
import { PAGES_DIR, savedPages } from "./pages";

const pages = savedPages("registry");

test.describe.configure({ mode: "parallel" });

if (pages.length === 0) {
  test("saved registry pages", () => {
    test.skip(true, `No saved registry pages in ${PAGES_DIR}. See "Tests" in extension/README.md.`);
  });
}

/** Asks the store content script on the tab what it reads, the way the popup does. */
async function readThroughExtension(worker: Worker, url: string): Promise<ReadResult> {
  const tabId = await tabIdFor(worker, url);
  // The content script starts once the page is idle, so it may not be listening yet.
  for (let attempt = 0; ; attempt++) {
    try {
      return await worker.evaluate(
        (tabId) => chrome.tabs.sendMessage(tabId, { type: "read" }) as Promise<ReadResult>,
        tabId
      );
    } catch (error) {
      if (attempt >= 20 || !String(error).includes("Receiving end does not exist")) throw error;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
}

for (const saved of pages) {
  test.describe(saved.name, () => {
    test("reads every item with its registry link, name, price and picture", async ({ context, worker }) => {
      const tab = await openSavedPage(context, saved);
      const result = await readThroughExtension(worker, saved.url);
      expect(result.store).toBe(saved.store);
      const items: StoreItem[] = result.items;

      // Every product the page has a registry link for, in page order.
      const hrefs = await tab.locator("a[href]").evaluateAll((links) => links.map((a) => (a as HTMLAnchorElement).href));
      // Target's owner view has no item links. Each item card has the parts of one instead.
      if (saved.store === "target") {
        const cards = await tab.locator(".registryItem").evaluateAll((cards) =>
          cards.map((card) => ({
            path: card.querySelector("[hreflang^='/p/']")?.getAttribute("hreflang") ?? "",
            lineNum: [...card.classList].find((c) => /^[0-9a-f-]{36}$/i.test(c)) ?? "",
          }))
        );
        for (const { path, lineNum } of cards) hrefs.push(targetRegistryItemLink(path, saved.url, lineNum) ?? "");
      }
      const productsOnPage = [
        ...new Set(
          hrefs
            .filter((href) => {
              const link = classifyStoreLink(href);
              return link?.store.id === saved.store && link.kind === "registry";
            })
            .map((href) => storeItemKey(href))
        ),
      ];
      expect(items.map((item) => storeItemKey(item.url))).toEqual(productsOnPage);

      for (const item of items) {
        const link = classifyStoreLink(item.url);
        expect(link?.store.id, item.url).toBe(saved.store);
        expect(link?.kind, item.url).toBe("registry");
        expect(item.title.length, item.url).toBeGreaterThanOrEqual(3);
        expect(item.imageUrl, item.title).toMatch(/^https:\/\//);
        expect(item.price === null || item.price > 0, item.title).toBe(true);
        expect(item.quantity, item.title).toBeGreaterThanOrEqual(1);
      }

      // The exact names, prices and pictures, as recorded from this page.
      // Run with --update-snapshots after saving a page again.
      expect(`${JSON.stringify(items, null, 2)}\n`).toMatchSnapshot(`${saved.name}.json`);
    });

    test("counts the new items on the toolbar button", async ({ context, worker }) => {
      // The first two items on the page are on the Regibee registry already,
      // so they don't count.
      const calls = await connect(context, worker, { existing: (urls) => urls.slice(0, 2).map((url) => storeItemKey(url)!) });
      await openSavedPage(context, saved);
      const { items } = await readThroughExtension(worker, saved.url);
      const tabId = await tabIdFor(worker, saved.url);
      const expected = String(Math.min(items.length - 2, 99));
      await expect
        .poll(() => worker.evaluate((tabId) => chrome.action.getBadgeText({ tabId }), tabId), { timeout: 15_000 })
        .toBe(expected);

      // It checked every item on the page, and only checked: asking first is the default.
      const checks = calls.filter((call) => call.path === "/api/extension/items/check");
      expect(checks).toHaveLength(1);
      expect((checks[0].body as { urls: string[] }).urls).toEqual(items.map((item) => item.url));
      expect(calls.filter((call) => call.method !== "GET" && call.path !== "/api/extension/items/check")).toEqual([]);

      const { lastChecked } = await worker.evaluate(() => chrome.storage.local.get("lastChecked"));
      expect(lastChecked[saved.store].count).toBe(items.length);
    });
  });
}

// A small made-up page in the shape of Target's owner view, so this runs on
// any computer. Checked against the real page on 2026-11-29: the page has no
// item links. Each item is a card with the class "registryItem <item id>" and
// a button that holds the product's path in hreflang.
const TARGET_PAGE_URL = "https://www.target.com/gift-registry/my-registry?registryId=REG-1&type=BABY&regMode=REGST";
const SCARF_LINE = "00000000-0000-4000-8000-000000000001";
const SACK_LINE = "00000000-0000-4000-8000-000000000002";
const TARGET_PAGE = `<!doctype html>
<html>
  <body>
    <div class="styles_card__X">
      <p>Target GiftCards</p><p>$5.00 - $500</p>
      <button type="button">Buy now</button>
    </div>
    <div class="styles_card__X registryItem ${SCARF_LINE}">
      <button type="button" hreflang="/p/wool-scarf/-/A-12345678#lnk=sametab">
        <img alt="Wool Scarf - Gray" width="113" height="113" src="https://target.scene7.com/is/image/Target/wool-scarf">
        <div>Highly rated</div><div>$24.99</div><div>Wool Scarf - Gray</div><div>4.8 out of 5 stars with 12 reviews.</div>
      </button>
      <div>0 of 2 purchased</div>
      <button type="button" aria-label="Buy Wool Scarf - Gray">Buy now</button>
    </div>
    <div class="styles_card__X registryItem ${SACK_LINE}">
      <button type="button" hreflang="/p/sleep-sack/-/A-11111111?preselect=22222222#lnk=sametab">
        <img alt="Sleep Sack - Medium" width="113" height="113" src="https://target.scene7.com/is/image/Target/sleep-sack">
        <div>$29.99 - $34.99</div><div>Sleep Sack - Medium</div>
      </button>
      <div>1 of 1 purchased</div>
    </div>
    <div class="styles_card__X registryItem 00000000-0000-4000-8000-000000000003">
      <img alt="Romper Set" width="113" height="113" src="https://target.scene7.com/is/image/Target/romper">
      <div>$15.00</div><div>Romper Set</div><div>Discontinued</div><div>0 of 1 purchased</div>
      <button type="button">Replace item</button>
    </div>
  </body>
</html>`;

test("reads Target's owner view, which has no item links", async ({ context, worker }) => {
  await context.route(
    (url) => url.href === TARGET_PAGE_URL,
    (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: TARGET_PAGE })
  );
  const tab = await context.newPage();
  await tab.goto(TARGET_PAGE_URL);
  const result = await readThroughExtension(worker, TARGET_PAGE_URL);
  expect(result.store).toBe("target");

  // The discontinued item has no product to link to, and the gift card tile isn't an item.
  expect(result.items).toEqual([
    {
      url: targetRegistryItemLink("/p/wool-scarf/-/A-12345678", TARGET_PAGE_URL, SCARF_LINE),
      title: "Wool Scarf - Gray",
      price: 24.99,
      imageUrl: "https://target.scene7.com/is/image/Target/wool-scarf",
      quantity: 2,
    },
    {
      url: targetRegistryItemLink("/p/sleep-sack/-/A-11111111?preselect=22222222", TARGET_PAGE_URL, SACK_LINE),
      title: "Sleep Sack - Medium",
      price: 29.99,
      imageUrl: "https://target.scene7.com/is/image/Target/sleep-sack",
      quantity: 1,
    },
  ]);
  for (const item of result.items) expect(classifyStoreLink(item.url)?.kind).toBe("registry");
  await tab.close();
});
