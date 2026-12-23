// Which screen the app opens on. Each test starts the whole app: the real
// root layout (src/app/_layout.tsx) with every real screen, through Expo
// Router. Only the phone and the network are stand-ins (setup.tsx, and
// answer() below).
//
// In December 2026 a signed-out phone opened on the website's home page, with
// no way to sign in. When Expo Router can't show a screen, it picks another
// by itself, and it had picked "web". Types, lint and bundling all passed.

import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import * as Notifications from "expo-notifications";
import Storage from "expo-sqlite/kv-store";
import * as WebBrowser from "expo-web-browser";
import { Linking, Platform } from "react-native";

import type { DashboardData } from "@shared/dashboard-page-types";

import { rememberReturn } from "@/lib/account-return";
import { signIn, signOut } from "@/lib/auth";
import { queryClient } from "@/lib/query";

const SIGN_IN = ["sign-in"];
const HOME = ["(tabs)", "(home)"];

/** Each page the app asked the website for, as "publicList some-list". */
let asked: string[] = [];
/** The same pages, with everything the app sent along. */
let askedWith: unknown[][] = [];

const dashboard: DashboardData = {
  owned: [],
  shared: [],
  giftsThisWeek: 0,
  followRequestCount: 0,
  showProfilePrompt: false,
  upcomingEvents: [
    {
      id: "event-1",
      slug: "garden-party",
      title: "Garden party",
      eventType: "other",
      eventDate: "2030-06-15",
      time: null,
      role: "host",
      summary: null,
    },
  ],
  today: "2030-06-01",
};

/** Answers the app's requests, so nothing leaves this computer. */
async function answer(input: RequestInfo | URL, init?: RequestInit) {
  const url = String(input);
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
  if (url === "http://site.test/api/app/data") {
    const { loader, args } = JSON.parse(String(init?.body)) as { loader: string; args: unknown[] };
    asked.push([loader, args[0]].filter(Boolean).join(" "));
    askedWith.push([loader, ...args]);
    // Null is "not found".
    return json({ data: loader === "dashboard" ? dashboard : null });
  }
  // Signing in with an email and password.
  if (url.startsWith("http://supabase.test/auth/v1/token")) return json(newSession());
  // Supabase: no Google or Apple sign-in, and no rows.
  if (url.startsWith("http://supabase.test/")) return json({});
  throw new Error(`The test has no answer for ${url}`);
}

/** A session, as Supabase sends it when someone signs in. */
function newSession() {
  const lasts = 60 * 60 * 24;
  return {
    access_token: "test-token",
    refresh_token: "test-refresh",
    token_type: "bearer",
    expires_in: lasts,
    expires_at: Math.floor(Date.now() / 1000) + lasts,
    user: {
      id: "test-user",
      email: "someone@example.com",
      aud: "authenticated",
      app_metadata: {},
      user_metadata: {},
      // Newer than every update in What's new, so that screen doesn't open over Home.
      created_at: "2100-01-01T00:00:00Z",
    },
  };
}

/** Saves a session on the phone, as the app does after someone signs in. */
async function saveSession() {
  await Storage.setItem("sb-supabase-auth-token", JSON.stringify(newSession()));
}

/** Starts the app, from its icon or from a link. */
async function openApp(initialUrl = "/") {
  await renderRouter("./src/app", { initialUrl });
}

// The first test also compiles the whole app, which takes a while on GitHub.
jest.setTimeout(120_000);

beforeEach(async () => {
  asked = [];
  askedWith = [];
  globalThis.fetch = jest.fn(answer);
  queryClient.clear();
  await Storage.clear();
});

test("signed out, the app opens on sign-in", async () => {
  await openApp();
  expect(await screen.findByRole("button", { name: "Sign in" })).toBeOnTheScreen();
  expect(screen).toHaveSegments(SIGN_IN);
});

test("signed in, the app opens on Home", async () => {
  await saveSession();
  await openApp();
  expect((await screen.findAllByText("Garden party")).length).toBeGreaterThan(0);
  expect(screen).toHaveSegments(HOME);
});

/**
 * The website refuses the phone's token, as it does after the account signed
 * out everywhere from another device. Supabase answers whether the session
 * still exists: `ended` or not.
 */
function refuseToken(ended: boolean) {
  const checks: string[] = [];
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith("http://site.test/api/app/")) {
      return new Response(JSON.stringify({ error: "Sign in first." }), { status: 401 });
    }
    if (url === "http://supabase.test/auth/v1/user") {
      checks.push(new Headers(init?.headers).get("Authorization") ?? "");
      return ended
        ? new Response(JSON.stringify({ code: 403, error_code: "session_not_found", msg: "Session not found" }), { status: 403 })
        : new Response(JSON.stringify({ id: "test-user", aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2100-01-01T00:00:00Z" }), { status: 200 });
    }
    if (url.startsWith("http://supabase.test/auth/v1/logout")) {
      return new Response(JSON.stringify({ code: 403, error_code: "session_not_found", msg: "Session not found" }), { status: 403 });
    }
    return answer(input, init);
  }) as typeof fetch;
  return checks;
}

