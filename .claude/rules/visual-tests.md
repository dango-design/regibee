---
paths:
  - "src/**/*.stories.tsx"
  - "src/stories/**"
  - "src/app/globals.css"
  - "src/app/fonts.ts"
  - "src/styles/**"
  - ".storybook/**"
  - "story-screenshots/**"
  - "chromatic.config.json"
  - "scripts/affected-stories.mjs"
  - "scripts/chromatic-branch-stories.mjs"
  - ".github/workflows/chromatic.yml"
  - ".github/workflows/story-screenshots.yml"
  - ".claude/skills/pr-review-page/**"
---

# Visual tests

## Visual tests (Chromatic)

**Keep Chromatic at about 40 snapshots. Never let it grow past 45.** Writing many stories is good: every story shows in Storybook and is tested by the **Story screenshots** check, which has no limit (see "Story screenshots"). Chromatic is different. It tests a small, fixed set of about 40 stories that shows the main screens, and each one costs part of a snapshot on every build. The free plan has 5,000 snapshots a month. With 443 stories in Chromatic, a month used about 80,000.

- A story gets a Chromatic snapshot only when it sets `parameters: { chromatic: { disableSnapshot: false } }`. `.storybook/preview.ts` sets `disableSnapshot: true` for every other story. A new story is left out of Chromatic unless you opt it in.
- Don't opt a story in unless Brian asks. A new feature gets its testing from the Story screenshots check, not from Chromatic.
- When Brian asks to add one, take one out in the same PR, so the count stays the same. Count with `git grep -o "disableSnapshot: false" -- src | wc -l` (41 on 2026-12-06). That counts stories; a story with two modes is two snapshots, so count it twice.
- Choose stories that show something none of the others shows: a new page, or a state many people reach. Prefer whole pages to single components, since a page covers every component on it. Most of the 41 are pages; the rest are the main dialogs and forms and two emails.
- Chromatic's accessibility tests are turned off on the project's Manage page, since 2026-11-24. They cost a second snapshot for every story. `@storybook/addon-a11y` is still installed, so the Accessibility panel works in local Storybook.

### When Chromatic runs

`.github/workflows/chromatic.yml` runs it about once per pull request and once a day on `main`:

- A pull request that changes files the stories can use gets one build when it opens, reopens or leaves draft. The `start` job starts a `workflow_dispatch` run on the PR's branch, so the build is of the branch's own commit, as Chromatic's docs ask, not of GitHub's temporary merge commit.
- A branch's build takes only the stories the branch's own changes affect (see "TurboSnap"). When there are none, the job passes with no build in Chromatic, and the run's summary page says so.
- Later pushes don't build. To build the branch again, run `gh workflow run chromatic.yml --ref <branch>`, or "Run workflow" on the Actions tab. The review page does this when the branch's build is older than its head commit.
- `main` builds once a day, at 11:17 UTC, and skips the day when nothing the stories use changed. Merges don't build: a merge commit always costs snapshots (see the costs below), and there were about 17 merges a day.
- A branch build accepts nothing by itself. `main`'s daily build accepts its own changes (`autoAcceptChanges: main`), so changes merged without being accepted become the baselines within a day.

### What a build costs

From Chromatic's billing docs (checked 2026-12-06):

- A snapshot Chromatic takes costs 1. A snapshotted story TurboSnap leaves alone costs 0.2. A story with `disableSnapshot` costs nothing.
- TurboSnap skips the whole build, at no cost, when no file any story uses changed, the build has exactly one ancestor build, and that ancestor passed or is on the same branch. A merge commit never qualifies.
- So each build that isn't skipped costs at least 0.2 for every snapshotted story: about 8 with 41 stories. With the 443 snapshotted stories before 2026-12-06, it was about 89, and about 65 builds a day used the month's 5,000 in a few days.
- A full re-capture of all 41 stories costs 41. `.storybook/preview.ts` imports `src/app/globals.css` and `src/app/fonts.ts`, so a change to either, or to `.storybook/`, re-captures every snapshotted story. `globals.css` loads `src/styles/theme.css` and `typography.css` with a CSS `@import`, which TurboSnap can't follow, so `externals` in `chromatic.config.json` lists `src/styles/*.css`: a change to one of them re-captures every snapshotted story too.

### TurboSnap

- TurboSnap (`onlyChanged` in `chromatic.config.json`) captures only the stories a change affects: Chromatic follows imports from each changed file up to the stories that use it.
- `untraced` in `chromatic.config.json` lists files Chromatic leaves out of that check. A change to one of them re-captures nothing, and Chromatic doesn't follow imports through it. The list holds:
  - Code that only runs on the server: `src/lib/actions/**`, `src/lib/*-server.ts`, and the email and server helpers named there. Components import server actions, and the actions import most of `src/lib`, so before this a change to one server file re-captured about half of all stories. A story can't run server code, so nothing is lost. Name a new server-only file `<name>-server.ts` so the list covers it. Never list a file whose words or values a component shows: `src/lib/*-email.ts` used to be on the list and hid changes to `account-email.ts`, which holds the email change form's text. The Story screenshots check uses the same list.
  - `mobile/**`. A change to the phone app's `package.json` used to re-capture every story.
  - `public/**`. Chromatic can't tell which stories use an image, so a changed image used to re-capture every story. Now it re-captures none. After changing an image a story shows, look at that story yourself.
