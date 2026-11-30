// Importing a Babylist registry: the reader (src/babylist-reader.ts) asks
// Babylist's API for the items on the page, and the popup lists the ones that
// aren't on Regibee yet. These use a made-up registry and made-up answers in
// the shape of Babylist's API, so they run on any computer and hold nobody's
// real registry.

import { readFileSync } from "node:fs";
import path from "node:path";
import type { BrowserContext } from "@playwright/test";
import type { ImportCheckRequest, ImportCheckResponse, ImportRequest, ImportResponse } from "../../src/lib/extension";
import { importItemKey } from "../../src/lib/extension";
import { readBabylistRegistry } from "../src/babylist-reader";
import type { WishlistPage } from "../src/elfster-reader";
import { connect, expect, REGISTRY, test } from "./extension";

const SLUG = "baby-reg-example";
const REGISTRY_ID = 4242;
const OWNER_URL = `https://www.babylist.com/list/${SLUG}`;
const GUEST_URL = `https://my.babylist.com/${SLUG}`;
const PICTURE = "https://images.babylist.example/swaddle.jpg";

function item(id: number, fields: Record<string, unknown> = {}) {
  return {
    id,
    item_type: "product",
    title: `Item ${id}`,
    url: `https://www.babylist.com/gp/item-${id}/${id}/${id * 10}`,
    // Tracking links to other shops. The reader must never use them.
    primary_offer_url: `https://click.example.com/deeplink?u=${id}`,
    offers: [{ url: `https://click.example.com/deeplink?u=${id}`, storeName: "babylist.com" }],
    img_url: PICTURE,
    price: 10 + id,
    quantity: 1,
    quantity_needed: 1,
    quantity_purchased: 0,
    description: "",
    is_favorite: false,
    private: false,
    ...fields,
  };
}

/** A registry of seven items that each show one thing the reader handles. */
const SEVEN = [
  item(1, { title: "  Muslin   Swaddles ", description: " The neutral ones. ", is_favorite: true, quantity: 3, price: 34.99 }),
  // Added from another shop: its own link, and no price.
  item(2, { title: "Wooden rattle", url: "https://www.etsy.com/listing/123", price: null, img_url: null }),
  // Bought by someone: offered like any other, so nothing gives the gift away.
  item(3, { title: "Baby monitor", quantity_needed: 0, quantity_purchased: 1 }),
  // Not things a guest buys from a link.
  item(4, { title: "Babylist gift card", item_type: "electronic_gift_card", quantity: null }),
  item(5, { title: "Our Target registry", item_type: "external_registry", url: "https://www.target.com/gift-registry/giftgiver?registryId=x" }),
  item(6, { title: "Diaper fund", item_type: "crowdfund" }),
  // Hidden from guests on Babylist.
  item(7, { title: "Nursing pads", private: true }),
];

/** Serves a made-up registry page and answers Babylist's API for it. */
async function openRegistry(context: BrowserContext, items: unknown[], { url = OWNER_URL, status = 200 } = {}) {
  const asked: string[] = [];
  await context.route(
    (requested) => /(^|\.)babylist\.com$/.test(requested.hostname),
    (route) => {
      const requested = new URL(route.request().url());
      if (requested.href === url) {
        return route.fulfill({ contentType: "text/html; charset=utf-8", body: "<!doctype html><title>Babylist</title><h1>Our Baby Registry</h1>" });
      }
      asked.push(`${requested.pathname}${requested.search}`);
      if (status !== 200) return route.fulfill({ status, json: { error: { message: "no" } } });
      if (requested.pathname === `/api/v3/registries/${SLUG}`) {
        return route.fulfill({ json: { registry: { id: REGISTRY_ID, title: "Our Baby Registry", urlSlug: SLUG } } });
      }
      if (requested.pathname === `/api/v3/registries/${REGISTRY_ID}/reg_items`) {
        const limit = Number(requested.searchParams.get("limit"));
        const offset = Number(requested.searchParams.get("offset"));
        // Babylist keys its items by id.
        const page = items.slice(offset, offset + limit) as { id: number }[];
        return route.fulfill({ json: { reg_items: Object.fromEntries(page.map((i) => [String(i.id), i])) } });
      }
      return route.fulfill({ status: 404, json: {} });
    }
  );
  const tab = await context.newPage();
  await tab.goto(url);
  return { tab, asked };
}