test("a session ended on another device signs the phone out", async () => {
  const checks = refuseToken(true);
  await saveSession();
  await openApp();
  expect(await screen.findByRole("button", { name: "Sign in" }, { timeout: 10_000 })).toBeOnTheScreen();
  expect(screen).toHaveSegments(SIGN_IN);
  expect(await Storage.getItem("sb-supabase-auth-token")).toBeNull();
  // Home's requests were refused together, and Supabase was asked once.
  expect(checks).toEqual(["Bearer test-token"]);
});

test("a refused token with a live session leaves the phone signed in", async () => {
  refuseToken(false);
  await saveSession();
  await openApp();
  // Each tab that loaded says so: the screen people saw in December 2026.
  expect((await screen.findAllByText("Sign in first.", {}, { timeout: 10_000 })).length).toBeGreaterThan(0);
  expect(screen).toHaveSegments(HOME);
  expect(await Storage.getItem("sb-supabase-auth-token")).not.toBeNull();
});

test("a tapped notification opens the guest's own invitation", async () => {
  const tap = {
    actionIdentifier: "default",
    notification: { request: { content: { data: { path: "/", opens: "/e/some-event?mine=1" } } } },
  } as unknown as Notifications.NotificationResponse;
  jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue(tap);
  try {
    await saveSession();
    await openApp();
    await waitFor(() => expect(askedWith).toContainEqual(["invitationPage", "some-event", null, true]));
    expect(screen).toHaveSegments(["e", "[slug]"]);
  } finally {
    jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue(null);
  }
});

test("the demo opens Home, and leaving it goes back to sign-in", async () => {
  await openApp();
  await fireEvent.press(await screen.findByText("Look around first"));
  expect((await screen.findAllByText("Remi & Max's Baby Registry")).length).toBeGreaterThan(0);
  expect(screen).toHaveSegments(HOME);

  await fireEvent.press(screen.getByRole("button", { name: /^Account/ }));
  await fireEvent.press(await screen.findByText("Leave the demo"));
  expect(await screen.findByRole("button", { name: "Sign in" })).toBeOnTheScreen();
  expect(screen).toHaveSegments(SIGN_IN);
});

describe("signed out, a link opens its own page", () => {
  // The link, its screen, and the page that screen asks the website for.
  test.each([
    ["/r/some-list", ["r", "[slug]"], "publicList some-list"],
    ["/e/some-event", ["e", "[slug]"], "invitationPage some-event"],
    ["/u/someone", ["u", "[profile]"], "profilePage someone"],
    ["/group-gift/some-token", ["group-gift", "[token]"], "groupGiftPage some-token"],
    ["/invite/some-token", ["invite", "[token]"], "managerInvite some-token"],
    ["/host-invite/some-token", ["host-invite", "[token]"], "hostInvite some-token"],
    ["/follow-invite/some-token", ["follow-invite", "[token]"], "followInvite some-token"],
    ["/list-request/some-token", ["list-request", "[token]"], "listRequest some-token"],
    ["/address-request/some-id", ["address-request", "[id]"], "addressRequest some-id"],
  ])("%s", async (link, segments, page) => {
    await openApp(link);
    await waitFor(() => expect(asked).toContain(page));
    expect(screen).toHaveSegments(segments);
  });

  test("/web?path=/privacy", async () => {
    await openApp("/web?path=/privacy");
    expect(await screen.findByText("http://site.test/api/app/open?next=%2Fprivacy")).toBeOnTheScreen();
    expect(screen).toHaveSegments(["web"]);
  });
});

