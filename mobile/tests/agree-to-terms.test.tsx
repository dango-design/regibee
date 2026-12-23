// Where the app asks people to agree to the terms of use, and that the links
// open them. Google Play asks for this before anyone posts something. Each
// test starts the whole app, as in launch.test.tsx.

import type { InvitationPageData } from "@shared/invitation-page-types";
import type { PublicListPageData } from "@shared/public-list-page-types";

import { fireEvent, renderRouter, screen, within } from "expo-router/testing-library";
import Storage from "expo-sqlite/kv-store";
import * as WebBrowser from "expo-web-browser";

import { queryClient } from "@/lib/query";

/** The sign-in providers turned on in Supabase, for one test. */
let external: Record<string, boolean> = {};
/** What the website answers for each page loader, for one test. Any other is "not found". */
let pages: Record<string, unknown> = {};

/** An invitation on a guest's own link, before they answer, with one comment on it. */
const invitation = {
  slug: "garden-party",
  event: { title: "Garden party", event_type: "other", event_date: "2030-06-15", time_zone: "America/Los_Angeles" },
  registries: [],
  exchange: null,
  wishLists: null,
  guestToken: "token-ann",
  staleToken: false,
  calendar: null,
  signup: null,
  addressHidden: false,
  updates: [],
  santa: null,
  rsvp: {
    guest: { name: "Ann", email: "ann@example.com", status: "pending", partySize: 1, note: null },
    openRsvp: true,
    publicMessage: true,
    maxPartySize: 2,
    askKids: false,
    exchange: null,
    wishlist: null,
    passed: false,
    signup: null,
    mealTrain: false,
    questions: [],
  },
  groupGifts: [],
  guestList: null,
  comments: {
    comments: [{ id: "c1", name: "Ben", body: "See you there!", created_at: null, fromHost: false, mine: false }],
    canPost: true,
    canModerate: false,
    canReact: true,
    canReply: true,
  },
} as unknown as InvitationPageData;

/** Someone's wishlist, with nothing on it yet. */
const list = {
  registry: { id: "list-1", slug: "mayas-list", title: "Maya's list", description: null, photo_url: null, event_date: null, honoree_names: "Maya", parent_names: null, registry_type: "wishlist" },
  owner: null,
  ownerRelation: null,
  signedIn: false,
  viewerManages: false,
  parentName: "Maya",
  giftProfileName: "Maya",
  selfPurchasedLabel: "Already bought",
  coverFlavor: "",
  giftProfile: null,
  showBirthday: false,
  hideReservations: false,
  hiddenByExchange: false,
  categories: [],
  items: [],
  cashFunds: [],
  paymentMethods: null,
  shippingAddress: null,
  linkedStores: [],
  showStoreRegistries: false,
  myGifts: {},
  myItemGifts: {},
  reservedCounts: {},
  coverCounts: {},
  fellowGuests: null,
  listEvents: [],
  santaFor: null,
} as unknown as PublicListPageData;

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
      user: { id: "test-user", email: "ann@example.com", aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2100-01-01T00:00:00Z" },
    }),
  );
}

const openBrowser = jest.spyOn(WebBrowser, "openBrowserAsync");

// The first test also compiles the whole app, which takes a while on GitHub.
jest.setTimeout(120_000);

beforeEach(async () => {
  external = {};
  pages = {};
  openBrowser.mockReset().mockResolvedValue({ type: WebBrowser.WebBrowserResultType.OPENED });
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const page = url === "http://site.test/api/app/data" ? pages[JSON.parse(String(init?.body)).loader] : null;
    const answer = url.endsWith("/auth/v1/settings") ? { external } : url.startsWith("http://site.test/") ? { data: page ?? null } : {};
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

const COMMENTING = "By commenting, you agree to our terms of use. View our privacy policy.";
const SENDING = "By sending this, you agree to our terms of use. View our privacy policy.";

test("an invitation asks a signed-out guest for it, by the RSVP, the comment box and a reply", async () => {
  pages = { invitationPage: invitation };
  await renderRouter("./src/app", { initialUrl: "/e/garden-party?g=token-ann" });
  expect(await screen.findByText(SENDING)).toBeOnTheScreen();
  expect(screen.getAllByText(COMMENTING)).toHaveLength(1);

  await fireEvent.press(screen.getByRole("button", { name: "Reply to Ben" }));
  expect(await screen.findAllByText(COMMENTING)).toHaveLength(2);

  await fireEvent.press(within(screen.getByText(SENDING)).getByText("terms of use"));
  expect(openBrowser).toHaveBeenLastCalledWith("http://site.test/terms");
});

test("an invitation leaves it out for someone signed in, who agreed when they made their account", async () => {
  await saveSession();
  pages = { invitationPage: invitation };
  await renderRouter("./src/app", { initialUrl: "/e/garden-party?g=token-ann" });
  expect(await screen.findByLabelText("Write a comment")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: /^Send RSVP/ })).toBeOnTheScreen();
  expect(screen.queryByText(/you agree to our/)).toBeNull();
});

test("a list asks a signed-out guest for it when they suggest an item", async () => {
  pages = { publicList: list };
  await renderRouter("./src/app", { initialUrl: "/r/mayas-list" });
  await fireEvent.press(await screen.findByRole("button", { name: "Suggest an item" }));
  expect(await screen.findByText(SENDING)).toBeOnTheScreen();
});

test("the Account screen opens the terms", async () => {
  await renderRouter("./src/app", { initialUrl: "/" });
  await fireEvent.press(await screen.findByText("Look around first"));
  await fireEvent.press(await screen.findByRole("button", { name: /^Account/ }));
  await fireEvent.press(await screen.findByText("Terms of use"));
  expect(openBrowser).toHaveBeenLastCalledWith("http://site.test/terms");
});
