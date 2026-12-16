import assert from "node:assert/strict";
import { test } from "node:test";
import { mainTestsAlert, startMainTests } from "./main-tests.ts";

test("asks GitHub to run the end-to-end tests on main", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const problem = await startMainTests("a-token", async (url, init) => {
    calls.push({ url: String(url), init: init! });
    return new Response(null, { status: 204 });
  });
  assert.equal(problem, null);
  assert.equal(calls.length, 1);
  assert.equal(
    calls[0].url,
    "https://api.github.com/repos/dango-design/regibee/actions/workflows/e2e.yml/dispatches",
  );
  assert.equal(calls[0].init.method, "POST");
  assert.equal(new Headers(calls[0].init.headers).get("authorization"), "Bearer a-token");
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { ref: "main" });
});

test("says what went wrong, without the token", async () => {
  const refused = await startMainTests("a-token", async () => new Response("{}", { status: 401 }));
  assert.equal(refused, "GitHub answered 401");
  const offline = await startMainTests("a-token", async () => {
    throw new Error("a-token");
  });
  assert.equal(offline, "GitHub couldn't be reached");
  assert.match(mainTestsAlert(refused!).html, /GitHub answered 401/);
});
