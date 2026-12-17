// Which PostHog id a phone counts under (src/lib/analytics.ts).
//
// Until December 2026, every launch of a signed-out app started a new id, so
// one phone counted as many people. PostHog is a stand-in here, and nothing
// is sent.

import { renderHook, waitFor } from "@testing-library/react-native";

let mockDistinctId = "anonymous-1";
const mockPostHog = {
  ready: jest.fn(async () => {}),
  getAnonymousId: jest.fn(() => "anonymous-1"),
  getDistinctId: jest.fn(() => mockDistinctId),
  identify: jest.fn((id: string) => void (mockDistinctId = id)),
  reset: jest.fn(() => void (mockDistinctId = "anonymous-1")),
};
jest.mock("posthog-react-native", () => ({ __esModule: true, default: jest.fn(() => mockPostHog) }));

process.env.EXPO_PUBLIC_POSTHOG_KEY = "phc_test";
// eslint-disable-next-line @typescript-eslint/no-require-imports -- the key has to be set before this loads
const { useAnalyticsAccount } = require("@/lib/analytics") as typeof import("@/lib/analytics");

type Props = { userId: string | null; isReady: boolean };

const start = (initialProps: Props) =>
  renderHook(({ userId, isReady }: Props) => useAnalyticsAccount(userId, isReady), { initialProps });

beforeEach(() => {
  mockDistinctId = "anonymous-1";
  jest.clearAllMocks();
});

test("a signed-out phone keeps its id each time the app starts", async () => {
  const app = await start({ userId: null, isReady: false });
  expect(mockPostHog.ready).not.toHaveBeenCalled();
  await app.rerender({ userId: null, isReady: true });
  await waitFor(() => expect(mockPostHog.getDistinctId).toHaveBeenCalled());
  expect(mockPostHog.reset).not.toHaveBeenCalled();
});

test("signing in ties the phone to the account, and signing out starts a new id", async () => {
  const app = await start({ userId: "account-1", isReady: true });
  await waitFor(() => expect(mockPostHog.identify).toHaveBeenCalledWith("account-1"));
  expect(mockPostHog.reset).not.toHaveBeenCalled();
  await app.rerender({ userId: null, isReady: true });
  await waitFor(() => expect(mockPostHog.reset).toHaveBeenCalledTimes(1));
});

test("a phone whose sign-in ended while the app was closed starts a new id", async () => {
  mockDistinctId = "account-1";
  await start({ userId: null, isReady: true });
  await waitFor(() => expect(mockPostHog.reset).toHaveBeenCalledTimes(1));
});
