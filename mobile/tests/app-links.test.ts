// Links to www.regibee.com that open the app (Android App Links and iPhone
// Universal Links). The same paths are written in three places: app.config.ts,
// for Android, public/.well-known/apple-app-site-association on the website,
// for iPhones, and WEB_VIEW_PATHS in src/lib/in-app.ts, for the app itself. A
// path missing from one opens the browser on that kind of phone, with no error.

import { isWebViewPath } from "@shared/in-app";

import { redirectSystemPath } from "@/app/+native-intent";
import { isCalendarFile } from "@/lib/web";

import config from "../app.config";

type Component = { "/": string; exclude?: boolean };
type Association = { applinks: { details: { appIDs: string[]; components: Component[] }[] } };

// The app's types leave out Node's, so this says what it uses. Jest runs in mobile/.
const { readFileSync } = jest.requireActual<{ readFileSync(path: string, encoding: "utf8"): string }>("node:fs");
const association = JSON.parse(readFileSync("../public/.well-known/apple-app-site-association", "utf8")) as Association;
const [app] = association.applinks.details;

/** The start of each path Android opens in the app, such as "/r/". */
const androidPaths = (config.android?.intentFilters ?? [])
  .flatMap((filter) => filter.data ?? [])
  .map((data) => data.pathPrefix);

test("iPhones open the same paths as Android", () => {
  expect(androidPaths.length).toBeGreaterThan(0);
  const iPhonePaths = app.components.filter((component) => !component.exclude).map((component) => component["/"]);
  expect(iPhonePaths).toEqual(androidPaths.map((path) => `${path}*`));
});

test("an event's calendar file stays in Safari, which adds it to the calendar", () => {
  // iOS uses the first component that matches, so this one comes first.
  expect(app.components[0]).toMatchObject({ "/": "/e/*/calendar", exclude: true });
  expect(app.components.filter((component) => component.exclude)).toHaveLength(1);
});

test("Android opens the calendar file in the app, which hands it to the browser", () => {
  // APP_LINK_PATHS can't leave out part of /e/.
  const path = "/e/some-event/calendar?g=some-token";
  expect(redirectSystemPath({ path: `https://www.regibee.com${path}`, initial: false })).toBe(
    `/web?path=${encodeURIComponent(path)}`,
  );
  expect(isCalendarFile(path)).toBe(true);
  expect(isCalendarFile("/e/calendar")).toBe(false);
  expect(isCalendarFile("/e/some-event/gifts")).toBe(false);
});

test("the website's file names this app, and the app names the website", () => {
  expect(association.applinks.details).toHaveLength(1);
  // The Apple Developer team's id, then the bundle id.
  expect(app.appIDs).toEqual([expect.stringMatching(/^[A-Z0-9]{10}\.com\.regibee\.app$/)]);
  expect(config.ios?.bundleIdentifier).toBe("com.regibee.app");
  expect(config.ios?.associatedDomains).toEqual(["applinks:www.regibee.com"]);
});

test.each(androidPaths)("the app has a page for a full link to %s", (path) => {
  expect(isWebViewPath(`${path}some-id`)).toBe(true);
  for (const initial of [true, false]) {
    expect(redirectSystemPath({ path: `https://www.regibee.com${path}some-id`, initial })).toBe(`${path}some-id`);
  }
});

test("a full link keeps what the page needs from its query", () => {
  const open = (link: string) => redirectSystemPath({ path: `https://www.regibee.com${link}`, initial: true });
  expect(open("/e/some-event?g=some-token")).toBe("/e/some-event?g=some-token");
  expect(open("/e/some-event/gifts?g=some-token&to=some-list")).toBe("/r/some-list?event=some-event&g=some-token");
  // A step from a gift email, which the web view handles.
  expect(open("/r/some-list?gift=some-id&step=bought")).toBe(
    `/web?path=${encodeURIComponent("/r/some-list?gift=some-id&step=bought")}`,
  );
});