- The `paths` of the workflow's `pull_request` trigger skip the same `src/` files, so a PR that only changes them gets no build. Change both lists together.
- TurboSnap compares a build with the builds before it. `main` has one build a day, so a branch that was up to date with `main` also re-captured every story changed by anything merged since that build: 33 of the 41 on average in the two days to 2026-12-13, when the branches' own changes affected about 17. Squash merging makes it worse. Chromatic adds the last build of every pull request merged since `main`'s build as one more build to compare with, up to 21 of them, and takes the files changed since any of them.
- So a branch's build doesn't use `onlyChanged`. `scripts/chromatic-branch-stories.mjs` lists the files the branch changed since it left `main` (on a second build, only those that also changed since the first), traces them with `npx chromatic trace` (`scripts/affected-stories.mjs`, which the Story screenshots check shares), and gives Chromatic the story files as `onlyStoryFiles`. The other stories are copied from their baselines at 0.2 each, as with TurboSnap.
- That script leaves a build to normal TurboSnap when the branch changes `package.json`, `.storybook/`, `globals.css`, `fonts.ts` or an `externals` file, or when the trace fails.
- `main`'s daily build still uses `onlyChanged`, so it tests everything merged that day together.
- `npx chromatic doctor` checks the setup without starting a build. Build Storybook with `npm run build-storybook -- --stats-json` first, so it can say which files `.storybook/preview.ts` reaches.
- `npx chromatic trace <changed files>` lists the story files a change would re-capture. It needs the same stats build, and a `--untraced <glob>` for each entry in the list.

### Modes

- A phone story picks its width twice: `globals: { viewport: { value: "mobile1" } }` for Storybook and the story screenshots, and `parameters: { chromatic: { modes: PHONE_MODES } }` (`src/stories/viewports.ts`) for Chromatic. Without a mode, Chromatic lists the story at 1200px. A story with one mode gets one snapshot, at that mode's width, in place of the 1200px one. `DESKTOP_MODES` goes with the `desktop` viewport (1280px). A story whose viewport and mode don't match fails the **Story screenshots** check, even when Chromatic doesn't snapshot it, so it can be added to Chromatic later as it is.
- Chromatic's docs say it reads a story's viewport global. On this project it doesn't: with `parameters.viewport.options` set in `.storybook/preview.ts`, builds still listed every phone story at 1200px. A story given a mode showed at the mode's width, even on a build taken while Chromatic was paused (checked 2026-11-28).
- Give a story more than one mode only on purpose. Each mode is its own snapshot.

### Reviewing and accepting

- Accept a PR's changes on its branch build before merging. Accepting records that someone reviewed them, and turns the PR's "UI Tests" check green. The Accept and merge button that follows the review page does both steps. A pull request merged without asking (see "Merging without asking" in CLAUDE.md) skips this: `main`'s daily build accepts its changes.
- On a branch build, accept only the changes that branch made. The Story screenshots check lists exactly what the branch changed; a Chromatic change it doesn't list was already waiting on `main`.
- Merging before the branch's build finishes is fine. Development speed matters more.
- The free plan includes 5,000 snapshots a month. When they run out, Chromatic pauses testing and review until the billing month resets. The Billing page in Chromatic shows the date.
- While it's paused, the `chromatic` job still passes and still publishes the Storybook, but it takes no snapshots. The build reads `PASSED` with 0 changes and has `isLimited: true`. That means nothing was tested, not that nothing changed. `UI Tests` and `UI Review` stay pending on every PR, so don't wait for them, and there is nothing to accept in Chromatic. The **Story screenshots** check takes Chromatic's place: wait for it, use its pictures to review, and accept its changes before merging (see "Story screenshots"). The review page does this on its own when Chromatic is paused.
- Changes merged while Chromatic is paused get no snapshot. When it resumes, `onlyChanged` only captures stories affected by later commits, so those stories may keep their old baselines until a later PR touches them, and that PR's build then shows the earlier changes too.
- Storybook can't render async server components. Put a page's markup in a plain component and write the story for that. The landing page works this way.

## Flow canvas (prototype)

