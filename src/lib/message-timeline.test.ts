import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultSendContent, type EventSendSummary, type SendContext, type SendKind } from "./event-sends.ts";
import type { EventMessage } from "./event-updates.ts";
import {
  automaticCount,
  automaticGuests,
  dayBeforeAsks,
  dayBeforeReply,
  automaticWords,
  invitationSending,
  invitedLine,
  messageTimeline,
  reminderDayChoices,
  shownTimeline,
  suggestionWords,
  type TimelineEvent,
  type TimelineGuest,
  type TimelineItem,
} from "./message-timeline.ts";

const context: SendContext = {
  message: null,
  hasPicture: false,
  hasReplyBy: true,
  hasGifts: false,
  giftsByDefault: false,
  hasExtras: false,
};

const event: TimelineEvent = { event_date: "2026-03-14", rsvp_by: "2026-03-07", time_zone: "America/Los_Angeles" };
const now = new Date("2026-02-20T18:00:00Z");

const guest = (id: string, changes: Partial<TimelineGuest> = {}): TimelineGuest => ({
  id,
  name: id,
  email: `${id}@example.com`,
  rsvp_status: "pending",
  invited_at: null,
  ...changes,
});

const send = (id: string, kind: SendKind, changes: Partial<EventSendSummary> = {}): EventSendSummary => ({
  id,
  kind,
  status: "sent",
  content: defaultSendContent(kind, context),
  guestIds: [],
  sendAt: null,
  sentAt: "2026-02-10T18:00:00Z",
  createdAt: "2026-02-10T18:00:00Z",
  sentCount: 1,
  emailCount: 1,
  error: null,
  automatic: false,
  delivered: 1,
  opened: 0,
  bounced: 0,
  ...changes,
});

const message = (id: string, changes: Partial<EventMessage> = {}): EventMessage => ({
  id,
  event_id: "e",
  sent_by: "h",
  kind: "message",
  audience: "going",
  subject: "Parking",
  body: "Out back.",
  recipients: 1,
  created_at: "2026-02-15T18:00:00Z",
  ...changes,
});

const names = (items: TimelineItem[]) => items.map((i) => (i.type === "send" || i.type === "message" ? i.id : `${i.type}:${i.id}`));
const invited = "2026-02-10T18:00:00Z";

test("sent emails come before today in order, and what's next after it, ending with the event", () => {
  const { past, upcoming, today } = messageTimeline({
    event,
    now,
    guests: [guest("a", { invited_at: invited }), guest("b", { invited_at: invited, rsvp_status: "yes" })],
    sends: [
      send("later", "message", { status: "scheduled", sentAt: null, sendAt: "2026-03-06T17:00:00Z" }),
      send("draft", "message", { status: "draft", sentAt: null }),
      send("inv", "invitation", { results: { a: "delivered", b: "opened" }, sentCount: 2 }),
      send("std", "save_the_date", { sentAt: "2026-01-20T18:00:00Z" }),
    ],
    messages: [message("m1")],
  });
  assert.equal(today, "2026-02-20");
  assert.deepEqual(names(past), ["std", "invitations:invitations", "m1"]);
  // The reminder to reply goes 3 days before the reply-by date, March 4.
  assert.deepEqual(names(upcoming), ["draft", "automatic:reply_reminder", "later", "automatic:day_before", "event:event"]);
});