test.describe.configure({ mode: "parallel" });

const swaddles = {
  url: "https://www.babylist.com/gp/item-1/1/10",
  title: "Muslin Swaddles",
  price: 34.99,
  imageUrl: PICTURE,
  quantity: 3,
  notes: "The neutral ones.",
  isEssential: true,
  wishId: "1",
  received: 0,
  given: 0,
};
const rattle = { url: "https://www.etsy.com/listing/123", title: "Wooden rattle", price: null, imageUrl: null, quantity: 1, notes: null, isEssential: false, wishId: "2", received: 0, given: 0 };
const monitor = { url: "https://www.babylist.com/gp/item-3/3/30", title: "Baby monitor", price: 13, imageUrl: PICTURE, quantity: 1, notes: null, isEssential: false, wishId: "3", received: 0, given: 0 };

test("reads each product with its link, price, picture, quantity and note", async ({ context }) => {
  const { tab, asked } = await openRegistry(context, SEVEN);
  // Chrome copies the reader into the page by its source text, the same way
  // the popup's chrome.scripting.executeScript does.
  const page = await tab.evaluate(readBabylistRegistry);

  expect(page).toEqual({
    site: "babylist",
    isWishlist: true,
    wishlistId: null,
    title: "Our Baby Registry",
    received: 0,
    failed: false,
    items: [swaddles, rattle, monitor],
    wishes: [swaddles, rattle, monitor],
  } satisfies WishlistPage);
  expect(asked).toEqual([`/api/v3/registries/${SLUG}`, `/api/v3/registries/${REGISTRY_ID}/reg_items?limit=50&offset=0`]);
});

test("reads a guest's page of the registry too", async ({ context }) => {
  const { tab } = await openRegistry(context, SEVEN, { url: GUEST_URL });
  const page = await tab.evaluate(readBabylistRegistry);
  expect(page.items.map((i) => i.title)).toEqual(["Muslin Swaddles", "Wooden rattle", "Baby monitor"]);
});

test("reads a long registry a page at a time", async ({ context }) => {
  const { tab, asked } = await openRegistry(context, Array.from({ length: 120 }, (_, index) => item(index + 1)));
  const page = await tab.evaluate(readBabylistRegistry);

  expect(page.items).toHaveLength(120);
  expect(page.items[119].url).toBe("https://www.babylist.com/gp/item-120/120/1200");
  expect(asked.filter((path) => path.includes("/reg_items"))).toEqual([
    `/api/v3/registries/${REGISTRY_ID}/reg_items?limit=50&offset=0`,
    `/api/v3/registries/${REGISTRY_ID}/reg_items?limit=50&offset=50`,
    `/api/v3/registries/${REGISTRY_ID}/reg_items?limit=50&offset=100`,
  ]);
});

test("says so when Babylist doesn't answer", async ({ context }) => {
  const { tab } = await openRegistry(context, SEVEN, { status: 403 });
  const page = await tab.evaluate(readBabylistRegistry);
  expect(page).toMatchObject({ site: "babylist", isWishlist: true, failed: true, items: [] });
});

test("reads nothing on other pages", async ({ context }) => {
  const url = "https://www.babylist.com/registry/home";
  await context.route(
    (requested) => requested.href === url,
    (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: "<!doctype html><title>Babylist</title>" })
  );
  const tab = await context.newPage();
  await tab.goto(url);
  expect(await tab.evaluate(readBabylistRegistry)).toMatchObject({ isWishlist: false, items: [] });
});

