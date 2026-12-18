// "Edit design" on an event opens the invitation designer alone, with no form
// behind it, and closing it goes back to the screen it was opened from. Like
// launch.test.tsx, this starts the whole app with a stand-in phone and network.

import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import Storage from "expo-sqlite/kv-store";
import { Alert, DeviceEventEmitter, Platform } from "react-native";

import { queryClient } from "@/lib/query";

const HOME = ["(tabs)", "(home)"];
const EDIT_DESIGN = { pathname: "/event-form", params: { eventId: "event-1", part: "invitation" } } as const;

/** The empty message box on the Words tab. */
const MESSAGE = /^Parking, dress code/;

const dashboard = {
  owned: [],
  shared: [],
  giftsThisWeek: 0,
  followRequestCount: 0,
  showProfilePrompt: false,
  upcomingEvents: [],
  today: "2030-06-01",
};

const eventsTab = { upcoming: [], past: [], invited: [], invitedPast: [], linked: [], groups: [], today: "2030-06-01" };
const followingTab = { people: [], registries: [], shared: [], birthdays: [], today: "2030-06-01" };

/** What the website has saved for the event. */
let saved: { title: string; message: string };
/** Each change the app sent, by action, with its form fields. */
let actions: { action: string; fields: Record<string, string> }[] = [];
/** Set to make the next save fail with these words. */
let refuse: string | null = null;

async function answer(input: RequestInfo | URL, init?: RequestInit) {
  const url = String(input);
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
  const body = () => JSON.parse(String(init?.body));
  if (url === "http://site.test/api/app/data") {
    const { loader } = body() as { loader: string };
    if (loader === "dashboard") return json({ data: dashboard });
    if (loader === "eventForm") {
      const event = { id: "event-1", slug: "garden-party", event_type: "other", event_date: "2030-06-15", ...saved };
      return json({ data: { registries: [], linkedRegistries: [], exchange: null, event } });
    }
    // The tabs reload after each change, and Done waits for them.
    if (loader === "eventsTab") return json({ data: eventsTab });
    if (loader === "followingTab") return json({ data: followingTab });
    return json({ data: null });
  }
  if (url === "http://site.test/api/app/action") {
    const { action, args } = body() as { action: string; args: { $form?: Record<string, string> }[] };
    const fields = args[1]?.$form ?? {};
    if (refuse) return json({ result: { error: refuse } });
    actions.push({ action, fields });
    if (action === "events.updateEvent") saved = { title: fields.title, message: fields.message };
    return json({ result: {} });
  }
  if (url.startsWith("http://supabase.test/")) return json({});
  throw new Error(`The test has no answer for ${url}`);
}

async function openDesigner() {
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
        created_at: "2100-01-01T00:00:00Z",
      },
    }),
  );
  await renderRouter("./src/app", { initialUrl: "/" });
  await waitFor(() => expect(screen).toHaveSegments(HOME));
  await act(async () => router.push(EDIT_DESIGN));
  await screen.findByRole("button", { name: "Done" });
}

/** Changes the message on the designer's Words tab. */
async function writeMessage(text: string) {
  await fireEvent.press(screen.getByRole("tab", { name: "Words" }));
  await fireEvent.changeText(await screen.findByPlaceholderText(MESSAGE), text);
}

// The first test also compiles the whole app, which takes a while on GitHub.
jest.setTimeout(120_000);

beforeEach(async () => {
  saved = { title: "Garden party", message: "Bring a hat" };
  actions = [];
  refuse = null;
  globalThis.fetch = jest.fn(answer);
  jest.spyOn(Alert, "alert").mockClear();
  queryClient.clear();
  await Storage.clear();
});

test("it opens with no form behind it, and Done with no changes goes back", async () => {
  await openDesigner();
  expect(screen.queryByText("Design invitation")).toBeNull();
  expect(screen.queryByText("Save")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Done" }));
  await waitFor(() => expect(screen).toHaveSegments(HOME));
  expect(actions).toEqual([]);
});

test("Done saves and goes back without asking", async () => {
  await openDesigner();
  await writeMessage("Bring an umbrella");
  await fireEvent.press(screen.getByRole("button", { name: "Done" }));
  await waitFor(() => expect(screen).toHaveSegments(HOME));
  expect(actions.map((a) => a.action)).toEqual(["events.updateEvent"]);
  expect(saved.message).toBe("Bring an umbrella");
  expect(Alert.alert).not.toHaveBeenCalled();
});

(Platform.OS === "android" ? test : test.skip)("Android's back saves too, like Done", async () => {
  await openDesigner();
  await writeMessage("Bring an umbrella");
  await act(async () => DeviceEventEmitter.emit("hardwareBackPress"));
  await waitFor(() => expect(screen).toHaveSegments(HOME));
  expect(saved.message).toBe("Bring an umbrella");
  expect(Alert.alert).not.toHaveBeenCalled();
});

test("a save that fails says why and stays open", async () => {
  await openDesigner();
  await writeMessage("Bring an umbrella");
  refuse = "That didn't save.";
  await fireEvent.press(screen.getByRole("button", { name: "Done" }));
  expect(await screen.findByText("That didn't save.")).toBeOnTheScreen();
  expect(screen).toHaveSegments(["event-form"]);
});

test("the X asks once, then goes back and saves nothing", async () => {
  await openDesigner();
  await writeMessage("Bring an umbrella");
  await fireEvent.press(screen.getByRole("button", { name: "Close without saving" }));
  await fireEvent.press(await screen.findByText("Leave"));
  await waitFor(() => expect(screen).toHaveSegments(HOME));
  expect(actions).toEqual([]);
  expect(Alert.alert).not.toHaveBeenCalled();
});

test("it starts from what's saved now, not from the phone's older copy", async () => {
  await openDesigner();
  await fireEvent.press(screen.getByRole("button", { name: "Done" }));
  await waitFor(() => expect(screen).toHaveSegments(HOME));
  // Another host changes the message in the meantime.
  saved = { ...saved, message: "Moved indoors" };
  await act(async () => router.push(EDIT_DESIGN));
  await screen.findByRole("button", { name: "Done" });
  await fireEvent.press(screen.getByRole("tab", { name: "Words" }));
  expect((await screen.findByPlaceholderText(MESSAGE)).props.value).toBe("Moved indoors");
});
