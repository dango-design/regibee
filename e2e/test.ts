// Playwright's test, with one addition: opening a page also waits until React
// has taken over everything on it. Every test file imports from here instead
// of "@playwright/test".
//
// Before React takes over, a click on a button does nothing and text typed into
// a field is cleared. On GitHub's runner that can take a few seconds after the
// page has loaded. A link works before then, but one test's click on a link was
// lost once, for a reason not found yet, so this waits for links too.

import { errors, test as base, type BrowserContext, type Page } from "@playwright/test";
import { SITE_URL } from "./fixtures";

export * from "@playwright/test";

/**
 * Waits until React manages every link, button and field on the page. React
 * adds a "__reactProps" key to each element it manages.
 */
async function waitForReactPage(page: Page) {
  // Emails and other sites' pages don't use React.
  if (new URL(page.url()).origin !== SITE_URL) return;
  try {
    await page.waitForFunction(
      () =>
        // React leaves out the hidden fields Next.js adds to a form.
        Array.from(document.querySelectorAll("a[href], button, input:not([type=hidden]), select, textarea")).every((element) =>
          Object.keys(element).some((key) => key.startsWith("__reactProps")),
        ),
      undefined,
      { timeout: 30_000 },
    );
  } catch (error) {
    if (!(error instanceof errors.TimeoutError)) throw error;
    throw new Error(`React didn't take over every link, button and field on ${page.url()} in 30 seconds (e2e/test.ts).`);
  }
}

/** Makes each call that can load a page also wait for React. */
function waitOnEveryLoad(page: Page) {
  // Called as original.goto and so on, so an error still says "page.goto".
  const original = {
    goto: page.goto.bind(page),
    reload: page.reload.bind(page),
    goBack: page.goBack.bind(page),
    goForward: page.goForward.bind(page),
    waitForURL: page.waitForURL.bind(page),
  };
  page.goto = async (...args) => {
    const response = await original.goto(...args);
    await waitForReactPage(page);
    return response;
  };
  page.reload = async (...args) => {
    const response = await original.reload(...args);
    await waitForReactPage(page);
    return response;
  };
  page.goBack = async (...args) => {
    const response = await original.goBack(...args);
    await waitForReactPage(page);
    return response;
  };
  page.goForward = async (...args) => {
    const response = await original.goForward(...args);
    await waitForReactPage(page);
    return response;
  };
  page.waitForURL = async (...args) => {
    await original.waitForURL(...args);
    await waitForReactPage(page);
  };
}

export const test = base.extend<object, { waitForReactOnEveryPage: void }>({
  // Covers the page a test is given and any it opens itself, with
  // browser.newContext or browser.newPage.
  waitForReactOnEveryPage: [
    async ({ browser }, use) => {
      const onContext = (context: BrowserContext) => void context.on("page", waitOnEveryLoad);
      browser.on("context", onContext);
      await use();
      browser.off("context", onContext);
    },
    { scope: "worker", auto: true },
  ],
});
