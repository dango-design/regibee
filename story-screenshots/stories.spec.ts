// Takes a screenshot of every Storybook story, or on a pull request of the ones
// it can affect (select.mjs), and compares it with the story's baseline in
// story-screenshots/baselines. See story-screenshots/README.md.

import { expect, test, type Page } from "@playwright/test";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { BASELINES_DIR, STORYBOOK_DIR } from "./playwright.config";

type IndexEntry = { type: string; id: string; title: string; name: string };

// A made-up host. Every request to it is answered from storybook-static, so
// the tests need no server and no port.
//
// It must be https. The browser only gives an https page (or localhost)
// navigator.clipboard, and Storybook only gives a play function the
// `userEvent` in its context when navigator.clipboard exists. Over http,
// `async ({ userEvent }) => userEvent.click(...)` throws, and the story was
// pictured as if it had no play function.
const ORIGIN = "https://storybook.test";

// Every story sees this as the current time, so text such as "in 3 days"
// reads the same on every run.
const NOW = new Date("2026-11-25T18:00:00Z");

// Stories whose picture differs from one run to the next, with the reason.
// They are still opened, and still fail when they don't render, but no
// screenshot is compared. Take a story off this list once it is fixed.
const UNSTABLE: Record<string, string> = {};

// What the page reports about the story once Storybook has finished with it.
type StoryState = {
  phase?: string;
  failed: boolean;
  error: string;
  // Errors thrown by the play function, or left unhandled while it ran.
  playErrors: string[];
  // The story sets storyScreenshot: { skip: true }.
  skip: boolean;
  viewport?: string;
  // The size of that viewport, from parameters.viewport.options in
  // .storybook/preview.ts, the same list Chromatic reads.
  viewportSize?: { width: string; height: string };
  // The width of each Chromatic mode the story sets (parameters.chromatic.modes).
  modeWidths: string[];
};

// A viewport's size, such as { width: "320px", height: "568px" }, in pixels.
function pixelSize(styles?: { width: string; height: string }): { width: number; height: number } | undefined {
  const width = /^(\d+)px$/.exec(styles?.width ?? "")?.[1];
  const height = /^(\d+)px$/.exec(styles?.height ?? "")?.[1];
  return width && height ? { width: Number(width), height: Number(height) } : undefined;
}

function stories(): IndexEntry[] {
  const indexFile = path.join(STORYBOOK_DIR, "index.json");
  if (!existsSync(indexFile)) {
    throw new Error("storybook-static/index.json is missing. Run npm run build-storybook first.");
  }
  const index = JSON.parse(readFileSync(indexFile, "utf8")) as { entries: Record<string, IndexEntry> };
  const all = Object.values(index.entries).filter((entry) => entry.type === "story");
  // On a pull request, select.mjs lists the stories the branch can affect.
  // Without its file, take every story.
  const selectionFile = path.join(STORYBOOK_DIR, "story-selection.json");
  if (!existsSync(selectionFile)) return all;
  const selection = JSON.parse(readFileSync(selectionFile, "utf8")) as { stories?: string[] };
  if (!selection.stories) return all;
  const selected = new Set(selection.stories);
  return all.filter((entry) => selected.has(entry.id));
}

// Applied while a screenshot is taken. canvas-confetti draws on a canvas it
// adds to <body>, with pieces in random places, so no two runs would match.
const SCREENSHOT_STYLE = "body > canvas { visibility: hidden !important; }";

// Runs in the page before anything loads. Every CSS animation and transition
// ends the moment it starts, so a story is pictured in its final state, and
// nothing a play function does is measured mid-animation: a menu opened in a
// dialog that is still zooming in was placed one pixel off on some runs. A
// zero duration still fires animationend and transitionend, which React Aria
// waits for before it takes a closing dialog off the page. "Reduce motion" on
// its own doesn't do this: most of the site's animations don't check it.
//
// The document has no elements yet when this runs, not even <html>, so there
// is nothing to put a <style> in. The document can hold a stylesheet itself.
function stopAnimations() {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`*, *::before, *::after {
    animation-duration: 0s !important;
    animation-delay: 0s !important;
    transition-duration: 0s !important;
    transition-delay: 0s !important;
  }`);
  document.adoptedStyleSheets.push(sheet);
}

// Runs in the page. Gives an element a slow animation and transition, and
// reads back the times the browser would use. They are all "0s" only while
// the stylesheet from stopAnimations applies. An error in a script that runs
// before the page loads fails nothing by itself, so without this check the
// pictures would be taken with animations running and no test would say so.
function animationTimes() {
  const probe = document.createElement("div");
  probe.style.cssText = "animation: probe 5s 5s; transition: opacity 5s 5s";
  document.documentElement.appendChild(probe);
  const { animationDuration, animationDelay, transitionDuration, transitionDelay } = getComputedStyle(probe);
  probe.remove();
  return { animationDuration, animationDelay, transitionDuration, transitionDelay };
}

