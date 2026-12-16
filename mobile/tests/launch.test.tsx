// Which screen the app opens on. Each test starts the whole app: the real
// root layout (src/app/_layout.tsx) with every real screen, through Expo
// Router. Only the phone and the network are stand-ins (setup.tsx, and
// answer() below).
//
// In December 2026 a signed-out phone opened on the website's home page, with
// no way to sign in. When Expo Router can't show a screen, it picks another
// by itself, and it had picked "web". Types, lint and bundling all passed.

import { fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import Storage from "expo-sqlite/kv-store";

import type { DashboardData } from "@shared/dashboard-page-types";

import { queryClient } from "@/lib/query";

const SIGN_IN = ["sign-in"];
const HOME = ["(tabs)", "(home)"];

/** Each page the app asked the website for, as "publicList some-list". */
let asked: string[] = [];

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
    // Null is "not found".
    return json({ data: loader === "dashboard" ? dashboard : null });
  }
  // Supabase: no Google or Apple sign-in, and no rows.
  if (url.startsWith("http://supabase.test/")) return json({});
  throw new Error(`The test has no answer for ${url}`);
}

/** Saves a session on the phone, as the app does after someone signs in. */
async function saveSession() {
  const lasts = 60 * 60 * 24;
  await Storage.setItem(
    "sb-supabase-auth-token",
    JSON.stringify({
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
    }),
  );
}

/** Starts the app, from its icon or from a link. */
async function openApp(initialUrl = "/") {
  await renderRouter("./src/app", { initialUrl });
}

// The first test also compiles the whole app, which takes a while on GitHub.
jest.setTimeout(120_000);

beforeEach(async () => {
  asked = [];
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
