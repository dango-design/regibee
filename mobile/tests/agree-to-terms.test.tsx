// Where the app asks people to agree to the terms of use, and that the links
// open them. Google Play asks for this before anyone posts something. Each
// test starts the whole app, as in launch.test.tsx.

import { fireEvent, renderRouter, screen } from "expo-router/testing-library";
import Storage from "expo-sqlite/kv-store";
import * as WebBrowser from "expo-web-browser";

import { queryClient } from "@/lib/query";

/** The sign-in providers turned on in Supabase, for one test. */
let external: Record<string, boolean> = {};

const openBrowser = jest.spyOn(WebBrowser, "openBrowserAsync");

// The first test also compiles the whole app, which takes a while on GitHub.
jest.setTimeout(120_000);

beforeEach(async () => {
  external = {};
  openBrowser.mockReset().mockResolvedValue({ type: WebBrowser.WebBrowserResultType.OPENED });
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const answer = url.endsWith("/auth/v1/settings") ? { external } : url.startsWith("http://site.test/") ? { data: null } : {};
    return new Response(JSON.stringify(answer), { status: 200 });
  });
  queryClient.clear();
  await Storage.clear();
});

test("sign-up asks for it, and its links open the terms and the privacy policy", async () => {
  await renderRouter("./src/app", { initialUrl: "/sign-up" });
  expect(await screen.findByText("By creating an account, you agree to our terms of use. View our privacy policy.")).toBeOnTheScreen();

  await fireEvent.press(screen.getByText("terms of use"));
  expect(openBrowser).toHaveBeenLastCalledWith("http://site.test/terms");
  await fireEvent.press(screen.getByText("privacy policy"));
  expect(openBrowser).toHaveBeenLastCalledWith("http://site.test/privacy");
});

test.each(["/sign-in", "/sign-up"])("%s asks for it under Google and Apple, which can make an account", async (initialUrl) => {
  external = { google: true };
  await renderRouter("./src/app", { initialUrl });
  expect(await screen.findByText("By continuing, you agree to our terms of use. View our privacy policy.")).toBeOnTheScreen();
});

test("sign-in with only an email form leaves it out", async () => {
  await renderRouter("./src/app", { initialUrl: "/sign-in" });
  expect(await screen.findByRole("button", { name: "Sign in" })).toBeOnTheScreen();
  expect(screen.queryByText(/you agree to our/)).toBeNull();
});

test("the Account screen opens the terms", async () => {
  await renderRouter("./src/app", { initialUrl: "/" });
  await fireEvent.press(await screen.findByText("Look around first"));
  await fireEvent.press(await screen.findByRole("button", { name: /^Account/ }));
  await fireEvent.press(await screen.findByText("Terms of use"));
  expect(openBrowser).toHaveBeenLastCalledWith("http://site.test/terms");
});
