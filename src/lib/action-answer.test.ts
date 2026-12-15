import { test } from "node:test";
import assert from "node:assert/strict";
import { getRedirectError } from "next/dist/client/components/redirect.js";
import { RedirectType } from "next/dist/client/components/redirect-error.js";
import { UnrecognizedActionError } from "next/dist/client/components/unrecognized-action-error.js";
import { MAY_HAVE_SAVED, SITE_UPDATED, SITE_UPDATED_COPY, TRY_AGAIN, answerFrom } from "./action-answer.ts";

// The redirect and the unknown action are Next.js's own errors, so these fail
// if an update to Next.js changes what it throws.

type Saved = { error: string } | { success: true; id: string };

test("passes on what the action answered", async () => {
  assert.deepEqual(await answerFrom(Promise.resolve<Saved>({ success: true, id: "a" })), { success: true, id: "a" });
  assert.deepEqual(await answerFrom(Promise.resolve<Saved>({ error: "Add a name." })), { error: "Add a name." });
  assert.equal(await answerFrom(Promise.resolve(undefined)), undefined);
});

test("a dropped connection becomes an error to show", async () => {
  const dropped = () => Promise.reject<Saved>(new TypeError("Failed to fetch"));
  assert.deepEqual(await answerFrom(dropped()), { error: TRY_AGAIN });
  assert.deepEqual(await answerFrom(dropped(), MAY_HAVE_SAVED), { error: MAY_HAVE_SAVED });
});

test("an action the server no longer knows says to reload, not to check", async () => {
  const unknown = () => Promise.reject<Saved>(new UnrecognizedActionError('Server Action "x" was not found on the server.'));
  assert.deepEqual(await answerFrom(unknown(), MAY_HAVE_SAVED), { error: SITE_UPDATED });
  assert.deepEqual(await answerFrom(unknown(), MAY_HAVE_SAVED, SITE_UPDATED_COPY), { error: SITE_UPDATED_COPY });
});

test("a redirect still reaches Next.js", async () => {
  const redirect = getRedirectError("/dashboard", RedirectType.push);
  await assert.rejects(answerFrom(Promise.reject<Saved>(redirect)), (thrown) => thrown === redirect);
});
