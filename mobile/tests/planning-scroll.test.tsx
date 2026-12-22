// When the Planning tab asks the event's screen to go back to its top. Using a
// ready-made plan does, since the summary takes the place of the setup. A save
// doesn't, though the event's screen draws again after one.

import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import Storage from "expo-sqlite/kv-store";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { PlanningPanel } from "@/components/event/planning/planning-panel";
import { queryClient } from "@/lib/query";
import { emptyPlan } from "@shared/event-planning";
import type { EventPageData } from "@shared/events-page-types";

// The first test compiles the whole tab, which takes a while on GitHub.
jest.setTimeout(120_000);
// As renderRouter does in the other tests, so no timer outlives the test.
jest.useFakeTimers();

const shower = {
  event: { id: "event-1", slug: "garden-party", title: "Baby shower", event_type: "baby_shower", event_date: "2030-06-15", start_time: "13:00", end_time: "16:00", location_name: null, location_address: null, gift_note: null, cancelled_at: null },
  isOwner: true,
  role: "owner",
  viewerId: "host-1",
  guests: [],
  registries: [],
  hosts: [{ id: "host-1", userId: "host-1", name: "Sam", isOwner: true }],
  signupSheet: null,
  plan: { plan: emptyPlan(), people: {} },
} as unknown as EventPageData;

beforeEach(async () => {
  queryClient.clear();
  globalThis.fetch = jest.fn(async () => new Response(JSON.stringify({ result: {} }), { status: 200 }));
  // Signed in, or the plan can't be saved.
  const lasts = 60 * 60 * 24;
  const session = {
    access_token: "test-token",
    refresh_token: "test-refresh",
    token_type: "bearer",
    expires_in: lasts,
    expires_at: Math.floor(Date.now() / 1000) + lasts,
    user: { id: "host-1", email: "someone@example.com", aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2100-01-01T00:00:00Z" },
  };
  await Storage.setItem("sb-supabase-auth-token", JSON.stringify(session));
});

test("using a ready-made plan goes to the top, and saving it doesn't", async () => {
  const onMove = jest.fn();
  // A new function each time, as the event's screen passes.
  const panel = () => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, right: 0, bottom: 0, left: 0 } }}>
      <QueryClientProvider client={queryClient}>
        <PlanningPanel data={shower} onOpenTab={() => {}} onMove={() => onMove()} />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
  await render(panel());
  expect(onMove).not.toHaveBeenCalled();

  await fireEvent.press(await screen.findByRole("button", { name: "Use this plan" }));
  expect(screen.queryByRole("button", { name: "Use this plan" })).toBeNull();
  expect(onMove).toHaveBeenCalledTimes(1);

  // The plan saves itself a moment later, and the event's screen draws again.
  await screen.findByText("Saved", undefined, { timeout: 10_000 });
  await screen.rerender(panel());
  expect(onMove).toHaveBeenCalledTimes(1);

  await fireEvent.press(screen.getByRole("tab", { name: /^To-dos/ }));
  expect(onMove).toHaveBeenCalledTimes(2);
});
