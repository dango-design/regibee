import assert from "node:assert/strict";
import { test } from "node:test";
import { blockHides, withoutHiddenComments } from "./comment-blocks.ts";

const hides = (over: Partial<Parameters<typeof blockHides>[0]> = {}) =>
  blockHides({ viewer: ["vera"], writer: "wes", blocks: [], hostsEvent: false, ...over });

test("nobody is hidden without a block", () => {
  assert.equal(hides(), false);
});

test("someone the viewer blocked is hidden", () => {
  assert.equal(hides({ blocks: [{ blocker_id: "vera", blocked_id: "wes" }] }), true);
});

test("someone who blocked the viewer is hidden too", () => {
  assert.equal(hides({ blocks: [{ blocker_id: "wes", blocked_id: "vera" }] }), true);
});

test("a host still sees a guest who blocked them, but not one they blocked", () => {
  assert.equal(hides({ hostsEvent: true, blocks: [{ blocker_id: "wes", blocked_id: "vera" }] }), false);
  assert.equal(hides({ hostsEvent: true, blocks: [{ blocker_id: "vera", blocked_id: "wes" }] }), true);
});

test("a block by either of the viewer's accounts counts", () => {
  // Signed in as one account, on a guest link that belongs to another.
  assert.equal(hides({ viewer: [null, "vera", "val"], blocks: [{ blocker_id: "val", blocked_id: "wes" }] }), true);
});

test("blocks between other people don't matter", () => {
  assert.equal(hides({ blocks: [{ blocker_id: "oz", blocked_id: "wes" }, { blocker_id: "wes", blocked_id: "oz" }] }), false);
});

test("a writer with no account, or the viewer themself, is never hidden", () => {
  assert.equal(hides({ writer: null, blocks: [{ blocker_id: "vera", blocked_id: "wes" }] }), false);
  assert.equal(hides({ writer: "vera", blocks: [{ blocker_id: "vera", blocked_id: "vera" }] }), false);
});

const row = (id: string, thread_id: string | null = null, answers_id: string | null = thread_id) => ({
  id,
  thread_id,
  answers_id,
});

test("a hidden comment goes, and replies to it stay as comments of their own", () => {
  const rows = [row("a"), row("b", "a"), row("c", "a", "b"), row("d")];
  const shown = withoutHiddenComments(rows, (r) => r.id === "a");
  assert.deepEqual(shown, [
    { id: "b", thread_id: null, answers_id: null },
    // Still says it answers b, who is shown.
    { id: "c", thread_id: null, answers_id: "b" },
    { id: "d", thread_id: null, answers_id: null },
  ]);
});

test("a hidden reply goes, and a reply to it stays in its thread without naming it", () => {
  const rows = [row("a"), row("b", "a"), row("c", "a", "b")];
  const shown = withoutHiddenComments(rows, (r) => r.id === "b");
  assert.deepEqual(shown, [row("a"), { id: "c", thread_id: "a", answers_id: null }]);
});

test("nothing hidden leaves the comments as they were", () => {
  const rows = [row("a"), row("b", "a")];
  assert.deepEqual(withoutHiddenComments(rows, () => false), rows);
});