test("newest first turns both halves around, invitation sendings included, and oldest first leaves them", () => {
  const timeline = messageTimeline({
    event,
    now,
    guests: [guest("a", { invited_at: invited })],
    sends: [
      send("draft", "message", { status: "draft", sentAt: null }),
      send("one", "invitation", { results: { a: "delivered" } }),
      send("two", "invitation", { sentAt: "2026-02-16T18:00:00Z", results: { b: "delivered" } }),
      send("std", "save_the_date", { sentAt: "2026-01-20T18:00:00Z" }),
    ],
    messages: [message("m1", { created_at: "2026-02-18T18:00:00Z" })],
  });
  const sendings = (items: TimelineItem[]) => items.flatMap((i) => (i.type === "invitations" ? i.sends.map((s) => s.id) : []));
  const newest = shownTimeline(timeline, "newest", false);
  assert.deepEqual(names(newest.upcoming), ["event:event", "automatic:day_before", "automatic:reply_reminder", "draft"]);
  assert.deepEqual(names(newest.past), ["m1", "invitations:invitations", "std"]);
  assert.deepEqual(sendings(newest.past), ["two", "one"]);
  // Asking for one order doesn't change the other.
  const oldest = shownTimeline(timeline, "oldest", false);
  assert.deepEqual(names(oldest.upcoming), ["draft", "automatic:reply_reminder", "automatic:day_before", "event:event"]);
  assert.deepEqual(names(oldest.past), ["std", "invitations:invitations", "m1"]);
  assert.deepEqual(sendings(oldest.past), ["one", "two"]);
});

test("the oldest sent rows fold in either order", () => {
  const timeline = messageTimeline({
    event,
    now,
    guests: [],
    sends: [],
    messages: Array.from({ length: 9 }, (_, i) => message(`m${i + 1}`, { created_at: `2026-02-0${i + 1}T18:00:00Z` })),
  });
  const newest = shownTimeline(timeline, "newest", false);
  assert.equal(newest.folded, 3);
  assert.deepEqual(names(newest.past), ["m9", "m8", "m7", "m6", "m5", "m4"]);
  assert.deepEqual(names(shownTimeline(timeline, "oldest", false).past), ["m4", "m5", "m6", "m7", "m8", "m9"]);
  assert.deepEqual(names(shownTimeline(timeline, "newest", true).past).at(-1), "m1");
  assert.equal(shownTimeline(timeline, "newest", true).folded, 0);
});

test("every invitation is one row, with who is left", () => {
  const { past } = messageTimeline({
    event,
    now,
    guests: [
      guest("a", { invited_at: invited, rsvp_status: "yes" }),
      guest("b", { invited_at: "2026-02-16T18:00:00Z" }),
      guest("texted", { invited_at: "2026-02-12T18:00:00Z", email: null }),
      guest("waiting"),
      guest("new"),
    ],
    sends: [
      send("two", "invitation", { sentAt: "2026-02-16T18:00:00Z", results: { b: "bounced" } }),
      send("one", "invitation", { results: { a: "opened" } }),
      send("soon", "invitation", { status: "scheduled", sentAt: null, sendAt: "2026-02-21T18:00:00Z", guestIds: ["waiting"] }),
    ],
    messages: [],
  });
  assert.equal(past.length, 1);
  const item = past[0];
  assert.ok(item.type === "invitations");
  assert.deepEqual(item.sends.map((s) => s.id), ["one", "two"]);
  assert.deepEqual(
    { at: item.at, reached: item.reached, otherWays: item.otherWays, opened: item.opened, replied: item.replied, bounced: item.bounced },
    { at: invited, reached: 2, otherWays: 1, opened: 1, replied: 1, bounced: 1 },
  );
  assert.deepEqual(item.notInvited, ["new"]);
});

test("a message shows once, on its send's row", () => {
  const { past } = messageTimeline({
    event,
    now,
    guests: [],
    sends: [send("s", "message", { to: { group: "going", tagId: null } })],
    messages: [message("m", { send_id: "s" }), message("from-an-old-send", { send_id: "gone" })],
  });
  assert.deepEqual(names(past), ["s", "from-an-old-send"]);
  assert.ok(past[0].type === "send" && past[0].message?.id === "m");
});

