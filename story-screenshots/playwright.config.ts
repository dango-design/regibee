// Screenshot tests of the Storybook stories. See story-screenshots/README.md.

import { defineConfig, devices } from "@playwright/test";
import path from "node:path";

export const REPO_ROOT = path.resolve(__dirname, "..");
// The built Storybook the tests read (npm run build-storybook).
export const STORYBOOK_DIR = path.join(REPO_ROOT, "storybook-static");
// One PNG for each story, named by the story's id.
export const BASELINES_DIR = path.join(__dirname, "baselines");
export const RESULTS_DIR = path.join(REPO_ROOT, "test-results", "story-screenshots");
// Written by the json reporter. story-screenshots/collect.mjs reads it.
export const REPORT_FILE = path.join(RESULTS_DIR, "report.json");
export const HTML_REPORT_DIR = path.join(REPO_ROOT, "playwright-report", "story-screenshots");
// One zip per machine on GitHub (see reporter below).
export const BLOB_DIR = path.join(REPO_ROOT, "blob-report", "story-screenshots");

// Set by GitHub Actions (.github/workflows/story-screenshots.yml).
const onCI = !!process.env.CI;

export default defineConfig({
  testDir: ".",
  // Each story loads in its own page, so the tests can run side by side.
  fullyParallel: true,
  workers: onCI ? 4 : undefined,
  timeout: 60_000,
  // A test.only left in by mistake would skip every other story.
  forbidOnly: onCI,
  // On GitHub a story that differs gets one more try, in a fresh page. A
  // real change differs on both, so each extra try only makes a failing run
  // slower. A story that passes on the second try is reported as flaky, and
  // collect.mjs lists it. Since stories settle before they are pictured and
  // pictures are compared by eye (PRs 603 and 604), one retry is enough.
  retries: onCI ? 1 : 0,
  // A missing baseline fails its test, and Playwright saves the new picture in
  // the test's results. Nothing is written to story-screenshots/baselines during a run:
  // npm run screenshots:accept does that.
  updateSnapshots: "none",
  // On GitHub the stories are split across two machines. Each writes a blob
  // report, and the workflow's last job merges them into the json and html
  // reports with `playwright merge-reports`, using the same files as here.
  reporter: onCI
    ? [["dot"], ["blob", { outputDir: BLOB_DIR }]]
    : [
        ["list"],
        ["json", { outputFile: REPORT_FILE }],
        // Before, after and difference pictures for every failed story.
        ["html", { outputFolder: HTML_REPORT_DIR, open: "never" }],
      ],
  snapshotPathTemplate: path.join(BASELINES_DIR, "{arg}{ext}"),
  outputDir: path.join(RESULTS_DIR, "output"),
  expect: {
    // Any pixel a person could see change fails the test.
    //
    // "ssim-cie94" is Playwright's perceptual comparison. A pixel counts as
    // different when its colour moved by more than 1 on the CIE94 colour
    // difference scale, where 1 is the smallest difference a person can see,
    // and it uses SSIM, a measure of local structure, to tell smoothing at a
    // shape's edge from a real change. It replaced pixelmatch at threshold 0,
    // which failed on rounded corners whose smoothing came out 1 shade of 255
    // different from run to run.
    //
    // It still fails where the old default didn't. Pixelmatch's default
    // threshold of 0.2 let a grey move by about 50 of its 255 steps: PR 416
    // took the outline off the edit item dialog's Cancel and the Phone story
    // matched its old picture. This comparison fails that change by 620
    // pixels, and the three others the old default hid (checked 2026-12-11).
    //
    // The leading underscore marks a setting Playwright hasn't documented, so
    // check it after upgrading Playwright. An unknown comparator throws, so a
    // rename fails every story instead of passing them.
    toMatchSnapshot: { maxDiffPixels: 0, _comparator: "ssim-cie94" } as { maxDiffPixels: number },
  },
  use: {
    ...devices["Desktop Chrome"],
    // Chromatic's default width. A story that sets a viewport overrides it.
    viewport: { width: 1200, height: 800 },
    // One device pixel for each CSS pixel keeps the PNGs small.
    deviceScaleFactor: 1,
    locale: "en-US",
    timezoneId: "America/Los_Angeles",
    reducedMotion: "reduce",
    launchOptions: {
      args: [
        // When part of a page changes, Chromium normally redraws only that
        // part (partial raster), clipped to it, and keeps the rest of the
        // tile. A rounded corner cut by that clip gets slightly different
        // edge smoothing, 1 shade of 255 lighter or darker. Which parts get
        // redrawn depends on timing, so the same story gave two or three
        // different pictures over a dozen loads. With partial raster off,
        // Chromium redraws whole tiles, and every load gives the same pixels.
        "--disable-partial-raster",
      ],
    },
  },
});
