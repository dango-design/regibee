# End-to-end tests

These tests use the website the way a person does, in a real browser, and check every email that follows. They run against a local copy of Supabase on your computer, never production. Each test creates its own owners, registries and guests.

Every email the site sends lands in Mailpit, a fake inbox that comes with local Supabase. That includes Supabase's own sign-up and password emails. Tests read Mailpit to check who got which email, and they open the links inside it. You can watch the emails arrive at http://127.0.0.1:54324.

## Set up once

1. Install a Docker runtime. Colima is free and runs from the command line:

   ```bash
   brew install colima docker
   ```

   Docker Desktop or OrbStack work too.

2. Start it. Do this again after you restart your computer:

   ```bash
   colima start --cpu 4 --memory 4 --vm-type vz --mount-type virtiofs
   ```

   Colima runs a small virtual machine with no window. While it runs, it holds the memory you gave it, and macOS may warn that a virtual machine is using a lot of memory. Local Supabase itself uses about 0.5 GB. Stop Colima when you're done testing (see below).

3. Create the local database:

   ```bash
   npm run e2e:db
   ```

   The first run downloads Supabase's images, about 3.5 GB. The command starts local Supabase, empties its database and runs every file in `supabase/migrations` in name order. Run it again after adding a migration or changing `supabase/config.toml`. A new migration that breaks on an empty database will fail here, which is worth knowing before it reaches production.

## Run the tests

```bash
npm run test:e2e
```

The tests start their own website on http://localhost:3100. That server reads local Supabase's address and keys from `supabase status`, and sends email to Mailpit. The values in `.env.local` don't apply to it. On a Mac it runs `next dev`. On GitHub it builds the site first (`next build`, about a minute) and runs that (`next start`), so no test waits for a page to compile. To run against a build here too, as GitHub does, set `E2E_BUILT_SITE=1`. Either way it builds into `.next-e2e`, so it can run next to `npm run dev`. If every page in a run comes back "There's nothing here" after merging main or switching branches, that build is stale: delete `.next-e2e` and run again.

To run some files, name them:

```bash
npm run test:e2e -- e2e/gift-funds.spec.ts e2e/accounts.spec.ts
```

The whole suite takes a few minutes and keeps the computer busy, so while working on a change, run the files that cover it. The End-to-end tests check runs every file on the pull request.

### One run at a time

Runs on one computer take turns, across all its worktrees. While another worktree is testing, `npm run test:e2e` waits, says which worktree has the turn and for how long, and starts by itself when that run ends. `npm run e2e:db` waits the same way, because it empties the database a run is using. Don't stop another worktree's run to go sooner.

- The wait can be several minutes. A Claude session should start the command in the background, so its own time limit doesn't stop the command while it waits.
- A run that crashes, is killed or is stopped with Ctrl+C gives up its turn. Whatever it left running, such as the site's server on port 3100, is stopped first.
- Don't copy `e2e/` to another port to get around the wait. Two runs at once slow each other down until tests hit their 60 second limit. `playwright.config.ts` refuses to start outside a turn, so run any other config that uses it through the same script: `node scripts/one-at-a-time.mjs npx playwright test --config <config>`.
- "http://localhost:3100 is already used" means something that doesn't take turns has the port, such as a run in a worktree from before this existed. Wait for it to finish, then run again. Merging `main` into that worktree's branch adds the turns.

`scripts/one-at-a-time.mjs` does this, and explains how at the top. On GitHub it does nothing, since each machine runs one thing.

Add `--ui` to watch the tests run in Playwright's window, or `--headed` to see the browser.

To stop local Supabase and free Colima's memory when you're done:

```bash
supabase stop
```

```bash
colima stop
```

`supabase stop` keeps the local database. Next time, `colima start` and `supabase start --exclude studio,postgres-meta --ignore-health-check` bring it back as it was, without running `npm run e2e:db` again.

## On pull requests

[`.github/workflows/e2e.yml`](../.github/workflows/e2e.yml) runs the same two commands on GitHub's servers, for pull requests that change `src/` (except story files), `e2e/` (except this file), `supabase/`, `package.json`, `package-lock.json`, `next.config.ts` or the workflow itself. It shows on the pull request as **End-to-end tests**. It needs no secrets.

The workflow starts on every pull request, so the check always reports and can be required. On one that changes none of those files, the check passes in a few seconds without running the tests.

A merge tests `main` too, but at most once an hour, and only when one of those files changed since the tests last passed there. That catches pull requests that pass alone but break together. A merge within an hour of the last test isn't tested by itself: its check passes, and its summary says the commit isn't tested yet. The first merge after the hour tests everything merged since. After a failure, `main` is tested again the same way until a run passes. To test `main` sooner, such as after merging several large pull requests or a fix for a failure, run `gh workflow run e2e.yml --ref main`.

The tests are split across four machines that run at the same time. Each machine starts its own local Supabase and its own site, then runs its share of the test files. On a single machine the suite would take about 50 minutes (December 2026), almost all of it running the tests. The jobs `End-to-end tests (1/4)` to `(4/4)` do the work, and the job named **End-to-end tests** passes only when all four pass.

