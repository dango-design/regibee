// What a new account is counted as having come from (src/lib/signup-source.ts).

import { currentSignupSource, setSignupSource } from "@/lib/signup-source";
import { rememberReturn } from "@/lib/account-return";
import { loadPage } from "@/lib/api";

const fetchMock = jest.fn(async () => new Response(JSON.stringify({ data: {} })));

beforeEach(() => {
  setSignupSource("direct");
  fetchMock.mockClear();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

test("the page that sends someone to sign up is the source, without its slug", () => {
  expect(currentSignupSource()).toBe("direct");
  rememberReturn("/e/party-abc?g=tok_1");
  expect(currentSignupSource()).toBe("invitation");
});

test("the offer of an account names itself, though it leads to the New page", () => {
  rememberReturn("/dashboard/new?first=events", "offer_rsvp");
  expect(currentSignupSource()).toBe("offer_rsvp");
});

test("requests carry the source, for accounts made with Google or Apple", async () => {
  rememberReturn("/r/list-abc");
  // A loader a signed-out phone may call.
  await loadPage("publicList", "list-abc").catch(() => {});
  const calls = fetchMock.mock.calls as unknown as [string, { headers: Record<string, string> }][];
  expect(calls).toHaveLength(1);
  expect(calls[0][1].headers["X-Signup-Source"]).toBe("list");
});
