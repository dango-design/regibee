import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CO_HOST_ROLES,
  canAddGuests,
  canChangeGuest,
  canEditEvent,
  canHandOffTo,
  canLeave,
  canManageGuests,
  canManageHost,
  canPlan,
  changeableGuestIds,
  coHostRoleLabel,
  handOffWarning,
  isCoHostRole,
  isEventOwner,
  pageRole,
  readCoHostRole,
  roleChanges,
  roleError,
  roleInviteNote,
  roleNotice,
  weakerRoles,
  type CoHostRole,
} from "./event-host-roles.ts";

const ROLES: CoHostRole[] = ["view", "plan", "add_guests", "manage_guests", "edit"];

test("a stored role reads as itself, and a missing one as edit", () => {
  for (const role of ROLES) assert.equal(readCoHostRole(role), role);
  // Rows and pages from before roles keep what co-hosts could always do.
  assert.equal(readCoHostRole(null), "edit");
  assert.equal(readCoHostRole(undefined), "edit");
});

test("a role this code doesn't know does the least, not the most", () => {
  assert.equal(readCoHostRole("owner"), "view");
  assert.equal(readCoHostRole("VIEW"), "view");
  assert.equal(readCoHostRole("something_newer"), "view");
});

test("the co-host roles, from the one that does the least", () => {
  assert.deepEqual(CO_HOST_ROLES.map((r) => r.value), ROLES);
  for (const role of ROLES) assert.equal(isCoHostRole(role), true);
  assert.equal(isCoHostRole("owner"), false);
  assert.equal(isCoHostRole(""), false);
  assert.equal(isCoHostRole(undefined), false);
});

test("labels", () => {
  assert.deepEqual(ROLES.map(coHostRoleLabel), ["Can view", "Can plan", "Can add guests", "Can manage guests", "Can edit"]);
});

test("each role can do what the one before it can", () => {
  const can = (role: Parameters<typeof canEditEvent>[0]) => [
    canPlan(role),
    canAddGuests(role),
    canManageGuests(role),
    canEditEvent(role),
  ];
  assert.deepEqual(can("owner"), [true, true, true, true]);
  assert.deepEqual(can("edit"), [true, true, true, true]);
  assert.deepEqual(can("manage_guests"), [true, true, true, false]);
  assert.deepEqual(can("add_guests"), [true, true, false, false]);
  assert.deepEqual(can("plan"), [true, false, false, false]);
  assert.deepEqual(can("view"), [false, false, false, false]);
  assert.deepEqual(can(null), [false, false, false, false]);
  assert.deepEqual(can(undefined), [false, false, false, false]);
  // A role from a newer server.
  assert.deepEqual(can("something_newer" as CoHostRole), [false, false, false, false]);
});

test("an invitation lifts a co-host from a weaker role only", () => {
  assert.deepEqual(weakerRoles("view"), []);
  assert.deepEqual(weakerRoles("plan"), ["view"]);
  assert.deepEqual(weakerRoles("add_guests"), ["view", "plan"]);
  assert.deepEqual(weakerRoles("edit"), ["view", "plan", "add_guests", "manage_guests"]);
});

test("a co-host's menu offers every role but theirs", () => {
  assert.deepEqual(roleChanges("add_guests", "Vera").map((c) => c.role), ["edit", "manage_guests", "plan", "view"]);
  assert.deepEqual(roleChanges("plan", "Vera").map((c) => c.role), ["edit", "manage_guests", "add_guests", "view"]);
  assert.equal(roleChanges("edit", "Vera").at(-1)?.done, "Vera can only view now");
});

test("a co-host who can add guests changes only the ones they added", () => {
  const guests = [
    { id: "mine", invited_by: "me" },
    { id: "theirs", invited_by: "other" },
    { id: "unknown", invited_by: null },
    // A family I added.
    { id: "a1", household_id: "a", invited_by: "me" },
    { id: "a2", household_id: "a", invited_by: "me" },
    // One with somebody else's guest in it.
    { id: "b1", household_id: "b", invited_by: "me" },
    { id: "b2", household_id: "b", invited_by: "other" },
  ];
  assert.deepEqual([...changeableGuestIds("add_guests", "me", guests)], ["mine", "a1", "a2"]);
  assert.equal(changeableGuestIds("manage_guests", "me", guests).size, guests.length);
  assert.equal(changeableGuestIds("owner", "me", guests).size, guests.length);
  assert.equal(changeableGuestIds("view", "me", guests).size, 0);
  assert.equal(changeableGuestIds(null, "me", guests).size, 0);
});