test("the automatic reminders follow the host's choices and stop once they went", () => {
  const at = (changes: Partial<TimelineEvent>) =>
    messageTimeline({ event: { ...event, ...changes }, now, guests: [], sends: [send("i", "invitation")], messages: [] }).upcoming.filter(
      (i) => i.type === "automatic",
    );
  assert.deepEqual(at({ rsvp_reminder_days: 7 }).map((i) => i.type === "automatic" && i.date), ["2026-02-28", "2026-03-13"]);
  assert.deepEqual(at({ auto_rsvp_reminder: false, remind_day_before: false }).map((i) => i.type === "automatic" && i.on), [false, false]);
  assert.deepEqual(at({ rsvp_reminded_for: "2026-03-07", reminded_for: "2026-03-14" }), []);
  const early = at({ day_before_days: 3 }).find((i) => i.type === "automatic" && i.id === "day_before");
  assert.ok(early?.type === "automatic" && early.date === "2026-03-11" && early.days === 3);
  assert.equal(automaticWords(early, event).why, "3 days before the event");
  // Its day has passed, so it won't go.
  assert.equal(at({ rsvp_reminder_days: 20 }).length, 1);
  assert.deepEqual(at({ cancelled_at: "2026-02-19T00:00:00Z" }), []);
});

test("the reminder to reply reaches invited guests who haven't replied, but not the ones left out", () => {
  const guests = [
    guest("a", { invited_at: invited }),
    guest("out", { invited_at: invited }),
    guest("replied", { invited_at: invited, rsvp_status: "yes" }),
    guest("new"),
    guest("mail", { invited_at: invited, invite_method: "mail" }),
    guest("texted", { invited_at: invited, email: null }),
    guest("private", { invited_at: invited, email: null, email_hidden: true }),
    guest("bounced", { invited_at: invited, email_stopped: true }),
    guest("recent", { invited_at: invited, reminded_at: "2026-03-03T18:00:00Z" }),
    guest("earlier", { invited_at: invited, reminded_at: "2026-02-19T18:00:00Z" }),
  ];
  const { emailed, missed } = automaticGuests("reply_reminder", guests, ["out", "someone-removed"], "2026-03-04", event);
  assert.deepEqual(emailed.map((g) => [g.id, g.off]), [["a", false], ["out", true], ["private", false], ["earlier", false]]);
  assert.deepEqual(missed.map((g) => [g.id, g.reason]), [
    ["mail", "Invited by mail"],
    ["texted", "No email address"],
    ["bounced", "Emails bounced"],
    ["recent", "Just reminded"],
  ]);
  const item = messageTimeline({ event: { ...event, rsvp_reminder_skip: ["out"] }, now, guests, sends: [], messages: [] }).upcoming.find(
    (i) => i.type === "automatic" && i.id === "reply_reminder",
  );
  assert.ok(item?.type === "automatic");
  assert.equal(automaticWords(item, event).who, "Guests who haven't replied, 3 now, 1 left out");
});

test("the day-before reminder reaches a child through their parents, and counts them once", () => {
  const family = { household_id: "h", rsvp_status: "yes" };
  const guests = [
    guest("Maria Garcia", family),
    guest("Luis Garcia", family),
    guest("Sofia Garcia", { ...family, email: null }),
    guest("Boq", { rsvp_status: "yes", email: null }),
    guest("Nessa", { rsvp_status: "maybe" }),
  ];
  const all = automaticGuests("day_before", guests, [], "2026-03-13", event);
  assert.deepEqual(all.emailed.map((g) => g.name), ["Maria & Sofia", "Luis & Sofia", "Nessa"]);
  assert.equal(automaticCount(all.emailed), 4);
  assert.deepEqual(all.missed.map((g) => g.name), ["Boq"]);
  assert.equal(automaticCount(automaticGuests("day_before", guests, ["Maria Garcia"], "2026-03-13", event).emailed), 3);
});

