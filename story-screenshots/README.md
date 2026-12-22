# Story screenshots

These tests take screenshots of the Storybook stories and compare each with a saved one, called its baseline. A story that looks different fails the **Story screenshots** check on its pull request. This does the same job as Chromatic's UI Tests, with no monthly snapshot limit.

A pull request's run takes only the stories its changes can affect. A run on `main` takes every story once a day.

## How it works

- `.github/workflows/story-screenshots.yml` starts on every pull request, so the check always reports. It's a required check: a pull request can't merge until it passes. Its first job, **Story screenshots (needed?)**, runs `reuse-result.sh`, which decides whether to take the screenshots. It takes them when the pull request changes a file the stories can use: `src/`, `public/`, `.storybook/`, this folder, `package.json`, `package-lock.json`, `next.config.ts`, `postcss.config.mjs`, `tsconfig.json`, `chromatic.config.json`, `scripts/affected-stories.mjs` or the workflow. `.md` files never count. There are three exceptions:
  - a pull request that changes none of those passes in a few seconds,
  - a push that changes none of those reuses the previous commit's run if it passed,
  - a push that only accepts the pictures the previous commit's run took reuses that run (see "When the check fails").
- It builds Storybook, and `select.mjs` picks the stories to take (see "Which stories a run takes"). Then `stories.spec.ts` opens each one in Chromium with Playwright and takes a picture of the whole page.
- On GitHub the stories are split across two machines that run at the same time (`--shard=<n>/2`). Each builds Storybook, picks the same stories and takes half of them. A last job, named **Story screenshots**, merges the two machines' results with `merge.config.ts`, runs `collect.mjs` and keeps the artifacts. That job is the check on the pull request.
- It waits for each story's play function to finish. A story whose play function throws fails the check. Storybook itself only logs that error and shows the story as it was before the play function, so without this the picture would quietly miss what the play function sets up, such as an open dialog.
- Stories are served from `https://storybook.test`, a made-up address that Playwright answers from `storybook-static`. It has to be https: Storybook gives a play function the `userEvent` in its context (`async ({ userEvent }) => ...`) only when the browser offers `navigator.clipboard`, and browsers offer that only on https pages and localhost.
- The baselines are PNG files in `baselines/`, one for each story, named by the story's id. They are committed, so each branch carries its own baselines and a merge brings them to `main`.
- It never takes a story with `parameters: { storyScreenshot: { skip: true } }`. The rest are far more than Chromatic takes, which snapshots only the stories that set `chromatic: { disableSnapshot: false }` (see "Visual tests (Chromatic)" in [.claude/rules/visual-tests.md](../.claude/rules/visual-tests.md)).
- A story with `globals: { viewport: { value: "mobile1" } }` is taken at that viewport's size, such as 320 pixels wide for `mobile1`. The sizes come from `parameters.viewport.options` in `.storybook/preview.ts`. Every other story is 1200 pixels wide.
- Chromatic takes a story at another width only when the story sets a matching mode (`src/stories/viewports.ts`). A story whose viewport and Chromatic mode don't match fails, so the two checks picture the same layout, and a story can be added to Chromatic later without changing its width.
- Any pixel a person could see change fails the story (`maxDiffPixels: 0` and `_comparator: "ssim-cie94"` in `playwright.config.ts`). That's Playwright's perceptual comparison: a colour change smaller than the smallest one a person can see doesn't count, and nor does a shade's difference in the smoothing at a shape's edge, which used to fail rounded corners at random. It still catches a light grey outline taken off a button, which Playwright's default pixel comparison missed. `_comparator` isn't in Playwright's documentation, so check it after upgrading Playwright.

## Which stories a run takes

A pull request's run takes a story when:

- a file the branch changed reaches the story through imports, or
- the branch changed, added or deleted the story's baseline.

It looks at everything the branch changes compared with `main`, not only the last push. So each run stands alone, and the newest one covers the whole pull request. The run's summary page says how many stories were compared, how many were left out and why, and lists the story files.

`select.mjs` follows the imports with `npx chromatic trace`, through `scripts/affected-stories.mjs`, which the Chromatic workflow uses too. The command reads a file Storybook writes when it's built with `--stats-json`. It needs no token and no snapshots, so it works while Chromatic is paused. It doesn't follow imports through the server-only files in `untraced` in `chromatic.config.json`, since a story can't run them.

The run takes every story when:

