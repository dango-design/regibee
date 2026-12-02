import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CO_HOST_ROLES,
  canEditEvent,
  canHandOffTo,
  canLeave,
  canManageHost,
  coHostRoleLabel,
  handOffWarning,
  isCoHostRole,
  isEventOwner,
  pageRole,
  readCoHostRole,
} from "./event-host-roles.ts";

test("a stored role reads as edit unless it says view", () => {
  assert.equal(readCoHostRole("view"), "view");
  assert.equal(readCoHostRole("edit"), "edit");
  // Rows from before roles, and anything odd, keep what co-hosts could always do.
  assert.equal(readCoHostRole(null), "edit");
  assert.equal(readCoHostRole(undefined), "edit");
  assert.equal(readCoHostRole("owner"), "edit");
  assert.equal(readCoHostRole("VIEW"), "edit");
});

test("only edit and view are co-host roles", () => {
  assert.equal(isCoHostRole("edit"), true);
  assert.equal(isCoHostRole("view"), true);
  assert.equal(isCoHostRole("owner"), false);
  assert.equal(isCoHostRole(""), false);
  assert.equal(isCoHostRole(undefined), false);
  assert.deepEqual(
    CO_HOST_ROLES.map((r) => r.value),
    ["edit", "view"],
  );
});

test("labels", () => {
  assert.equal(coHostRoleLabel("edit"), "Can edit");
  assert.equal(coHostRoleLabel("view"), "Can view");
});

test("the owner and co-hosts who can edit change the event; viewers and strangers don't", () => {
  assert.equal(canEditEvent("owner"), true);
  assert.equal(canEditEvent("edit"), true);
  assert.equal(canEditEvent("view"), false);
  assert.equal(canEditEvent(null), false);
  assert.equal(canEditEvent(undefined), false);
});

test("only the owner is the owner", () => {
  assert.equal(isEventOwner("owner"), true);
  assert.equal(isEventOwner("edit"), false);
  assert.equal(isEventOwner("view"), false);
});

test("only the owner manages other co-hosts, never the owner's row or their own", () => {
  const coHost = { isOwner: false, isViewer: false };
  assert.equal(canManageHost("owner", coHost), true);
  assert.equal(canManageHost("edit", coHost), false);
  assert.equal(canManageHost("view", coHost), false);
  assert.equal(canManageHost(null, coHost), false);
  assert.equal(canManageHost("owner", { isOwner: true, isViewer: true }), false);
  assert.equal(canManageHost("owner", { isOwner: false, isViewer: true }), false);
});

test("a co-host of either role can leave; the owner hands off or deletes instead", () => {
  assert.equal(canLeave("edit"), true);
  assert.equal(canLeave("view"), true);
  assert.equal(canLeave("owner"), false);
  assert.equal(canLeave(null), false);
});

test("the owner can hand the event to any co-host, whatever their role", () => {
  assert.equal(canHandOffTo("owner", { isOwner: false, isViewer: false }), true);
  assert.equal(canHandOffTo("edit", { isOwner: false, isViewer: false }), false);
  assert.equal(canHandOffTo("owner", { isOwner: true, isViewer: true }), false);
});

test("the hand-off warning says what changes and who is emailed", () => {
  const text = handOffWarning("Dorothy");
  assert.match(text, /cancel or delete/);
  assert.match(text, /co-host who can edit/);
  assert.match(text, /email Dorothy/);
});

test("a page from an older server, with no role, reads as before roles", () => {
  assert.equal(pageRole({ isOwner: true }), "owner");
  assert.equal(pageRole({ isOwner: false }), "edit");
  assert.equal(pageRole({ isOwner: false, role: "view" }), "view");
});

// The server enforces roles in one place: requireEventManager refuses a
// co-host who can only view unless the action passes "view". This checks
// that only leaving passes it, and that the other host actions use a check
// that knows about roles.
test("only leaving lets a view-only co-host through requireEventManager", () => {
  const source = readFileSync(new URL("./actions/events.ts", import.meta.url), "utf8");
  const viewCalls = source.match(/requireEventManager\([^)]*"view"\)/g) ?? [];
  assert.equal(viewCalls.length, 1);
  const removeCoHost = source.slice(source.indexOf("export async function removeCoHost"));
  assert.match(removeCoHost.slice(0, 600), /requireEventManager\(eventId, "view"\)/);
});

test("message, sign-up and comment actions refuse view-only co-hosts", () => {
  const messages = readFileSync(new URL("./actions/event-messages.ts", import.meta.url), "utf8");
  assert.equal((messages.match(/getEventForManager\(/g) ?? []).length, (messages.match(/!found\.canEdit/g) ?? []).length);
  const signups = readFileSync(new URL("./actions/signups.ts", import.meta.url), "utf8");
  assert.equal((signups.match(/getEventForManager\(/g) ?? []).length, (signups.match(/!found\.canEdit/g) ?? []).length);
  const comments = readFileSync(new URL("./actions/event-comments.ts", import.meta.url), "utf8");
  assert.doesNotMatch(comments, /getEventForManager\(/);
});