test("the invitations say in plain words who was invited, who replied, and how each sending went", () => {
  assert.equal(invitedLine({ reached: 20, otherWays: 10, replied: 12 }), "30 guests invited, 12 have replied");
  assert.equal(invitedLine({ reached: 1, otherWays: 0, replied: 0 }), "1 guest invited, nobody has replied yet");
  const person = (id: string, changes: Partial<TimelineGuest> = {}) => ({
    ...guest(id, { invited_at: invited, ...changes }),
    party_size: 1,
    kids_count: 0,
    reminded_at: null,
  });
  const sending = invitationSending(
    send("i", "invitation", { sentCount: 3, guestIds: ["a", "b", "c", "skipped"], results: { a: "opened", b: "delivered", c: "bounced" } }),
    [person("a", { rsvp_status: "yes" }), person("b", { first_opened_at: invited }), person("c"), person("skipped")],
  );
  assert.deepEqual(sending, { names: ["a", "b", "c"], outcome: "1 of 3 replied · 2 may have opened · 1 bounced" });
});

const suggested = (opts: Partial<Parameters<typeof messageTimeline>[0]>) =>
  messageTimeline({ event, now, guests: [], sends: [], messages: [], ...opts }).upcoming.flatMap((i) =>
    i.type === "suggestion" ? [{ id: i.id, date: i.date, count: i.count }] : [],
  );

test("a new event suggests the invitation, about a month before", () => {
  assert.deepEqual(suggested({ event: { ...event, event_date: "2026-04-20" }, guests: [guest("a")] }), [
    { id: "invitation", date: "2026-03-23", count: 1 },
  ]);
  // Less than a month away, it's now.
  assert.deepEqual(suggested({}), [{ id: "invitation", date: null, count: 0 }]);
  // One being written or scheduled is the row instead.
  assert.deepEqual(suggested({ sends: [send("d", "invitation", { status: "draft" })] }), []);
});

test("without a reply-by date, a reminder to reply is suggested after the invitation", () => {
  const open = { ...event, rsvp_by: null };
  const guests = [guest("a", { invited_at: "2026-02-18T18:00:00Z" })];
  const sends = [send("i", "invitation", { sentAt: "2026-02-18T18:00:00Z", results: { a: "sent" } })];
  assert.deepEqual(suggested({ event: open, guests, sends }), [{ id: "reply_reminder", date: "2026-02-28", count: 1 }]);
  // With one, Regibee sends its own.
  assert.deepEqual(suggested({ guests, sends }), []);
  // Not once the host sent or scheduled one, turned it down, or everyone replied.
  assert.deepEqual(suggested({ event: open, guests, sends: [...sends, send("r", "reminder")] }), []);
  assert.deepEqual(suggested({ event: { ...open, dismissed_suggestions: ["reply_reminder"] }, guests, sends }), []);
  assert.deepEqual(suggested({ event: open, guests: [{ ...guests[0], rsvp_status: "yes" }], sends }), []);
  // Never later than two days before the event.
  assert.deepEqual(suggested({ event: { ...open, event_date: "2026-02-24" }, guests, sends })[0].date, "2026-02-22");
});

test("an open sign-up sheet suggests a nudge a week before, to the guests coming who haven't signed up", () => {
  const guests = [
    guest("a", { invited_at: invited, rsvp_status: "yes" }),
    guest("b", { invited_at: invited, rsvp_status: "maybe" }),
    guest("c", { invited_at: invited, rsvp_status: "no" }),
  ];
  const sends = [send("i", "invitation", { results: { a: "sent", b: "sent", c: "sent" } })];
  const signup = { signedUp: new Set(["a"]), open: true };
  assert.deepEqual(suggested({ guests, sends, signup }), [{ id: "signup", date: "2026-03-07", count: 1 }]);
  assert.deepEqual(suggested({ guests, sends, signup: { ...signup, open: false } }), []);
  const nudge = send("n", "message", { to: { group: "no_signup", tagId: null } });
  assert.deepEqual(suggested({ guests, sends: [...sends, nudge], signup }), []);
  // The day before, it's too late to ask.
  assert.deepEqual(suggested({ guests, sends, signup, now: new Date("2026-03-13T18:00:00Z") }), []);
});