- the branch changes something a story can use without importing it: `public/`, a file under `src/` that isn't `.ts` or `.tsx` (CSS and fonts), `.storybook/`, this folder, `package.json` or another of the settings files listed under "How it works",
- the branch changes a file `.storybook/preview.ts` imports, such as `src/app/fonts.ts`, or a file in `externals` in `chromatic.config.json`,
- the trace fails, or lists something that can't be matched to a story file, or
- the run isn't for a pull request: the daily run, or one started by hand (`gh workflow run story-screenshots.yml --ref <branch>`).

The last job checks that every picked story was opened. If one wasn't, the check fails and lists it as "never compared". A story that was left out is never read as deleted: a baseline is offered for removal only when Storybook no longer has its story, or when the story was opened and opts out.

Over 89 merged pull requests (to 2026-12-14), half affected 213 or fewer of the 596 stories with a picture, and 13 needed every story. Every picture those pull requests changed was one this would have taken.

## The daily run

The workflow takes every story on `main` once a day, at 10:41 UTC. It finds what the trace can't see, such as a Tailwind class that one file uses and another happens to define, and baselines that are out of date because a pull request merged past a failing check.

When it fails, it opens an issue named "Story screenshots: the daily run on main failed" (`daily-issue.sh`). While the issue is open, each failed run adds a comment, and a passing run closes it.

To fix it, look at the pictures:

```bash
npm run screenshots:view -- --run <run id>
```

If a picture shows a mistake, fix the code. If the new pictures are right, accept them on a new branch from `main`, then commit, push and open a pull request:

```bash
npm run screenshots:accept -- --run <run id>
```

## When the check fails

The run's summary page on GitHub lists the stories that changed, have no baseline yet, or didn't render.

1. Look at the pictures:

   ```bash
   npm run screenshots:view
   ```

   That downloads the newest report for the branch you are on and opens it in your browser. Each failed story shows the baseline, the new picture and the difference. For another run, add its id: `npm run screenshots:view -- --run 123456789`. It needs the `gh` CLI. Without it, download the `story-screenshots-report` artifact from the bottom of the run's summary page, unzip it and open `index.html`. Only a failed run has a report, and GitHub keeps it for 7 days.
2. If a change is a mistake, fix the code and push.
3. If the changes are meant, accept them on the branch:

   ```bash
   npm run screenshots:accept
   ```

   That downloads the new pictures from the run for the commit you are on and puts them in `baselines/`. It needs the `gh` CLI. Then commit and push `story-screenshots/baselines`. The pull request's Files tab shows each changed PNG before and after, and the check passes again. It doesn't take the screenshots again: when the push only accepts the pictures the previous commit's run took, byte for byte, the check reuses that run and passes in about a minute (`reuse-result.sh`). A push that also changes a file the stories use, or accepts only some of the pictures, takes the affected stories again. The end-to-end tests don't run again for a push that only changes baselines: they reuse the previous commit's result (see "On pull requests" in e2e/README.md).

A new story fails the check once, since it has no baseline. Accept it the same way. A deleted story's baseline is listed as having no story, and accepting removes it.

The check can list a story your branch affects but didn't mean to change. If a pull request merged into `main` since your branch started changed that story without accepting its picture, `main`'s baseline is out of date: accept it in your pull request, and don't open a separate one to fix it. Otherwise the story is unstable: see "What keeps the pictures the same from run to run".

Two pull requests that change the same story's picture conflict on its PNG. Merge `main` into the branch, keep either copy, push, and accept again once the check has run.

## Baselines come only from GitHub

Don't add pictures taken on your own computer to `baselines/`. A Mac draws text a little differently from GitHub's Linux runner, so they would never match. `npm run screenshots:accept` is the only way pictures get there.

For the same reason the workflow runs on a named Ubuntu version, not `ubuntu-latest`. Moving to a newer one, or to a newer Playwright with a newer Chromium, can change many pictures at once. Do that in its own pull request and accept the baselines there.

## Running it here

```bash
npm run build-storybook
```

```bash
npm run test:screenshots
```

On a Mac nearly every story fails, because the baselines are Linux pictures. A local run is still useful to see that stories render, and to work on the test itself. `npx playwright test --config story-screenshots/playwright.config.ts -g "Badge"` runs the stories whose name matches.

A local run takes every story. To try a pull request's shorter list, write the ids yourself to `storybook-static/story-selection.json`, as in `{ "stories": ["components-badge--default"] }`. Building Storybook again removes it.

