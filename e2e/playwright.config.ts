// End-to-end tests: the website against the local Supabase stack, with every
// email caught by its Mailpit inbox. See e2e/README.md.

import { defineConfig, devices } from "@playwright/test";
import path from "node:path";
import { localSupabase, REPO_ROOT } from "./local-supabase";
import { ALERT_EMAIL, CRON_SECRET, PUSH_CATCHER_URL, RESEND_WEBHOOK_SECRET, SITE_URL } from "./fixtures";

const supabase = localSupabase();
// Set by GitHub Actions (.github/workflows/e2e.yml).
const onCI = !!process.env.CI;

// Test runs on one computer take turns (scripts/one-at-a-time.mjs). A run that
// skips that, or a copy of this folder on another port, slows every run down
// until tests time out.
if (!onCI && !process.env.ONE_AT_A_TIME_TURN) {
  throw new Error(
    "Run the tests with: npm run test:e2e -- <files>\n" +
      "For another config: node scripts/one-at-a-time.mjs npx playwright test --config <config>",
  );
}

export default defineConfig({
  testDir: ".",
  // Each test makes its own accounts and lists, so the tests in one file can
  // run on different workers at once. Without this, a slow file kept one
  // worker busy while the other sat idle: rsvp-and-messages.spec.ts alone
  // takes almost 5 minutes.
  fullyParallel: true,
  // Two on a Mac, as on GitHub's machines, where Playwright picks two itself.
  // More doesn't help: the site's dev server is what's busy. On a 10-core M5,
  // 22 tests took 75 seconds with 2 workers, 72 with 3 and 99 with 4. With 5,
  // the dashboard took over a minute to answer and most tests timed out. Two
  // also kept passing while other programs were busy, when 3 and 4 lost a test.
  workers: onCI ? undefined : 2,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // On CI a test that fails once gets one more try. Playwright reports a
  // test that passes on the retry as flaky, so it still shows up.
  retries: onCI ? 1 : 0,
  // On CI a machine stops after 5 failed tests. When the site itself breaks,
  // such as when the dev server can't compile a Google font, every later test
  // waits out its 60 seconds, and the job ran 25 minutes before timing out.
  maxFailures: onCI ? 5 : 0,
  // A test.only left in by mistake would skip every other test.
  forbidOnly: onCI,
  // On CI, "github" also marks failures on the pull request's changed files.
  reporter: onCI ? [["list"], ["github"]] : [["list"]],
  outputDir: path.join(REPO_ROOT, "test-results", "e2e"),
  use: {
    ...devices["Desktop Chrome"],
    baseURL: SITE_URL,
    trace: "retain-on-failure",
  },
  webServer: [{
    command: "npx next dev --port 3100",
    cwd: REPO_ROOT,
    url: SITE_URL,
    // Never reuse a server already on the port: it may use production.
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: "pipe",
    env: {
      // Without this the server sometimes starts without /dashboard and other
      // pages, and answers 404 for them all run (see the file). It replaces any
      // NODE_OPTIONS of yours: Next.js joins two --require options into one
      // path that doesn't exist.
      NODE_OPTIONS: `--require "${path.join(__dirname, "one-route-scan-at-a-time.cjs")}"`,
      NEXT_DIST_DIR: ".next-e2e",
      NEXT_PUBLIC_SITE_URL: SITE_URL,
      NEXT_PUBLIC_SUPABASE_URL: supabase.apiUrl,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: supabase.anonKey,
      SUPABASE_SERVICE_ROLE_KEY: supabase.serviceRoleKey,
      EMAIL_TRANSPORT: "mailpit",
      // A send to go now waits this long for Undo (src/lib/send-undo.ts).
      NEXT_PUBLIC_SEND_UNDO_SECONDS: "1",
      MAILPIT_URL: supabase.mailpitUrl,
      CRON_SECRET,
      // Blank, so a local run never starts the tests on GitHub.
      GITHUB_TESTS_TOKEN: "",
      // Lets tests call Resend's webhook route, signed (src/app/api/webhooks/resend/route.ts).
      RESEND_WEBHOOK_SECRET,
      // The account email warning (auth-email-alerts.spec.ts). With a limit of
      // 1, the first account email of the hour reaches it.
      ALERT_EMAIL,
      AUTH_EMAIL_HOURLY_LIMIT: "1",
      // Lets the add-item dialog read the product pages e2e/add-items.spec.ts
      // serves on 127.0.0.1. Ignored by a production build (src/lib/actions/scrape.ts).
      SCRAPE_ALLOW_LOCAL_TEST_PAGES: "true",
      // Blank, so the values in .env.local don't apply. With no key, Resend
      // can't send even if something skipped Mailpit.
      RESEND_API_KEY: "",
      RESEND_TEST_RECIPIENT: "",
      // Pushes to phones go to push-catcher.mjs, never to Expo.
      EXPO_PUSH_URL: `${PUSH_CATCHER_URL}/send`,
      EXPO_ACCESS_TOKEN: "",
    },
  }, {
    command: "node e2e/push-catcher.mjs",
    cwd: REPO_ROOT,
    url: PUSH_CATCHER_URL,
    reuseExistingServer: false,
  }],
});