// A play function can end a moment before the page stops changing: focus
// moves back to a button, or a menu finishes opening. Take screenshots until
// two in a row are the same, and use that one.
async function settledScreenshot(page: Page): Promise<Buffer> {
  const shoot = () => page.screenshot({ fullPage: true, animations: "disabled", style: SCREENSHOT_STYLE });
  let previous = await shoot();
  for (let tries = 0; tries < 20; tries += 1) {
    await page.waitForTimeout(150);
    const next = await shoot();
    if (next.equals(previous)) return next;
    previous = next;
  }
  throw new Error("The story kept changing for several seconds, so no screenshot of it would be stable.");
}

// Runs in the page before Storybook loads. When a play function throws,
// Storybook logs the error and goes on to finish the story as usual
// (`throwPlayFunctionExceptions` is off by default), so the render phase ends
// as "finished", not "errored". It does send the error on its channel, so
// catch the channel as Storybook creates it and keep what it sends.
function recordPlayErrors() {
  type Channel = { on: (event: string, listener: (payload: unknown) => void) => void };
  type SentError = { message?: string } | undefined;
  const errors: string[] = [];
  const message = (error: SentError) => error?.message ?? String(error);
  let channel: Channel | undefined;
  Object.assign(window, { __PLAY_ERRORS__: errors });
  Object.defineProperty(window, "__STORYBOOK_ADDONS_CHANNEL__", {
    configurable: true,
    get: () => channel,
    set: (value: Channel) => {
      channel = value;
      value.on("playFunctionThrewException", (error) => errors.push(message(error as SentError)));
      value.on("unhandledErrorsWhilePlaying", (list) => errors.push(...(list as SentError[]).map(message)));
    },
  });
}

// Opens a story and waits until Storybook has rendered it and run its play
// function, or shown an error.
//
// The story starts only once every font on the page has loaded. Opened
// straight from its address, a story could measure its layout before the
// site's fonts arrived: a menu then opened two pixels off, and the row of
// section links centred its current link at a different place, depending on
// which came first. So it opens Storybook's page with no story, loads every
// font there, then asks Storybook to show the story in that same page.
async function openStory(page: Page, id: string): Promise<StoryState> {
  await page.goto(`${ORIGIN}/iframe.html?viewMode=story`);
  await page.waitForFunction(() => Boolean((window as unknown as { __STORYBOOK_ADDONS_CHANNEL__?: unknown }).__STORYBOOK_ADDONS_CHANNEL__));
  await page.evaluate(async () => {
    await Promise.all(Array.from(document.fonts).map((font) => font.load().catch(() => undefined)));
  });
  await page.evaluate((storyId) => {
    type Channel = { emit: (event: string, payload: unknown) => void };
    const channel = (window as unknown as { __STORYBOOK_ADDONS_CHANNEL__: Channel }).__STORYBOOK_ADDONS_CHANNEL__;
    channel.emit("setCurrentStory", { storyId, viewMode: "story" });
  }, id);
  const handle = await page.waitForFunction(() => {
    // Storybook's preview keeps the story it is showing here.
    const preview = (window as unknown as { __STORYBOOK_PREVIEW__?: { currentRender?: StoryRender } })
      .__STORYBOOK_PREVIEW__;
    type StoryRender = {
      phase?: string;
      story?: {
        parameters?: {
          storyScreenshot?: { skip?: boolean };
          chromatic?: {
            modes?: Record<string, { viewport?: number | string; disable?: boolean }>;
          };
          viewport?: { options?: Record<string, { styles?: { width: string; height: string } }> };
        };
        storyGlobals?: { viewport?: { value?: string } | string };
      };
    };
    const body = document.body.classList;
    // Storybook shows these in place of the story: an error, or "no preview"
    // when the id matches no story.
    const failed = body.contains("sb-show-errordisplay") || body.contains("sb-show-nopreview");
    const render = preview?.currentRender;
    const done = ["completed", "finished", "errored", "aborted"].includes(render?.phase ?? "");
    if (!failed && !done) return false;
    const globalViewport = render?.story?.storyGlobals?.viewport;
    const viewport = typeof globalViewport === "string" ? globalViewport : globalViewport?.value;
    return {
      phase: render?.phase,
      failed: failed || render?.phase === "errored",
      error: document.querySelector(".sb-errordisplay")?.textContent?.trim().slice(0, 2000) ?? "",
      // Set by recordPlayErrors. If that didn't run, this throws and the test
      // fails, rather than reporting no errors.
      playErrors: [...(window as unknown as { __PLAY_ERRORS__: string[] }).__PLAY_ERRORS__],
      skip: render?.story?.parameters?.storyScreenshot?.skip === true,
      viewport,
      viewportSize: viewport ? render?.story?.parameters?.viewport?.options?.[viewport]?.styles : undefined,
      modeWidths: Object.values(render?.story?.parameters?.chromatic?.modes ?? {})
        .filter((mode) => !mode.disable)
        .map((mode) => String(mode.viewport ?? "")),
    };
  });
  return (await handle.jsonValue()) as StoryState;
}

