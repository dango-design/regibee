// Every request says which time zone the phone is in, so an event today where
// the phone is isn't over by the server's clock (src/lib/viewer-today.ts).

import { loadPage } from "@/lib/api";
import { deviceTimeZone } from "@/lib/format";

test("requests carry the phone's time zone", async () => {
  const fetchMock = jest.fn(async () => new Response(JSON.stringify({ data: {} })));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  // A loader a signed-out phone may call.
  await loadPage("publicList", "list-abc").catch(() => {});
  const calls = fetchMock.mock.calls as unknown as [string, { headers: Record<string, string> }][];
  expect(calls).toHaveLength(1);
  expect(deviceTimeZone()).not.toBe("");
  expect(calls[0][1].headers["X-Time-Zone"]).toBe(deviceTimeZone());
});