`shards.mjs` decides which files each machine runs, so each takes about as long. It reads how long each file took from `timings.json` and hands the slowest files out first, each to the machine with the least so far. Playwright's own `--shard` cuts the list into equal numbers of tests in name order, and since the slow files sit together, one machine took 3 minutes and another 8. A new file, missing from `timings.json`, counts as an average one. Out-of-date times only make the machines less even; every file still runs on one of them. They do drift: by December 20, 40 of 98 files had no time and the machines took 9 to 22 minutes. Machine 1 puts a warning on the run when 5 or more files have no time. When it does, or the machines drift apart by more than a minute or two, refresh the times and commit the file:

```bash
node e2e/shards.mjs timings
```

It reads the last 5 runs whose machines ran and passed, and keeps the middle of each file's times, so one slow machine or one test that timed out doesn't skew the split. To read particular runs instead, name them: `node e2e/shards.mjs timings <run id> <run id>`.

To run one machine's share here: `npm run test:e2e -- $(node e2e/shards.mjs 2/4)`.

Within a machine, the tests of one file run on both workers at once (`fullyParallel`), so a test must never count on another test in its file having run first.

Starting local Supabase on GitHub now and then fails with "address already in use" on one of its ports. The workflow keeps the runner's own outgoing connections off those ports, and tries a second time if the start still fails. If a machine fails before its tests start, such as while starting Supabase or installing Chromium, run only the failed jobs again (`gh run rerun <id> --failed`), not the whole run.

A push to a pull request that changes none of the files above, such as accepted screenshots or docs, doesn't run the tests again. The first job, `End-to-end tests (needed?)`, runs `e2e/reuse-result.sh`. That script first checks whether the whole pull request changes any of those files. If it does, it waits for the previous commit's run to finish and, if it passed, the check passes and its summary links to the run it reused. A push that does change those files cancels any older run's machines and tests again. So does a force push, a previous run that failed or was cancelled, or any error in the script.

The last job always runs, and fails when a machine was cancelled. GitHub counts a skipped job as a pass, even for a required check, so skipping it would let a pull request merge with its tests never run. After a newer push cancels an older commit's machines, that older commit shows a failure. Only the newest commit's result counts.

- On GitHub, a test that fails gets one more try. One that passes the second time shows as flaky in the log. Fix flaky tests, since a test that fails at random teaches people to ignore it.
- On GitHub, a machine stops after 5 failed tests (`maxFailures`), so a broken site fails the check in a few minutes instead of running into the 25-minute limit. Now and then the dev server can't compile one of the invitation's Google fonts ("next/font/google queries have exactly one entry" in the log), and every page after it fails. That's a Turbopack bug, not the branch: run the tests again. GitHub uses a built site, so it shouldn't happen there.
- When a test fails, the run keeps its trace as `e2e-test-results-<n>` on the run's page for a week, where `<n>` is the machine that ran it. It keeps the trace of a flaky test's failed try too, even though the check passes. Download it and open the trace with `npx playwright show-trace <file>.zip` to step through what the browser saw.
- It's a required check, so a pull request can't merge while it runs or fails. The ruleset on `main` in the repository's settings sets that.
- On a Mac, the tests' dev server loads `e2e/one-route-scan-at-a-time.cjs`. Without it, Next.js 16.1 could start without `/dashboard` and every page four or more folders deep in `src/app`, and answer 404 for them until it stopped, so a machine's tests failed even on their second try. The file explains the cause and when to delete it.

### The daily test of main

`main` is also tested every day at about 4am in California (5am in summer), even when nothing changed. That covers the last merges of the day, and finds tests that break without a merge, such as one that depends on the date. A Vercel cron job calls `/api/cron/test-main`, which asks GitHub to start the run. GitHub's own `schedule` isn't used, because it starts this repository's runs many hours late.

The job needs `GITHUB_TESTS_TOKEN` in Vercel, set for Production only. Without it, the job does nothing. When GitHub refuses the token, `ALERT_EMAIL` gets an email each day. To make a token:

1. On GitHub, open Settings, then Developer settings, Personal access tokens, Fine-grained tokens, and choose Generate new token. The resource owner has to be `dango-design`.
2. Under Repository access, choose Only select repositories, and pick `regibee`.
3. Under Permissions, give **Actions** Read and write, and nothing else. GitHub adds Metadata by itself.
4. In Vercel, save the token as `GITHUB_TESTS_TOKEN` for Production, marked Sensitive, then redeploy.

## Writing tests that don't fail at random

These are the causes of the flaky failures seen on GitHub so far.

