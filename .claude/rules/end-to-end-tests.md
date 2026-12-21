---
paths:
  - "e2e/**"
  - ".github/workflows/e2e.yml"
  - "src/lib/mailer.ts"
  - "src/lib/main-tests*"
  - "src/app/api/cron/test-main/**"
---

# End-to-end tests

## End-to-end tests

- `e2e/` holds Playwright tests that use the website in a browser and check the emails that follow. [e2e/README.md](../../e2e/README.md) covers setup.
- They run against local Supabase in Docker (`npm run e2e:db`), never production. Every email, Supabase's own included, lands in local Supabase's Mailpit inbox at http://127.0.0.1:54324. Like production, local Supabase asks new accounts to confirm their email (`supabase/config.toml`).
- On a Mac, test runs take turns across worktrees (`scripts/one-at-a-time.mjs`). `npm run test:e2e` and `npm run e2e:db` wait while another worktree has the turn, then start by themselves, so run them in the background. See "One run at a time" in [e2e/README.md](../../e2e/README.md).
- `EMAIL_TRANSPORT=mailpit` makes `src/lib/mailer.ts` send to Mailpit instead of Resend. Only the tests set it. Send every email through `src/lib/mailer.ts`, not Resend directly, so tests can catch it. Supabase's account emails are the one exception: local Supabase sends those to Mailpit itself.
- `EXPO_PUSH_URL` makes `src/lib/push-server.ts` send pushes to `e2e/push-catcher.mjs` instead of Expo. Only the tests set it. `e2e/pushes.ts` adds a phone to an account and reads what it was sent.
- `.github/workflows/e2e.yml` runs them on pull requests that change `src/` (except story files), `e2e/` (except its README), `supabase/`, `package.json` or `next.config.ts`. The check is called **End-to-end tests**. It starts on every pull request, so it always reports, and passes in seconds when the pull request changes none of those files. It's a required check, so a pull request can't merge until it passes.
- A merge runs them on `main`, at most once an hour, and only when one of those files changed since they last passed there (`e2e/reuse-result.sh`). A green check on a commit on `main` can mean it wasn't tested yet: the run's summary says so. A daily run at about 4am in California always tests, even when nothing changed. Vercel's cron starts it (`/api/cron/test-main`, `src/lib/main-tests.ts`), since GitHub's `schedule` starts runs here many hours late. It needs `GITHUB_TESTS_TOKEN` (see "The daily test of main" in [e2e/README.md](../../e2e/README.md)). A failure on `main` can come from any pull request merged since the last pass, often two that clash. Run them sooner with `gh workflow run e2e.yml --ref main`.
- The tests are split across four GitHub machines that run at the same time, each with its own local Supabase. `e2e/shards.mjs` gives each machine a share that takes about as long, from the times in `e2e/timings.json`. Refresh those with `node e2e/shards.mjs timings` when machine 1 warns that many files have no time. On one machine the tests would take about 50 minutes. On GitHub each machine builds the site and runs the build (`next start`); on a Mac the tests use `next dev` unless `E2E_BUILT_SITE=1`. So code that checks `NODE_ENV` sees `production` on GitHub. The tests in one file run on several workers at once, so a test must not count on another having run first. The jobs `End-to-end tests (1/4)` to `(4/4)` run the tests, and the job named **End-to-end tests** passes only when all four pass. The trace of a failed or flaky test is in the `e2e-test-results-<n>` artifact of the machine that ran it. When a machine fails before any test runs, such as while starting Supabase or installing Chromium, rerun only the failed jobs (`gh run rerun <id> --failed`), not the whole run.
- On GitHub, `e2e/ci-db.sh` starts local Supabase. It publishes Supabase's ports on 127.0.0.1 only, because the runner's own outgoing connections can hold 54322 or 54324 and Docker then fails with "address already in use". If a start still fails, its log shows what holds the ports, and it tries once more when they're free. The step that moves outgoing connections to other ports must stay the first step of the job: it doesn't move ones already open.
- A push to a pull request that changes none of those files, such as accepted screenshots or docs, doesn't run the tests again. It waits for the previous commit's run and reuses its result if it passed (`e2e/reuse-result.sh`). A push that changes them cancels the older run's machines and tests again, so the older commit's check shows a failure; only the newest commit's result counts. A force push, or any doubt, runs the tests.
- Every test file imports `test` and `expect` from `./test` (`e2e/test.ts`), not `@playwright/test`. Its `test` waits for React each time a page loads, so a first click isn't lost.
