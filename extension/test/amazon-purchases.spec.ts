// What's been bought from the owner's Amazon registry. The extension reads it
// when the owner opens the registry on Amazon, and in a background tab when
// they open their list on Regibee. These use a made-up registry, with the
// parts of Amazon's guest page the reader needs. Checked against two saved
// copies of a real registry's guest page on 2026-12-27.

import type { BrowserContext, Page, Worker } from "@playwright/test";
import { AMAZON_READ_PAGE, type StorePurchasesRequest } from "../../src/lib/store-purchases";
import { connect, expect, openTabsBlankFirst, REGISTRY, test, type ApiCall } from "./extension";

const AMAZON_ID = "ABCDEFGH12345";
const OWNER_PAGE = "https://www.amazon.com/baby-reg/your-registry";
const LIST_PAGE = `https://www.regibee.com/dashboard/registry/${REGISTRY.id}`;
const MORE = "/baby-reg/visitor-view-load-more-items";

const state = (paginationKey: string, filters = "") =>
  `<script type="a-state" data-a-state="{&quot;key&quot;:&quot;gridViewParam&quot;}">${JSON.stringify({
    designAsin: "B00DESIGN0",
    visitorName: "",
    lastItemCategory: paginationKey ? "gear" : "",
    registryId: AMAZON_ID,
    paginationKey,
    sort: "CATEGORY",
    filters,
  })}</script>`;
const card = (n: number, labels: string[]) =>
  `<div id="IITEM${n}" itemid="IITEM${n}" asin="B00000000${n}">${labels
    .map((label) => `<span class="br-vv-item-card-header-quantity-need-text"> ${label} </span>`)
    .join("")}<p>2K+ bought in past month</p></div>`;
const link = (n: number) => `https://www.amazon.com/Thing/dp/B00000000${n}?colid=${AMAZON_ID}&coliid=IITEM${n}`;