for (const story of stories()) {
  test(`${story.title} / ${story.name}`, async ({ page }, testInfo) => {
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === ORIGIN) {
        const file = path.join(STORYBOOK_DIR, decodeURIComponent(url.pathname));
        // Stay inside storybook-static, whatever the path says.
        if (!file.startsWith(STORYBOOK_DIR + path.sep) || !existsSync(file)) return route.fulfill({ status: 404 });
        return route.fulfill({ path: file });
      }
      // Nothing leaves the machine. The site's fonts are files in the built
      // Storybook (src/assets/fonts). A story's outside image shows as a
      // broken image on every run, so the picture stays the same.
      return route.abort();
    });
    await page.clock.setFixedTime(NOW);
    await page.addInitScript(recordPlayErrors);
    await page.addInitScript(stopAnimations);

    let state = await openStory(page, story.id);

    // Chromatic snapshots only a few stories (chromatic.disableSnapshot), but
    // this check takes every story that doesn't opt out here.
    test.skip(state.skip, "The story sets storyScreenshot.skip");

    // Storybook's own page resizes the story for a viewport. Here the story
    // is the whole page, so resize the page and load the story again.
    const size = state.viewport ? pixelSize(state.viewportSize) : undefined;
    if (state.viewport && !size) {
      throw new Error(
        `Viewport "${state.viewport}" has no size in pixels. Add it to parameters.viewport.options in .storybook/preview.ts.`,
      );
    }
    // Chromatic takes a story at the story's viewport only when the story also
    // names a mode with that width (src/stories/viewports.ts). Without one, it
    // takes the story at 1200px, and the two checks would test different
    // layouts.
    const modeWidths = state.modeWidths.map((width) => parseInt(width, 10));
    const expected = size ? [size.width] : [];
    expect(
      modeWidths,
      size
        ? `The story picks the ${state.viewport} viewport, so Chromatic needs the matching mode. Add parameters: { chromatic: { modes: ... } } from src/stories/viewports.ts.`
        : "The story sets a Chromatic mode but picks no viewport. Add the matching globals: { viewport: ... }.",
    ).toEqual(expected);

    if (size) {
      await page.setViewportSize(size);
      state = await openStory(page, story.id);
    }

    expect(state.failed, `The story did not render (${state.phase ?? "no story"}). ${state.error}`).toBe(false);
    expect(state.playErrors, "The story's play function failed, so the picture would not show what it sets up").toEqual(
      [],
    );
    expect(
      await page.evaluate(animationTimes),
      "The stylesheet from stopAnimations is not on the page, so the story ran with its animations",
    ).toEqual({ animationDuration: "0s", animationDelay: "0s", transitionDuration: "0s", transitionDelay: "0s" });

    test.skip(story.id in UNSTABLE, UNSTABLE[story.id]);

    // Text drawn before a font arrives, or after it failed to, would use a
    // fallback font.
    const failedFonts = await page.evaluate(async () => {
      await document.fonts.ready;
      return Array.from(document.fonts)
        .filter((font) => font.status === "error")
        .map((font) => font.family);
    });
    expect(failedFonts, "A font did not load, so the text would be in the wrong font").toEqual([]);
    // A lazy image below the first screen never loads on its own, and the
    // screenshot covers the whole page. Load them all, then wait for each to
    // load or fail.
    await page.evaluate(() => {
      for (const image of Array.from(document.images)) image.loading = "eager";
    });
    await page.waitForFunction(() => Array.from(document.images).every((image) => image.complete));

    // React Aria places a menu or popover once, when it opens, and again only
    // when the window resizes or scrolls. On GitHub's runner a menu opened in
    // the edit item dialog landed two pixels higher or lower from run to run,
    // fonts loaded and animations off. A resize event places each one again
    // against the page as it is now, before the picture is taken.
    await page.evaluate(() => window.dispatchEvent(new Event("resize")));

    const name = `${story.id}.png`;
    const picture = await settledScreenshot(page);
    if (!existsSync(path.join(BASELINES_DIR, name))) {
      // Playwright keeps no picture for a story with no baseline. Attach one
      // under the name it uses for a changed story, so story-screenshots/collect.mjs
      // picks up both the same way.
      const actual = testInfo.outputPath(`${story.id}-actual.png`);
      writeFileSync(actual, picture);
      await testInfo.attach(`${story.id}-actual.png`, { path: actual, contentType: "image/png" });
      throw new Error(`${name} has no baseline yet. Accept it with npm run screenshots:accept.`);
    }
    expect(picture).toMatchSnapshot(name);
  });
}
