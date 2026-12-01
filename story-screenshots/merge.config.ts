// Used on GitHub by the Story screenshots workflow's last job. Each of the two
// machines that took the screenshots leaves a blob report, and
// `playwright merge-reports --config story-screenshots/merge.config.ts`
// turns them into the same json and html reports a run on one machine writes.
// collect.mjs then reads the json report as usual.

import { defineConfig } from "@playwright/test";
import { HTML_REPORT_DIR, REPORT_FILE } from "./playwright.config";

export default defineConfig({
  testDir: ".",
  reporter: [
    ["json", { outputFile: REPORT_FILE }],
    ["html", { outputFolder: HTML_REPORT_DIR, open: "never" }],
  ],
});