- **Import `test` and `expect` from `./test`, not `@playwright/test`.** Until React has taken over a page, a click on a button does nothing, and text typed into a field is cleared. On GitHub's runner that can take a few seconds after the page has loaded. With the `test` from `test.ts`, `page.goto`, `reload`, `goBack`, `goForward` and `waitForURL` return only once React manages every link, button and field on the page. This covers pages a test opens itself, with `browser.newContext` too. So a test doesn't need to call `waitForReact`. Older tests still do, which does no harm.
- **Wait for a save to finish before checking the database once.** A page often shows a change before the server has finished saving it, and one action can write to several tables. Use `expect.poll` for everything the action writes, not only the first table.
- **Sign in with `signIn`.** It returns only once the dashboard has finished loading. Navigating while the login page's redirect is still running can cancel the navigation (`net::ERR_ABORTED`).
- **Make names exact when a longer name contains them.** `getByRole("heading", { name: "Your wishlist" })` also matches "Now add your wishlist", so the check passes before the change it waits for. Use `exact: true`, or wait for something only the new state shows.
- **Make each test stand on its own.** Tests in one file can run at the same time on different workers, and in any order. Make the accounts, lists and events a test needs inside it, or in a `beforeAll` that every worker runs for itself, as `add-items.spec.ts` does for its test store.
- **Don't count what one call to a daily job did.** Every test shares one database, and other tests call the same jobs, so another test's call can do the work first. Check the result instead: the saved row, or the email.

## What keeps tests away from production

- `local-supabase.ts` refuses any Supabase or Mailpit address that isn't on this computer.
- The test server never reuses a server already on its port, which could be using production.
- With `EMAIL_TRANSPORT=mailpit`, `src/lib/mailer.ts` sends to Mailpit instead of Resend. The tests also blank `RESEND_API_KEY`, so Resend couldn't send even if something skipped Mailpit.
- Pushes to phones go to `push-catcher.mjs`, on port 3101, instead of Expo (`EXPO_PUSH_URL`).
- `e2e/db.sh` runs only local commands. Nothing in it takes `--remote`.

## Flow maps

`e2e/flows/` holds scripts that walk a whole user flow the way the tests do, and save a screenshot of every step, the emails included. `build-map.mjs` turns a run into one page: the screens in order, in a lane each for the host, the emails and the guest, with an arrow from each step to the next.

```bash
node scripts/one-at-a-time.mjs npx playwright test --config e2e/flows/playwright.config.ts
```

```bash
node e2e/flows/build-map.mjs event-hosting
```

The screenshots, a `steps.json` and the page land in `test-results/flows/<flow>/`, which git ignores. The page is made to be published as a Claude artifact, with the screenshots as its files. Run both again after a change and the map shows the new pages.

- A flow is a file named `<flow>.flow.ts`, so the tests' own config never runs it. `event-hosting.flow.ts` (a host plans a birthday) and `baby-shower-guest.flow.ts` (a guest RSVPs, then reserves and buys a gift from the parents' registry) are the examples.
- `flow.notes(...)` lists what the map leaves out and what was noticed along the way. Its `lanes` and `devices` rename the lanes when "Host" and "Guest" don't fit, as in the baby shower flow.
- `flow.page(...)` saves the page, and `flow.email(...)` saves an email from Mailpit. Each takes a title and a note for the map. `after` and `via` say which step leads to this one and by which button or link.
- Flows use the same local Supabase and port 3100 as the tests, so they take turns with them (see "One run at a time").

## Writing a test

- `fixtures.ts` creates test data with the service-role key, such as an owner with a registry and an item, and has steps several tests share, such as reserving a gift.
- `mailbox.ts` reads Mailpit. `waitForEmail(to, subject)` waits for an email, since the site sends most of them after it answers the request. `linkCalled(email, words)` gives the address behind a link's words, such as "See the registry", so a test fails when the two don't match. Use it for a link a guest clicks. `linkIn(email, pattern)` finds a link by its address, for one whose words don't matter.
- `pushes.ts` reads the pushes the site sent. `addPhone(userId)` gives an account a phone with notifications on, and `waitForPush(token, title)` waits for one.
- Make every email address and slug new (`uniqueEmail`, `uniqueId`), so tests don't depend on each other or on a fresh database.
- For something that happens later, such as a reservation running out, change the time in the database and call the cron route with `CRON_SECRET`, as `guest-reserve.spec.ts` does.
- To test two things that overlap, such as a stop during a sync, `holdTransaction` (`held-transaction.ts`) holds a database lock, so one request waits at a known point while the test does the other. `elfster-sync.spec.ts` shows how. Don't count on timing instead.
- On GitHub the site is a production build, which loads the next page of each link on screen ahead of a click, as regibee.com does. `next dev` doesn't. So a test that holds back or watches a page's request on its way must turn those early loads away (they carry a `next-router-prefetch` header), as `loading-states.spec.ts` does. To run a file the way GitHub does, set `E2E_BUILT_SITE=1`.
- Sign-up confirmations and password resets come from Supabase itself, and their links go through local Supabase's `/auth/v1/verify` first, as `accounts.spec.ts` shows. The tests open them in the same browser that asked for them.
- The site's server won't fetch addresses on its own machine, which stops anyone pointing autofill at its private network. `add-items.spec.ts` serves a store's product page on 127.0.0.1 anyway, because the test server sets `SCRAPE_ALLOW_LOCAL_TEST_PAGES`, which only lets through 127.0.0.1 and does nothing on Vercel. GitHub runs the tests against a production build, so the check is for Vercel's own `VERCEL` variable, not `NODE_ENV`.