// Tapping a link in a text message can start the app. Until December 2026 the
// page it opened was then the only screen: no tabs, no back arrow, and
// Android's back button closed the app.
describe("back from a link that started the app", () => {
  const goBack = () => act(() => router.back());

  describe.each([
    ["an invitation", "/e/some-event", ["e", "[slug]"], "invitationPage some-event"],
    ["a list", "/r/some-list", ["r", "[slug]"], "publicList some-list"],
    ["a website page", "/web?path=/privacy", ["web"], null],
  ])("%s", (_name, link, segments, page) => {
    test("signed in, goes to Home", async () => {
      await saveSession();
      await openApp(link);
      if (page) await waitFor(() => expect(asked).toContain(page));
      expect(screen).toHaveSegments(segments);
      expect(router.canGoBack()).toBe(true);

      await goBack();
      await waitFor(() => expect(screen).toHaveSegments(HOME));
      expect((await screen.findAllByText("Garden party")).length).toBeGreaterThan(0);
      expect(router.canGoBack()).toBe(false);
    });

    test("signed out, goes to sign-in", async () => {
      await openApp(link);
      if (page) await waitFor(() => expect(asked).toContain(page));
      expect(screen).toHaveSegments(segments);
      expect(router.canGoBack()).toBe(true);

      await goBack();
      expect(await screen.findByRole("button", { name: "Sign in" })).toBeOnTheScreen();
      expect(screen).toHaveSegments(SIGN_IN);
      expect(router.canGoBack()).toBe(false);
      // Home is only for accounts, so nothing asked for it.
      expect(asked).not.toContain("dashboard");
    });
  });

  /** Signs in the way the sign-in screen's button does. */
  const signInHere = () => act(() => signIn("someone@example.com", "a-password"));

  // Some buttons save the page to come back to, and some don't, such as Make a
  // free wishlist on an invitation.
  test.each([
    ["/sign-in", true],
    ["/sign-up", true],
    ["/sign-up", false],
  ] as const)("a guest who uses %s from the page comes back to it, with Home under it (page saved: %s)", async (screenPath, saved) => {
    await openApp("/e/some-event");
    await waitFor(() => expect(asked).toContain("invitationPage some-event"));
    if (saved) rememberReturn("/e/some-event");
    await act(() => router.push(screenPath));
    expect(screen).toHaveSegments([screenPath.slice(1)]);
    await signInHere();
    await waitFor(() => expect(screen).toHaveSegments(["e", "[slug]"]));
    // The saved page has been used, and didn't open a second time.
    await waitFor(async () => expect(await Storage.getItem("regibee.account-return")).toBeNull());

    await goBack();
    await waitFor(() => expect(screen).toHaveSegments(HOME));
    expect(router.canGoBack()).toBe(false);
  });

  test("signing in from sign-in itself leaves only Home", async () => {
    await openApp();
    await screen.findByRole("button", { name: "Sign in" });
    await signInHere();
    await waitFor(() => expect(screen).toHaveSegments(HOME));
    expect(router.canGoBack()).toBe(false);
  });

  test("signing out goes to sign-in, with nothing under or over it", async () => {
    await saveSession();
    await openApp("/e/some-event");
    await act(() => router.push("/account"));
    expect(screen).toHaveSegments(["account"]);
    await act(() => signOut());
    await waitFor(() => expect(screen).toHaveSegments(SIGN_IN));
    expect(router.canGoBack()).toBe(false);
  });

  test("a session that ends while a guest page shows leaves the page there, over sign-in", async () => {
    await saveSession();
    await openApp("/e/some-event");
    await waitFor(() => expect(asked).toContain("invitationPage some-event"));
    await act(() => signOut());
    expect(screen).toHaveSegments(["e", "[slug]"]);
    await goBack();
    await waitFor(() => expect(screen).toHaveSegments(SIGN_IN));
    expect(router.canGoBack()).toBe(false);
  });
});

describe("an event's calendar file opens outside the app", () => {
  // Where Android sends the calendar link in an event email (+native-intent.ts).
  const link = `/web?path=${encodeURIComponent("/e/some-event/calendar?g=some-token")}`;
  const file = "http://site.test/e/some-event/calendar?g=some-token";
  let openURL: jest.SpyInstance;
  let openBrowser: jest.SpyInstance;

  beforeEach(() => {
    // React Native's stand-in for Linking keeps its calls from one test to the next.
    jest.clearAllMocks();
    openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    openBrowser = jest.spyOn(WebBrowser, "openBrowserAsync").mockResolvedValue({ type: WebBrowser.WebBrowserResultType.OPENED });
    jest
      .spyOn(WebBrowser, "getCustomTabsSupportingBrowsersAsync")
      .mockResolvedValue({ preferredBrowserPackage: "their.browser", browserPackages: ["their.browser"], servicePackages: [] });
  });
  afterEach(() => jest.restoreAllMocks());

  // Safari on iPhone. On Android, a browser named by the app (calendar-file.test.ts).
  async function expectOpenedOnce() {
    if (Platform.OS === "ios") {
      await waitFor(() => expect(openURL.mock.calls).toEqual([[file]]));
      expect(openBrowser).not.toHaveBeenCalled();
    } else {
      await waitFor(() => expect(openBrowser.mock.calls).toEqual([[file, { browserPackage: "their.browser" }]]));
      expect(openURL).not.toHaveBeenCalled();
    }
  }

  test("signed in, over Home", async () => {
    await saveSession();
    await openApp(link);
    await waitFor(() => expect(screen).toHaveSegments(HOME));
    await expectOpenedOnce();
  });

  test("signed out, over sign-in", async () => {
    await openApp(link);
    expect(await screen.findByRole("button", { name: "Sign in" })).toBeOnTheScreen();
    await expectOpenedOnce();
  });
});