The tests need no server and no port. Playwright answers the story's requests straight from `storybook-static`.

## What keeps the pictures the same from run to run

- Requests to anything but the built Storybook are blocked. An image from another site shows as broken every time. The site's fonts are files in the repository (`src/assets/fonts`), so they're part of the built Storybook.
- The test fails if a font didn't load.
- The clock is fixed (`NOW` in `stories.spec.ts`), so text such as "in 3 days" doesn't change from day to day. If stories start to show dates that look wrong, move `NOW` and accept the changes.
- Every story starts with all of the site's fonts loaded. The test opens Storybook's page with no story, loads every font there, then switches to the story in that page. Opened straight from its address, a story could measure its layout before a font arrived, and a menu or a scrolled row came out a few pixels off on some runs.
- Every CSS animation and transition ends the moment it starts, from before the story loads, so nothing is measured mid-animation, such as a menu opened while its dialog is still zooming in. Most of the site's animations don't check "reduce motion", so that setting alone didn't stop them. The browser still reports that the person prefers reduced motion. The test fails if the stylesheet that does this isn't on the page.
- Before the picture, the test sends the page a window resize event. React Aria places a menu once when it opens and again on a resize, so this places every open menu against the finished page. Without it, a menu in the edit item dialog landed two pixels off on some runs.
- Chromium redraws whole tiles (`--disable-partial-raster` in `playwright.config.ts`). By default it redraws only the part of a tile that changed, clipped to that part, and a rounded corner cut by the clip comes out 1 shade of 255 lighter or darker. Which parts get redrawn depends on timing, so the same story gave two or three different pictures over a dozen loads.
- A play function waits for things to finish opening before it clicks inside them: `await waitForAnimations()` from `src/stories/settle.ts`. A menu opened from a dialog that is still zooming in lands a pixel off, and an option picked while its menu is still fading in can leave the menu on the page, half closed, for good. Use it in a new play function that opens a dialog or a menu and then clicks inside it.
- A play function that closes a dialog on top of another and then checks where focus went waits half a second after the first dialog opens: `await waitForDialogFocus()`, also in `src/stories/settle.ts`. React Aria's dialog focuses itself again half a second after it opens, if focus is on the page body then. Closing the dialog on top leaves focus on the body for a frame, so on a slow machine the first dialog could take focus instead of the button that opened the one on top. EventSendComposer's NoAnswer story failed this way on some runs on GitHub. A slow fake server answer is the same kind of problem: with 50 ms, a slow machine could finish before the play function looked for "Saving…", so that story's waits 300 ms.
- A full-page picture resizes the window, which can change a page's current section for a moment. The row of section links (`SectionNav`) always centers the current one, and its links keep their width, so it comes back to the same place. Before, it ended up two pixels off on some runs.
- Confetti is hidden, since its pieces land in random places.
- A screenshot is used only once two in a row are identical, so a menu that is still opening doesn't get captured halfway.

## Unstable stories

Some stories look different from one run to the next. Most of the ones listed before 2026-12-11 were rounded corners a shade off, menus measured before fonts loaded or mid-animation, and a row of links centred before its fonts loaded. The font loading, the stopped animations, whole-tile redraws and `waitForAnimations` above fixed them. Two things keep the rest from failing the check:

- On GitHub, a story that differs gets one more try. A real change differs both times. A story that matches on the second try passes, and the run's summary page lists it as unstable.
- The stories that differ often are in `UNSTABLE` in `stories.spec.ts`, each with the reason. They are opened and must render, but no picture is compared.

When a story shows up as unstable again and again, fix it, or add it to that list and note it on the issue that tracks them.

## Files

| File | What it does |
| --- | --- |
| `select.mjs` | Picks the stories a pull request's run takes. |
| `stories.spec.ts` | Opens each picked story and compares its screenshot. |
| `playwright.config.ts` | Sizes, where results go. |
| `merge.config.ts` | Merges the two GitHub machines' results into one report. |
| `collect.mjs` | Runs after the tests on GitHub. Lists what changed and gathers the new pictures into `new-baselines/`. |
| `view.mjs` | `npm run screenshots:view`. |
| `accept.mjs` | `npm run screenshots:accept`. |
| `reuse-result.sh` | Lets a push that only accepts the previous run's pictures reuse that run, for the workflow's `Story screenshots (needed?)` job. |
| `daily-issue.sh` | Opens an issue when the daily run on `main` fails, and closes it when one passes. |
| `baselines/` | The saved pictures. |
