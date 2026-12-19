// Run with: node --test src/lib/account-password.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { changePassword, passwordChangeError, passwordProblem, recoverySession } from "./account-password.ts";

test("typed passwords are checked before they're sent", () => {
  const typed = { current: "old-password", next: "new-password", confirm: "new-password" };
  assert.equal(passwordProblem(typed), null);
  assert.match(passwordProblem({ ...typed, current: "" })!, /current password/);
  assert.match(passwordProblem({ ...typed, next: "short", confirm: "short" })!, /at least 6/);
  assert.match(passwordProblem({ ...typed, confirm: "other" })!, /don't match/);
  assert.match(passwordProblem({ current: "same-one", next: "same-one", confirm: "same-one" })!, /already your password/);
  // Setting a first password has no current one.
  assert.equal(passwordProblem({ ...typed, current: null }), null);
});

/** Supabase's auth client, noting what was asked of it. */
function fakeAuth(calls: unknown[], refuse: { signIn?: { code: string }; update?: { code: string } } = {}) {
  return {
    signInWithPassword: async (asked: unknown) => (calls.push(["signIn", asked]), { error: refuse.signIn ?? null }),
    signOut: async (asked: unknown) => void calls.push(["signOut", asked]),
    updateUser: async (asked: unknown) => (calls.push(["update", asked]), { error: refuse.update ?? null }),
  };
}

test("the current password is checked on the second client, which then signs out", async () => {
  const main: unknown[] = [];
  const checker: unknown[] = [];
  const change = { email: "a@example.com", current: "old-password", next: "new-password" };
  assert.equal(await changePassword(fakeAuth(main), fakeAuth(checker), change), null);
  assert.deepEqual(checker, [
    ["signIn", { email: "a@example.com", password: "old-password" }],
    ["signOut", { scope: "local" }],
  ]);
  assert.deepEqual(main, [["update", { password: "new-password", current_password: "old-password" }]]);
});

test("a wrong current password changes nothing", async () => {
  const main: unknown[] = [];
  const failed = await changePassword(fakeAuth(main), fakeAuth([], { signIn: { code: "invalid_credentials" } }), {
    email: "a@example.com",
    current: "wrong",
    next: "new-password",
  });
  assert.equal(failed, "That's not your current password.");
  assert.deepEqual(main, []);
});

test("setting a first password checks nothing first", async () => {
  const main: unknown[] = [];
  const checker: unknown[] = [];
  await changePassword(fakeAuth(main), fakeAuth(checker), { email: "a@example.com", current: null, next: "new-password" });
  assert.deepEqual(checker, []);
  assert.deepEqual(main, [["update", { password: "new-password" }]]);
});

test("Supabase's refusals get Regibee's words", () => {
  assert.match(passwordChangeError({ code: "same_password" }), /already your password/);
  assert.match(passwordChangeError({ code: "weak_password" }), /too easy to guess/);
  assert.match(passwordChangeError({ code: "over_request_rate_limit", status: 429 }), /Wait a few minutes/);
  assert.equal(passwordChangeError({ message: "boom" }), "That didn't work. Try again.");
});

test("only a reset link's fragment gives a session", () => {
  assert.deepEqual(recoverySession("#access_token=a&refresh_token=r&token_type=bearer&type=recovery"), {
    access_token: "a",
    refresh_token: "r",
  });
  assert.equal(recoverySession("#access_token=a&refresh_token=r&type=signup"), null);
  assert.equal(recoverySession("#access_token=a&type=recovery"), null);
  assert.equal(recoverySession(""), null);
});
