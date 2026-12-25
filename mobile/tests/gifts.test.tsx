// The gift history's screens, in the whole app (as in launch.test.tsx). Only
// the phone and the network are stand-ins (setup.tsx, and answer() below).

import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import Storage from "expo-sqlite/kv-store";

import type { GiftHistory, HistoryGift, HistoryPerson } from "@shared/gift-history";
import { historyEntries } from "@shared/gift-history";
import type { GiftsPageData } from "@shared/gift-history-page-types";

import { queryClient } from "@/lib/query";

const TODAY = "2030-06-01";

const person = (key: string, name: string, household: string | null = null): HistoryPerson => ({
  key,
  id: key,
  name,
  household,
  position: null,
  publicId: null,
  path: null,
  photoUrl: null,
  alsoNames: [],
  isPartner: false,
});

const gift = (id: string, title: string, people: string[]): HistoryGift => ({
  id,
  source: "noted",
  way: "in",
  title,
  note: null,
  occasion: "Christmas",
  year: 2029,
  month: null,
  people,
  ours: "both",
  imageUrl: null,
  giftArt: null,
  list: null,
  eventId: null,
  thanked: false,
  thank: null,
  createdAt: "2029-12-25T12:00:00Z",
});

const history: GiftHistory = {
  people: [person("glinda", "Glinda", "couple"), person("fiyero", "Fiyero", "couple"), person("rose", "Aunt Rose")],
  gifts: [gift("gift-1", "Hand cream", ["glinda", "fiyero"]), gift("gift-2", "Candles", ["rose"])],
  followed: [],
};

const giftsPage: GiftsPageData = { history, birthday: null, roundups: [], today: TODAY };

/** Each action the app sent, with what it sent along. */
let sent: { action: string; args: unknown[] }[] = [];

/** Answers the app's requests, so nothing leaves this computer. */
async function answer(input: RequestInfo | URL, init?: RequestInit) {
  const url = String(input);
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
  if (url === "http://site.test/api/app/data") {
    const { loader, args } = JSON.parse(String(init?.body)) as { loader: string; args: unknown[] };
    if (loader === "giftsPage") return json({ data: giftsPage });
    if (loader === "giftEntry") {
      const entry = historyEntries(history).find((one) => one.key === args[0]);
      return json({ data: entry ? { history, entry, ideas: 0, today: TODAY } : null });
    }
    return json({ data: null });
  }
  if (url === "http://site.test/api/app/action") {
    sent.push(JSON.parse(String(init?.body)));
    return json({ result: { id: "gift-3" } });
  }
  if (url.startsWith("http://supabase.test/")) return json({});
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
  globalThis.fetch = jest.fn(answer) as typeof fetch;
  queryClient.clear();
  await Storage.clear();
});

test("the Friends tab's Gifts view shows a couple as one entry", async () => {
  await openApp("/following?view=gifts");
  expect(await screen.findByText("Glinda & Fiyero")).toBeOnTheScreen();
  expect(screen.getByText("Aunt Rose")).toBeOnTheScreen();
  expect(screen.getByText("Hand cream")).toBeOnTheScreen();
});

test("one line adds a gift, and the form is ready for the next one", async () => {
  await openApp("/gifts/gift");
  const line = await screen.findByLabelText("The gift, in one line");
  await fireEvent.changeText(line, "Dutch oven from Glinda & Fiyero for Christmas 2029");
  await fireEvent.press(screen.getByRole("button", { name: "Save and add another" }));
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0].action).toBe("giftHistory.saveHistoryGift");
  // A new gift has no id to go with it.
  expect(sent[0].args).toHaveLength(1);
  expect(sent[0].args[0]).toMatchObject({
    way: "in",
    title: "Dutch oven",
    occasion: "Christmas",
    year: 2029,
    people: [{ id: "glinda" }, { id: "fiyero" }],
  });
  await waitFor(() => expect(screen.getByLabelText("The gift, in one line")).toHaveProp("value", ""));
  expect(screen).toHaveSegments(["gifts", "gift"]);
});

test("a gift with nobody's name isn't sent", async () => {
  await openApp("/gifts/gift");
  await fireEvent.changeText(await screen.findByLabelText("The gift, in one line"), "Dutch oven");
  await fireEvent.press(screen.getByRole("button", { name: "Save and add another" }));
  expect(await screen.findByText("Say who it was from.")).toBeOnTheScreen();
  await act(async () => {});
  expect(sent).toEqual([]);
});

test("a page for someone who isn't there any more says so", async () => {
  await openApp("/gifts/nobody");
  expect(await screen.findByText("This page is gone")).toBeOnTheScreen();
});
