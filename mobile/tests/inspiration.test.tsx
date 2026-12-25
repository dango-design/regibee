// Saved → Inspiration, in the whole app (as in launch.test.tsx): a shared reel
// is saved without asking anything, and a product still opens the add form.
// The phone, the network and what was shared are stand-ins.

import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import Storage from "expo-sqlite/kv-store";

import type { DashboardData } from "@shared/dashboard-page-types";
import type { Inspiration } from "@shared/inspiration";

import { queryClient } from "@/lib/query";

const mockReset = jest.fn();
let mockText = "";
jest.mock("expo-share-intent", () => {
  const shareIntents = new Map<string, object>();
  return {
    ShareIntentProvider: ({ children }: { children: React.ReactNode }) => children,
    useShareIntentContext: () => {
      if (!shareIntents.has(mockText)) shareIntents.set(mockText, { text: mockText, webUrl: null, meta: {} });
      return {
        shareIntent: shareIntents.get(mockText),
        hasShareIntent: Boolean(mockText),
        resetShareIntent: mockReset,
        error: null,
      };
    },
  };
});

const REEL = "https://www.instagram.com/reel/abc123/";
const saved: Inspiration = { id: "save-1", url: REEL, title: null, note: "Cozy corner", createdAt: "2026-12-25T12:00:00Z" };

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

let sent: { action: string; args: unknown[] }[] = [];
let failSaves = false;

/** Answers the app's requests, so nothing leaves this computer. */
async function answer(input: RequestInfo | URL, init?: RequestInit) {
  const url = String(input);
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
  if (url === "http://site.test/api/app/data") {
    const { loader } = JSON.parse(String(init?.body)) as { loader: string };
    return json({ data: loader === "inspirations" ? [saved] : loader === "dashboard" ? dashboard : null });
  }
  if (url === "http://site.test/api/app/action") {
    const call = JSON.parse(String(init?.body)) as { action: string; args: unknown[] };
    sent.push(call);
    if (failSaves) return json({ result: { error: "It wasn't saved. Try again in a moment." } });
    if (call.action === "inspirations.saveInspiration") {
      return json({ result: { success: true, save: { ...saved, note: null }, already: false } });
    }
    return json({ result: { success: true } });
  }
  if (url.startsWith("http://supabase.test/")) return json([]);
  throw new Error(`The test has no answer for ${url}`);
}

/** Starts the app from a link, signed in. */
async function openApp(initialUrl: string) {
  const lasts = 60 * 60 * 24;
  await Storage.setItem(
    "sb-supabase-auth-token",
    JSON.stringify({
      access_token: "test-token",
      refresh_token: "test-refresh",
      token_type: "bearer",
      expires_in: lasts,
      expires_at: Math.floor(Date.now() / 1000) + lasts,
      // Made after every update in What's new, so that screen doesn't open.
      user: {
        id: "test-user",
        email: "someone@example.com",
        aud: "authenticated",
        app_metadata: {},
        user_metadata: {},
        created_at: "2100-01-01T00:00:00Z",
      },
    }),
  );
  await renderRouter("./src/app", { initialUrl });
}

// The first test also compiles the whole app, which takes a while on GitHub.
jest.setTimeout(120_000);

beforeEach(async () => {
  sent = [];
  failSaves = false;
  mockText = "";
  mockReset.mockClear();
  globalThis.fetch = jest.fn(answer) as typeof fetch;
  queryClient.clear();
  await Storage.clear();
});

test("a shared reel is saved right away, and takes a note", async () => {
  mockText = REEL;
  await openApp("/share");
  expect(await screen.findByText("Saved to Inspiration")).toBeOnTheScreen();
  expect(sent).toEqual([{ action: "inspirations.saveInspiration", args: [{ url: REEL, title: "" }] }]);

  await fireEvent.changeText(screen.getByLabelText("Note (optional)"), "The lamp at the end");
  await fireEvent.press(screen.getByRole("button", { name: "Done" }));
  await waitFor(() => expect(mockReset).toHaveBeenCalled());
  expect(sent[1]).toEqual({
    action: "inspirations.updateInspiration",
    args: ["save-1", { title: null, note: "The lamp at the end" }],
  });
});

test("a reel that isn't saved says so, and can be tried again", async () => {
  mockText = REEL;
  failSaves = true;
  await openApp("/share");
  expect(await screen.findByText("It wasn't saved. Try again in a moment.")).toBeOnTheScreen();
  expect(screen.queryByText("Saved to Inspiration")).toBeNull();
  failSaves = false;
  await fireEvent.press(screen.getByRole("button", { name: /try again/i }));
  expect(await screen.findByText("Saved to Inspiration")).toBeOnTheScreen();
});

test("a shared product isn't saved to Inspiration unless it's picked", async () => {
  mockText = "https://shop.example.com/lamp";
  await openApp("/share");
  const choice = await screen.findByRole("button", { name: "Save to Inspiration" });
  expect(sent).toEqual([]);
  await fireEvent.press(choice);
  await waitFor(() => expect(sent[0]?.args).toEqual([{ url: "https://shop.example.com/lamp", title: "" }]));
});

test("Saved shows what was kept, with its note", async () => {
  await openApp("/saved?tab=inspiration");
  expect(await screen.findByText("Instagram post")).toBeOnTheScreen();
  expect(screen.getByText("Cozy corner")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Add to a wishlist: a product from Instagram post" })).toBeOnTheScreen();
  await act(async () => {});
});