/** Answers Amazon: the owner's page, the guest page and its two pages of items. Returns what was asked for. */
async function serveAmazon(context: BrowserContext, { refuse = false } = {}): Promise<string[]> {
  const asked: string[] = [];
  await context.route(
    (url) => url.hostname === "www.amazon.com",
    (route) => {
      const url = new URL(route.request().url());
      if (route.request().resourceType() === "image") return route.fallback();
      const html = (body: string) => route.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html>${body}` });
      if (url.href === OWNER_PAGE) {
        return html([1, 2].map((n) => `<div><a href="${link(n)}">Thing number ${n}</a><img src="/${n}.png"><b>$10.00</b></div>`).join(""));
      }
      if (url.href === AMAZON_READ_PAGE) return route.fulfill({ contentType: "text/plain", body: "User-agent: *\n" });
      const form = new URLSearchParams(route.request().postData() ?? "");
      asked.push(url.pathname === MORE ? `${MORE} ${form.get("paginationKey")}|${form.get("filters")}` : url.pathname);
      // A robot check has no registry in it.
      if (refuse) return html("<h1>Enter the characters you see below</h1>");
      if (url.pathname === `/baby-reg/${AMAZON_ID}`) return html(state("", "UNPURCHASED") + card(1, ["0 of 3 Purchased"]));
      if (url.pathname === MORE && !form.get("paginationKey")) {
        return html(state("next") + card(1, ["1 of 3 Purchased"]) + `<div itemid="IGIFTCARD" asin="B00GIFTCAR">Gift card</div>`);
      }
      if (url.pathname === MORE) return html(state("") + card(2, ["0 NEEDED", "1 of 1 Purchased"]) + card(3, ["0 of 1 Purchased"]));
      return route.fulfill({ status: 404, body: "" });
    },
  );
  return asked;
}

async function servePurchases(context: BrowserContext, calls: ApiCall[]) {
  await context.route("https://www.regibee.com/api/extension/purchases", (route) => {
    calls.push({ method: route.request().method(), path: "/api/extension/purchases", body: route.request().postDataJSON() });
    return route.fulfill({ json: { saved: true } });
  });
}
const sent = (calls: ApiCall[]) =>
  calls.filter((call) => call.path === "/api/extension/purchases").map((call) => call.body as StorePurchasesRequest);

const EXPECTED: StorePurchasesRequest = {
  registryId: REGISTRY.id,
  storeRegistryId: AMAZON_ID,
  items: [
    { itemId: "IITEM1", productId: "B000000001", bought: 1 },
    { itemId: "IITEM2", productId: "B000000002", bought: 1 },
    { itemId: "IITEM3", productId: "B000000003", bought: 0 },
  ],
};

async function openListPage(context: BrowserContext): Promise<Page> {
  await context.route(
    (url) => url.href === LIST_PAGE,
    (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: "<!doctype html><h1>My list</h1>" }),
  );
  const tab = await context.newPage();
  await tab.goto(LIST_PAGE);
  return tab;
}

/** Asks the extension the way the list's page does (src/lib/store-purchase-sync-client.ts). */
function askExtension(tab: Page, type: "can-read-store-purchases" | "read-store-purchases", storeRegistryId = AMAZON_ID) {
  return tab.evaluate(
    ({ type, registryId, storeRegistryId }) =>
      new Promise<Record<string, unknown>>((resolve) => {
        const id = crypto.randomUUID();
        window.addEventListener("message", (event) => {
          if (event.data?.source === "regibee-extension" && event.data.id === id) resolve({ ...event.data, id: "id" });
        });
        window.postMessage({ source: "regibee-page", type, id, registryId, storeRegistryId }, location.origin);
      }),
    { type, registryId: REGISTRY.id, storeRegistryId },
  );
}
const openTabs = (worker: Worker) => worker.evaluate(async () => (await chrome.tabs.query({})).map((tab) => tab.url ?? ""));

test.describe.configure({ mode: "parallel" });

test("the owner's visit to their Amazon registry sends what's been bought, once an hour", async ({ context, worker }) => {
  const calls = await connect(context, worker, { existing: () => ["amazon:B000000001", "amazon:B000000002"] });
  await servePurchases(context, calls);
  const asked = await serveAmazon(context);
  const tab = await context.newPage();
  await tab.goto(OWNER_PAGE);

  await expect.poll(() => sent(calls), { timeout: 15_000 }).toEqual([EXPECTED]);
  // Every item, not only what's still needed, a page at a time.
  expect(asked).toEqual([`/baby-reg/${AMAZON_ID}`, `${MORE} |`, `${MORE} next|`]);
  // Nothing on the page says so: the list may hide its gifts from its owner.
  await expect(tab.locator("body")).not.toContainText(/regibee/i);

  const checks = () => calls.filter((call) => call.path === "/api/extension/items/check").length;
  const before = checks();
  await tab.reload();
  await expect.poll(checks, { timeout: 15_000 }).toBeGreaterThan(before);
  await tab.waitForTimeout(500);
  expect(sent(calls)).toHaveLength(1);
});

test("a list's page has it read the registry in a background tab", async ({ context, worker }) => {
  await openTabsBlankFirst(worker);
  const calls = await connect(context, worker);
  await servePurchases(context, calls);
  await serveAmazon(context);
  const tab = await openListPage(context);

  const from = { source: "regibee-extension", id: "id" };
  expect(await askExtension(tab, "can-read-store-purchases")).toEqual({ ...from, type: "store-purchases-ready", ready: true });
  // The page learns only that it worked.
  expect(await askExtension(tab, "read-store-purchases")).toEqual({ ...from, type: "store-purchases-read", saved: true });
  expect(sent(calls)).toEqual([EXPECTED]);
  await expect.poll(() => openTabs(worker)).not.toContainEqual(AMAZON_READ_PAGE);

  expect(await askExtension(tab, "can-read-store-purchases")).toMatchObject({ ready: false });
  expect(await askExtension(tab, "read-store-purchases")).toMatchObject({ saved: false });
  expect(sent(calls)).toHaveLength(1);
});

test("sends nothing when Amazon answers with something else, and waits a day", async ({ context, worker }) => {
  await openTabsBlankFirst(worker);
  const calls = await connect(context, worker);
  await servePurchases(context, calls);
  await serveAmazon(context, { refuse: true });
  const tab = await openListPage(context);

  expect(await askExtension(tab, "read-store-purchases")).toMatchObject({ saved: false });
  expect(sent(calls)).toEqual([]);
  const after = await worker.evaluate(async () => Object.values((await chrome.storage.local.get("storeReadAfter")).storeReadAfter as object)[0]);
  expect(after - Date.now()).toBeGreaterThan(23 * 60 * 60 * 1000);
  await expect.poll(() => openTabs(worker)).not.toContainEqual(AMAZON_READ_PAGE);
});

test("opens nothing when it isn't connected, or for an id that isn't one", async ({ context, worker }) => {
  const asked = await serveAmazon(context);
  const tab = await openListPage(context);
  expect(await askExtension(tab, "read-store-purchases")).toMatchObject({ saved: false });
  await connect(context, worker);
  expect(await askExtension(tab, "read-store-purchases", "../../account")).toMatchObject({ saved: false });
  expect(asked).toEqual([]);
});