test("the page goes by the server's mark on each guest", () => {
  assert.equal(canChangeGuest("add_guests", { can_change: true }), true);
  assert.equal(canChangeGuest("add_guests", { can_change: false }), false);
  // An older server marks nobody, and its co-hosts could change everyone or no one.
  assert.equal(canChangeGuest("add_guests", {}), false);
  assert.equal(canChangeGuest("edit", {}), true);
  assert.equal(canChangeGuest("view", { can_change: true }), false);
});

test("each limited role says what it can't do", () => {
  assert.equal(roleNotice("edit"), null);
  assert.equal(roleNotice("owner"), null);
  assert.equal(roleInviteNote("edit"), null);
  for (const role of ["view", "plan", "add_guests", "manage_guests"] as const) {
    assert.ok(roleNotice(role));
    assert.ok(roleInviteNote(role));
  }
  assert.equal(new Set(ROLES.slice(0, 4).map(roleError)).size, 4);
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

test("a co-host of any role can leave; the owner hands off or deletes instead", () => {
  for (const role of ROLES) assert.equal(canLeave(role), true);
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

// The server enforces roles in one place per file. These read the actions'
// source, so a new action that skips the check, or asks for too little, fails.
const actionSource = (file: string) => readFileSync(new URL(`./actions/${file}.ts`, import.meta.url), "utf8");

/** Each exported action that changes an event, with how it checks who's asking. */
function checks(source: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const part of source.split(/^export async function /m).slice(1)) {
    const check = part.match(/require(EventManager|GuestChange|Exchange)\(([^;]*)\);/);
    if (check) found.set(part.slice(0, part.indexOf("(")), check[0]);
  }
  return found;
}

test("only leaving lets a view-only co-host through requireEventManager", () => {
  const viewers = [...checks(actionSource("events"))].filter(([, check]) => check.includes('"view"'));
  assert.deepEqual(viewers.map(([name]) => name), ["removeCoHost"]);
});

test("what a co-host who can add guests or manage them may do is a short list; the rest takes editing", () => {
  const all = [...checks(actionSource("events"))];
  const names = (part: string) => all.filter(([, check]) => check.includes(part)).map(([name]) => name).sort();
  // Changing a guest also checks whose guest it is.
  assert.deepEqual(names("requireGuestChange"), [
    "addToFamily",
    "approveEmailChange",
    "combineGuests",
    "declineEmailChange",
    "leaveFamily",
    "markTextInvited",
    "removeEventGuest",
    "setGuestRsvp",
    "updateEventGuest",
    "updateFamily",
  ]);
  assert.deepEqual(names('"add"'), [
    "addEventGuests",
    "addGuestsToGroup",
    "copyGuestsFromEvent",
    "inviteFollowedPeople",
    "inviteGroupToEvent",
    "sendEventInvites",
    "sendEventReminders",
  ]);
  assert.deepEqual(names('"guests"'), ["approveJoinRequest", "declineJoinRequest", "moveGuestInList", "saveGuestListAsGroup"]);
  for (const name of ["updateEvent", "cancelEvent", "deleteEvent", "inviteCoHost", "createCoHostLink", "setCoHostRole", "handOffEvent", "planEventAgain"]) {
    assert.match(checks(actionSource("events")).get(name) ?? "", /requireEventManager\(eventId\)/, name);
  }
});

test("messages and comments take managing the guests, and sign-ups take editing", () => {
  const messages = actionSource("event-messages");
  assert.equal((messages.match(/getEventForManager\(/g) ?? []).length, (messages.match(/!canManageGuests\(found\.role\)/g) ?? []).length);
  // A held message needs that too when it goes, and a held change notice needs editing.
  assert.match(messages, /heldKind\(eventId, heldId\)\) === "change"/);
  const held = readFileSync(new URL("./held-emails-server.ts", import.meta.url), "utf8");
  assert.match(held, /row\.kind === "message" \? canManageGuests : canEditEvent/);
  const signups = actionSource("signups");
  assert.equal((signups.match(/getEventForManager\(/g) ?? []).length, (signups.match(/!found\.canEdit/g) ?? []).length);
  const comments = actionSource("event-comments");
  assert.doesNotMatch(comments, /getEventForManager\(/);
  assert.match(comments, /getEventForGuestManager\(/);
});

test("changing the plan takes planning, and changing the invitation from it takes editing", () => {
  const planning = actionSource("event-planning");
  assert.equal((planning.match(/getEventForManager\(/g) ?? []).length, (planning.match(/!canPlan\(found\.role\)/g) ?? []).length);
  // Every action there goes through that one check.
  const actions = planning.split(/^export async function /m).slice(1);
  assert.equal(actions.length, 3);
  for (const action of actions) assert.match(action, /await requireHost\(eventId(, "edit")?\)/);
  const scene = actions.find((action) => action.startsWith("putSceneOnInvitation"));
  assert.match(scene ?? "", /await requireHost\(eventId, "edit"\)/);
});