- The story "Flows/Canvas" (`src/stories/flows/`) draws a user flow from real stories: a saved path left to right, and, for any screen you click, the other ways out of it. You can follow a branch, drag screens around, and drag a story from the list into the flow. "Copy flow" gives the steps to paste into `flows.ts`, where the saved flows live.
- A story says where it leads with `leadsTo` (`src/stories/flows/flow-edges.ts`) in its parameters: the other story's id, the button or link in the page's words, and whether it's a click, an email or something that happens later. List the likeliest way out first.
- The saved flows are the most common paths through Regibee, so someone new can see how it works: making a baby registry, a guest buying a gift, a guest who reserves and never confirms, hosting a party and sending invitations, a group gift, a Secret Santa draw, and following a friend through to a birthday gift. Only the stories on those paths, and a few branches off them, have links so far.
- The canvas only knows the story files that `flows.stories.tsx` imports. A flow that uses a story from another file needs that file added there.
- Adding a link changes a story file, so Chromatic captures that file's snapshotted stories again, and the Story screenshots check takes them all again. Add links to a file in one PR, not one story at a time.
- The canvas shows each story's picture from Story screenshots as accepted on `main`, read from GitHub. A story with no picture loads live, one at a time. Live stories are slow under `npm run storybook` and fast in a built Storybook.
- It's a tool, not a state of the app, so it's the one story file with no snapshot and no story screenshot.

## Story screenshots

- `.github/workflows/story-screenshots.yml` takes screenshots of the stories with Playwright and compares each with its baseline, a PNG in `story-screenshots/baselines`. It does what Chromatic's UI Tests do, with no snapshot limit, so it keeps testing while Chromatic is paused. [story-screenshots/README.md](../../story-screenshots/README.md) covers how it works.
- The check is called **Story screenshots**. It starts on every pull request, so it always reports. Its first job (`story-screenshots/reuse-result.sh`) takes the screenshots only when the pull request changes `src/`, `public/`, `.storybook/`, `story-screenshots/`, `package.json` or another settings file the stories are built from. It passes in seconds when the pull request changes none of those, and when a push changes none of them after a passing run. It's a required check, so a pull request can't merge until it passes.
- A pull request's run takes only the stories its changes can affect (`story-screenshots/select.mjs`): those a changed file reaches through imports, and those whose baseline the branch changed. It compares the whole branch with `main`, so each run stands alone. It takes every story when a change can't be traced to some of them: `public/`, CSS, fonts, `.storybook/`, `story-screenshots/`, `package.json` and the other settings files, or when the trace fails. The run's summary page says how many it took, how many it left out and why.
- Once a day the workflow takes every story on `main`, to find anything the trace missed. A failed daily run opens the issue "Story screenshots: the daily run on main failed", and a passing one closes it. "The daily run" in [story-screenshots/README.md](../../story-screenshots/README.md) says how to fix it.
- `matters` in `reuse-result.sh` and `affectsEveryStory` in `select.mjs` list the files outside `src/` that the stories use. When a story starts to depend on a new kind of file, add it to both.
- It fails when a story looks different, has no baseline yet, doesn't render, or its play function throws. Storybook only logs a play function's error and shows the story without it, so this is how the check notices a story that never reached the state it pictures. The run's summary page lists the stories, and its `story-screenshots-report` artifact shows each one before and after. `npm run screenshots:view` downloads the branch's newest report and opens it in the browser (`-- --run <id>` for another run).
- The stories are split across two GitHub machines (`Story screenshots (1/2)` and `(2/2)`). The last job, named **Story screenshots**, merges their results (`story-screenshots/merge.config.ts`) and is the check that passes or fails. The summary page and the artifacts are on that job, as before.
- To accept changes, run `npm run screenshots:accept` on the branch, then commit and push `story-screenshots/baselines`. It downloads the new pictures from the check's run for the commit you are on. Accept only after looking at the pictures. A new story needs this once. That push doesn't take the screenshots again: when it accepts exactly the pictures the previous commit's run took, the check reuses that run and passes in about a minute (`story-screenshots/reuse-result.sh`).
- Baselines come only from GitHub's runner. Never commit a screenshot taken on a Mac: it draws text differently, so it would never match.
- It covers about 600 stories, while Chromatic takes about 40: every story except those with `parameters: { storyScreenshot: { skip: true } }`. A skipped story is close to one that is taken, such as a second phone view or another occasion's wording. When you add stories, take the ones that show a different layout or a state people often reach: the default, empty, an error, an open dialog, one phone view. Skip the others. Every story file keeps at least one screenshot, except the Flow canvas.
- A story that differs gets one more try on GitHub, and one that matches on it passes and is listed as unstable on the run's summary page. Stories listed in `UNSTABLE` in `story-screenshots/stories.spec.ts` aren't compared. If the check fails on a story the branch didn't touch, first check whether a pull request merged into `main` since the branch started changed that story without accepting its picture. If one did, `main`'s baseline is out of date: accept it in this pull request, and don't open a separate one to fix it. Otherwise don't rerun the check until it passes and don't accept it. Find out why that story changes between loads and fix it. "What keeps the pictures the same from run to run" in [story-screenshots/README.md](../../story-screenshots/README.md) lists the causes found so far. A play function that opens a dialog or menu and then clicks inside it waits with `waitForAnimations` (`src/stories/settle.ts`) first. One that closes a dialog on top of another and then checks focus waits with `waitForDialogFocus` too.
- An admin can merge past a failing check. That leaves `main` with old baselines: the daily run fails, and so does the next pull request that affects those stories. Accepting in either place fixes it.