test("the published extension has no access to Babylist", () => {
  const manifest = JSON.parse(readFileSync(path.resolve(__dirname, "../dist/manifest.json"), "utf8"));
  expect(JSON.stringify(manifest.host_permissions)).not.toContain("babylist");
  expect(JSON.stringify(manifest.optional_host_permissions ?? [])).not.toContain("babylist");
  expect(JSON.stringify(manifest.content_scripts)).not.toContain("babylist");
});

test("the popup lists the items that aren't on Regibee yet and adds the ones picked", async ({ context, worker, extensionId }) => {
  const calls = await connect(context, worker);
  // The made-up Regibee answers: the rattle is on the registry already.
  await context.route("https://www.regibee.com/api/extension/import**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    calls.push({ method: request.method(), path, body: request.postDataJSON() });
    if (path.endsWith("/check")) {
      const { items } = request.postDataJSON() as ImportCheckRequest;
      const check: ImportCheckResponse = { existing: [importItemKey(items.find((i) => i.title === "Wooden rattle")!)!] };
      return route.fulfill({ json: check });
    }
    const { items } = request.postDataJSON() as ImportRequest;
    const added: ImportResponse = {
      added: items.map((i, index) => ({ id: `00000000-0000-4000-8000-0000000000d${index}`, title: i.title, key: importItemKey(i)! })),
      skipped: 0,
    };
    return route.fulfill({ json: added });
  });

  const { tab } = await openRegistry(context, SEVEN);
  const registry = await tab.evaluate(readBabylistRegistry);
  // The extension can't see a Babylist tab's address, so find the tab as the newest one.
  const tabId = await worker.evaluate(async () => Math.max(...(await chrome.tabs.query({})).map((t) => t.id ?? 0)));

  // The popup, opened as a page about that tab. A click on the real toolbar
  // button lets the extension see the tab's address and read the page; a
  // test can't click it, so the popup is handed both here.
  const popup = await context.newPage();
  await popup.addInitScript(
    ({ url, registry }) => {
      const get = chrome.tabs.get.bind(chrome.tabs);
      chrome.tabs.get = (async (id: number) => ({ ...(await get(id)), url })) as typeof chrome.tabs.get;
      chrome.scripting.executeScript = (async () => [{ result: registry }]) as unknown as typeof chrome.scripting.executeScript;
    },
    { url: OWNER_URL, registry }
  );
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tab=${tabId}`);

  await expect(popup.getByRole("heading", { name: "Our Baby Registry on Babylist" })).toBeVisible();
  await expect(popup.getByText("3 items found · 2 not on Regibee yet")).toBeVisible();
  await expect(popup.locator(".items li")).toHaveText([/Muslin Swaddles\$34\.99babylist\.com/, /Baby monitor\$13\.00babylist\.com/]);
  await expect(popup.getByRole("button", { name: "1 already on Regibee" })).toBeVisible();
  // Babylist registries can't be kept in sync, and nothing says what's been bought.
  await expect(popup.getByText(/sync/i)).toHaveCount(0);
  await expect(popup.getByText(/bought|purchased/i)).toHaveCount(0);

  await popup.getByRole("button", { name: "Add 2 items to Regibee" }).click();
  await expect(popup.getByRole("heading", { name: "Added 2 items to Regibee" })).toBeVisible();
  await expect(popup.getByText(`They're on ${REGISTRY.title}.`)).toBeVisible();

  const checks = calls.filter((call) => call.path === "/api/extension/import/check");
  expect(checks).toHaveLength(1);
  expect((checks[0].body as ImportCheckRequest).wishlistId).toBeUndefined();
  const imports = calls.filter((call) => call.path === "/api/extension/import");
  expect(imports.map((call) => call.body)).toEqual([{ registryId: REGISTRY.id, items: [swaddles, monitor] } satisfies ImportRequest]);
  expect(calls.filter((call) => call.path.startsWith("/api/extension/import/sync"))).toHaveLength(0);
});