test("an event that's over ends the past, and nothing more is suggested", () => {
  const { past, upcoming } = messageTimeline({
    event,
    now: new Date("2026-03-20T18:00:00Z"),
    guests: [guest("a", { invited_at: invited })],
    sends: [send("i", "invitation", { results: { a: "sent" } }), send("thanks", "message", { sentAt: "2026-03-16T18:00:00Z" })],
    messages: [],
  });
  assert.deepEqual(names(past), ["invitations:invitations", "event:event", "thanks"]);
  assert.deepEqual(upcoming, []);
});

test("a suggestion says who it's for in plain words", () => {
  const words = (id: "invitation" | "reply_reminder" | "signup", count: number) =>
    suggestionWords({ type: "suggestion", id, date: null, count }).who;
  assert.equal(words("invitation", 1), "1 guest isn't invited yet");
  assert.equal(words("reply_reminder", 3), "3 guests haven't replied");
  assert.equal(words("signup", 1), "1 guest is going and hasn't signed up");
});

test("the reminder to reply can move to a day that's still ahead, and keeps the one it has", () => {
  const choices = reminderDayChoices({ rsvpBy: "2026-03-07", today: "2026-02-27", days: 4 });
  assert.deepEqual(
    choices.map((c) => c.days),
    [1, 2, 3, 4, 5, 7],
  );
  assert.deepEqual(choices[3], { days: 4, date: "2026-03-03" });
  // The day it goes is today, so it's no longer ahead.
  assert.equal(reminderDayChoices({ rsvpBy: "2026-03-07", today: "2026-03-04", days: 3 }).some((c) => c.days === 3), true);
});

test("the day-before reminder asks guests who haven't replied only while RSVPs are open", () => {
  const day = "2026-03-13";
  const open = { rsvp_by: null };
  assert.equal(dayBeforeAsks(open, day), true);
  assert.equal(dayBeforeAsks({ rsvp_by: "2026-03-13" }, day), true);
  assert.equal(dayBeforeAsks({ rsvp_by: "2026-03-12" }, day), false);
  // The reminder to reply goes that same day, so they'd get both.
  assert.equal(dayBeforeAsks({ rsvp_by: "2026-03-14", rsvp_reminder_days: 1 }, day), false);
  assert.equal(dayBeforeAsks({ rsvp_by: "2026-03-14", rsvp_reminder_days: 1, auto_rsvp_reminder: false }, day), true);

  const guests = [
    guest("Going", { rsvp_status: "yes" }),
    guest("Maybe", { rsvp_status: "maybe" }),
    guest("Invited", { invited_at: invited }),
    guest("Opened", { invited_at: null, first_opened_at: invited }),
    guest("Not invited", { invited_at: null }),
    guest("Saved the date", { invited_at: null, first_opened_at: invited, save_the_date_at: invited }),
    guest("Told in person", { invited_at: invited, invite_method: "in_person" }),
    guest("No", { rsvp_status: "no" }),
    guest("Waiting", { rsvp_status: "waitlist" }),
  ];
  const names = (from: { rsvp_by: string | null }) => automaticGuests("day_before", guests, [], day, from).emailed.map((g) => g.name);
  assert.deepEqual(names(open), ["Going", "Maybe", "Invited", "Opened"]);
  assert.deepEqual(names({ rsvp_by: "2026-03-01" }), ["Going", "Maybe"]);
});

test("the day-before reminder shows the reader's own answer, or their child's", () => {
  const yes = { id: "a", rsvp_status: "yes", party_size: 2 };
  const maybe = { id: "b", rsvp_status: "maybe", party_size: 1 };
  assert.deepEqual(dayBeforeReply("a", [yes, maybe]), { status: "yes", people: 2 });
  assert.deepEqual(dayBeforeReply("b", [yes, maybe]), { status: "maybe", people: 1 });
  // The parent isn't going, but their child is.
  assert.deepEqual(dayBeforeReply("parent", [maybe, yes]), { status: "yes", people: 2 });
  assert.deepEqual(dayBeforeReply("c", [{ id: "c", rsvp_status: "pending", party_size: 0 }]), { status: "pending", people: 1 });
});
