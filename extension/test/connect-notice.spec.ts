// The notice on a store registry page while the extension is signed out of
// Regibee. The page is made up, in the shape of Amazon's "Your registry" page.

import { connect, expect, openTabsBlankFirst, test } from "./extension";
import type { BrowserContext } from "@playwright/test";

const URL_ON_AMAZON = "https://www.amazon.com/baby-reg/your-registry";
const PAGE = `<!doctype html><html><body><ul><li>
  <a href="/Wool-Scarf/dp/B0EXAMPLE1?colid=LIST1&coliid=ITEM1"><img alt="Wool Scarf" width="150" height="150" src="https://m.media-amazon.com/images/I/scarf.jpg"></a>
  <h3><a href="/Wool-Scarf/dp/B0EXAMPLE1?colid=LIST1&coliid=ITEM1">Wool Scarf</a></h3><span>$24.99</span>
</li></ul></body></html>`;

async function openRegistry(context: BrowserContext) {
  await context.route(
    (url) => url.href === URL_ON_AMAZON,
    (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: PAGE })
  );
  const tab = await context.newPage();
  await tab.goto(URL_ON_AMAZON);
  return tab;
}

test("a signed-out extension offers to connect, and reads the page once it has", async ({ context, worker }) => {
  const tab = await openRegistry(context);
  const notice = tab.getByRole("status");
  await expect(notice).toContainText("Regibee isn't connected");
  await expect(notice).toContainText("Connect it to bring in your Amazon items and registry links.");

  await openTabsBlankFirst(worker);
  const connectPage = context.waitForEvent("page");
  await notice.getByRole("button", { name: "Connect" }).click();
  await connectPage;
  await expect(notice).toHaveCount(0);

  // Signing in anywhere reads the registry page without a reload.
  const calls = await connect(context, worker);
  await expect.poll(() => calls.filter((call) => call.path === "/api/extension/items/check").length).toBe(1);
  await expect(notice).toHaveCount(0);
});

test("closing the notice keeps it away on the next visit", async ({ context }) => {
  const tab = await openRegistry(context);
  const notice = tab.getByRole("status");
  await notice.getByRole("button", { name: "Close" }).click();
  await expect(notice).toHaveCount(0);
  await tab.reload();
  // Longer than the page takes to settle.
  await tab.waitForTimeout(4000);
  await expect(notice).toHaveCount(0);
});

test("a connected extension shows no notice", async ({ context, worker }) => {
  const calls = await connect(context, worker);
  const tab = await openRegistry(context);
  await expect.poll(() => calls.filter((call) => call.path === "/api/extension/items/check").length).toBe(1);
  await expect(tab.getByRole("status")).toHaveCount(0);
});

test("a session Regibee has ended shows the notice", async ({ context, worker }) => {
  await connect(context, worker);
  await context.route("https://www.regibee.com/api/extension/**", (route) => route.fulfill({ status: 401, json: { error: "Not connected" } }));
  const tab = await openRegistry(context);
  await expect(tab.getByRole("status")).toContainText("Regibee isn't connected");
});
