import { test } from "node:test";
import assert from "node:assert/strict";
import { hostTodos, hostTodosFor, latestReplies } from "./host-todos.ts";
import { eventTabs, readEventTab } from "./event-tabs.ts";

const NOW = Date.parse("2026-03-01T12:00:00Z");

function guest(overrides: Partial<Parameters<typeof hostTodos>[0]["guests"][number]> = {}) {
  return {
    name: "Glinda",
    email: "glinda@example.com",
    phone: null,
    rsvp_status: "pending",
    invited_at: null,
    reminded_at: null,
    ...overrides,
  };
}

const event = { event_date: null, rsvp_by: null, time_zone: null };
const base = { event, requests: [], needsGifts: false, drawStale: false, now: NOW };

test("a new event asks for guests first", () => {
  assert.deepEqual(
    hostTodos({ ...base, guests: [] }).map((t) => t.id),
    ["add_guests"],
  );
});

test("names the one guest who hasn't been sent the invitation", () => {
  const todos = hostTodos({ ...base, guests: [guest({ name: "Madame Morrible" })] });
  assert.deepEqual(todos, [{ id: "send", text: "Madame Morrible hasn't been sent the invitation", tab: "guests" }]);
});

test("counts guests with a phone and no email as not sent", () => {
  const todos = hostTodos({
    ...base,
    guests: [guest({ email: null, phone: "555" }), guest({ email: null, phone: null })],
  });
  assert.equal(todos[0].text, "Glinda hasn't been sent the invitation");
});

test("a guest who replied from the event link needs no invitation", () => {
  assert.deepEqual(hostTodos({ ...base, guests: [guest({ rsvp_status: "yes" })] }), []);
});

test("reminds only guests not reminded in the last day", () => {
  const invited = "2026-02-20T00:00:00Z";
  const todos = hostTodos({
    ...base,
    event: { ...event, event_date: "2026-03-06" },
    guests: [
      guest({ invited_at: invited }),
      guest({ invited_at: invited, reminded_at: "2026-03-01T06:00:00Z" }),
      guest({ invited_at: invited, reminded_at: "2026-02-25T06:00:00Z" }),
    ],
  });
  assert.deepEqual(todos, [{ id: "remind", text: "2 guests haven't replied", tab: "guests" }]);
});

test("guests who were only just invited aren't a to-do", () => {
  const invited = guest({ invited_at: "2026-03-01T11:00:00Z" });
  assert.deepEqual(hostTodos({ ...base, guests: [invited, guest({ ...invited, name: "Boq" })] }), []);
});

test("requests come first, and declined ones don't count", () => {
  const todos = hostTodos({
    ...base,
    guests: [guest()],
    requests: [
      { name: "Shiz", rsvp_status: "requested" },
      { name: "Avaric", rsvp_status: "requested" },
      { name: "Nobody", rsvp_status: "declined" },
    ],
  });
  assert.deepEqual(
    todos.map((t) => t.text),
    ["2 people asked to join", "Glinda hasn't been sent the invitation"],
  );
});

test("gifts and a stale draw go last, each to its own tab", () => {
  const todos = hostTodos({ ...base, guests: [guest({ rsvp_status: "yes" })], needsGifts: true, drawStale: true });
  assert.deepEqual(
    todos.map((t) => [t.id, t.tab]),
    [
      ["draw_again", "exchange"],
      ["gifts", "gifts"],
    ],
  );
});

test("latest replies are newest first and leave out no-replies", () => {
  const list = [
    { id: "a", responded_at: "2026-02-21T00:00:00Z", rsvp_status: "yes" },
    { id: "b", responded_at: null, rsvp_status: "pending" },
    { id: "c", responded_at: "2026-02-25T00:00:00Z", rsvp_status: "no" },
    { id: "d", responded_at: "2026-02-23T00:00:00Z", rsvp_status: "requested" },
  ];
  assert.deepEqual(
    latestReplies(list).map((g) => g.id),
    ["c", "a"],
  );
});

test("tabs follow what the event has", () => {
  assert.deepEqual(eventTabs({ gifts: false, signups: false, exchange: false, comments: false }), [
    "overview",
    "guests",
    "messages",
    "settings",
  ]);
  assert.deepEqual(eventTabs({ gifts: true, signups: true, exchange: true, comments: true }), [
    "overview",
    "guests",
    "messages",
    "signups",
    "gifts",
    "exchange",
    "comments",
    "settings",
  ]);
});

test("the Planning tab shows only when the event has a plan that isn't hidden", () => {
  const event = { gifts: false, signups: true, exchange: false, comments: false };
  assert.deepEqual(eventTabs({ ...event, planning: true }), ["overview", "guests", "messages", "planning", "signups", "settings"]);
  assert.ok(!eventTabs({ ...event, planning: false }).includes("planning"));
  // A link to the hidden tab opens Overview.
  assert.equal(readEventTab("planning", eventTabs({ ...event, planning: false })), "overview");
});

test("a tab the event doesn't have opens Overview", () => {
  const tabs = eventTabs({ gifts: true, signups: false, exchange: false, comments: true });
  assert.equal(readEventTab("guests", tabs), "guests");
  assert.equal(readEventTab("signups", tabs), "overview");
  assert.equal(readEventTab(undefined, tabs), "overview");
  assert.equal(readEventTab(["guests"], tabs), "overview");
});

test("hostTodos lists guests who asked to change their email", () => {
  const todos = hostTodos({
    event,
    guests: [guest({ invited_at: "2026-02-01T00:00:00Z", requested_email: "new@example.com", email_requested_at: "2026-02-28T00:00:00Z" })],
    requests: [],
    needsGifts: false,
    drawStale: false,
    now: NOW,
  });
  assert.deepEqual(
    todos.find((t) => t.id === "email_changes"),
    { id: "email_changes", text: "Glinda asked to change their email", tab: "guests" },
  );
});

test("a co-host only hears about what they can do", () => {
  const input = {
    event,
    guests: [
      guest({ name: "Mine", can_change: true }),
      guest({ name: "Theirs", can_change: false }),
    ],
    requests: [{ name: "Boq", rsvp_status: "requested" }],
    needsGifts: true,
    drawStale: true,
    now: NOW,
  };
  const ids = (role: Parameters<typeof hostTodosFor>[0]) => hostTodosFor(role, input).map((t) => t.id);
  assert.deepEqual(ids("owner"), ["requests", "send", "draw_again", "gifts"]);
  assert.deepEqual(ids("edit"), ["requests", "send", "draw_again", "gifts"]);
  assert.deepEqual(ids("manage_guests"), ["requests", "send"]);
  assert.deepEqual(ids("view"), []);
  assert.deepEqual(
    hostTodosFor("add_guests", input).map((t) => t.text),
    ["Mine hasn't been sent the invitation"],
  );
});

test("a co-host who can only add guests is told to nudge only theirs", () => {
  const due = { invited_at: "2026-02-01T00:00:00Z" };
  const input = {
    ...base,
    guests: [guest({ ...due, name: "Mine", can_change: true }), guest({ ...due, name: "Theirs", can_change: false })],
  };
  const texts = (role: Parameters<typeof hostTodosFor>[0]) => hostTodosFor(role, input).map((t) => t.text);
  assert.deepEqual(texts("add_guests"), ["Mine hasn't replied"]);
  assert.deepEqual(texts("manage_guests"), ["2 guests haven't replied"]);
});
