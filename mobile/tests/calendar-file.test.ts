// How Android opens an event's calendar file. A link to it opens this app, so
// the app has to name the browser: without that, Android hands the link back
// to the app, which would open it again, and so on.

import * as WebBrowser from "expo-web-browser";
import { Alert, Platform } from "react-native";

import { openCalendarFile } from "@/lib/web";

jest.mock("expo-web-browser", () => ({
  openBrowserAsync: jest.fn(async () => ({ type: "opened" })),
  getCustomTabsSupportingBrowsersAsync: jest.fn(),
}));

const open = jest.mocked(WebBrowser.openBrowserAsync);
const browsers = jest.mocked(WebBrowser.getCustomTabsSupportingBrowsersAsync);

beforeEach(() => {
  jest.clearAllMocks();
  jest.replaceProperty(Platform, "OS", "android");
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const FILE = "/e/some-event/calendar?g=some-token";

test("Android opens it in the person's own browser", async () => {
  browsers.mockResolvedValue({ preferredBrowserPackage: "their.browser", browserPackages: ["another.browser", "their.browser"], servicePackages: [] });
  await openCalendarFile(FILE);
  expect(open.mock.calls).toEqual([[`http://site.test${FILE}`, { browserPackage: "their.browser" }]]);
});

test("with no preferred browser, it opens in one that can", async () => {
  browsers.mockResolvedValue({ browserPackages: ["another.browser"], servicePackages: [] });
  await openCalendarFile(FILE);
  expect(open.mock.calls).toEqual([[`http://site.test${FILE}`, { browserPackage: "another.browser" }]]);
});

test("with no browser, it says so and opens nothing", async () => {
  browsers.mockResolvedValue({ browserPackages: [], servicePackages: [] });
  await openCalendarFile(FILE);
  expect(open).not.toHaveBeenCalled();
  expect(Alert.alert).toHaveBeenCalledTimes(1);
});
