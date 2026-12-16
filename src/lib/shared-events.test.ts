import assert from "node:assert/strict";
import { test } from "node:test";
import {
  eventIdsBothInvited,
  eventParts,
  eventsTogetherLabel,
  goes,
  invited,
  nextEventsTogether,
  sharedEventIds,
  sortSharedEvents,
  splitSharedEvents,
  type PartGuestRow,
  type SharedEvent,
} from "./shared-events.ts";

const guest = (event_id: string, rsvp_status: PartGuestRow["rsvp_status"], token = `t-${event_id}`): PartGuestRow => ({
  event_id,
  rsvp_status,
  token,
});

test("only a host or a guest who said yes goes", () => {
  assert.equal(goes("host"), true);
  assert.equal(goes("yes"), true);
  assert.equal(goes("maybe"), false);
  assert.equal(goes("no"), false);
  assert.equal(goes("pending"), false);
  assert.equal(goes(undefined), false);
});

test("hosting wins over a guest row on the same event", () => {
  const { parts, tokens } = eventParts(["a"], [guest("a", "no"), guest("b", "yes")]);
  assert.equal(parts.get("a"), "host");
  assert.equal(parts.get("b"), "yes");
  assert.equal(tokens.get("b"), "t-b");
});

test("the first guest row for an event wins", () => {
  const { parts, tokens } = eventParts([], [guest("a", "yes", "account"), guest("a", "no", "email")]);
  assert.equal(parts.get("a"), "yes");
  assert.equal(tokens.get("a"), "account");
});

test("an event is shared only when both go", () => {
  const viewer = eventParts(["hosted"], [guest("both", "yes"), guest("declined", "no"), guest("mine", "yes")]);
  const person = eventParts(
    [],
    [guest("hosted", "yes"), guest("both", "yes"), guest("declined", "yes"), guest("theirs", "yes")],
  );
  assert.deepEqual(sharedEventIds(viewer, person).sort(), ["both", "hosted"]);
});

test("an invitation with no reply, or a maybe, isn't shared", () => {
  const viewer = eventParts([], [guest("a", "yes"), guest("b", "yes")]);
  const person = eventParts([], [guest("a", "pending"), guest("b", "maybe")]);
  assert.deepEqual(sharedEventIds(viewer, person), []);
});

test("co-hosts share their event", () => {
  assert.deepEqual(sharedEventIds(eventParts(["a"], []), eventParts(["a"], [])), ["a"]);
});

test("upcoming events come soonest first, then undated, then past most recent first", () => {
  const events = ["2026-01-05", null, "2026-12-25", "2026-11-24", "2026-06-01"].map((eventDate) => ({ eventDate }));
  assert.deepEqual(
    sortSharedEvents(events, "2026-11-24").map((event) => event.eventDate),
    ["2026-11-24", "2026-12-25", null, "2026-06-01", "2026-01-05"],
  );
});

test("past events are their own group, and today's event is still coming", () => {
  const events = ["2026-11-24", "2026-12-25", null, "2026-11-23", "2026-01-05"].map((eventDate) => ({ eventDate }));
  const { upcoming, past } = splitSharedEvents(events, "2026-11-24");
  assert.deepEqual(upcoming.map((event) => event.eventDate), ["2026-11-24", "2026-12-25", null]);
  assert.deepEqual(past.map((event) => event.eventDate), ["2026-11-23", "2026-01-05"]);
});

test("the link at the top of a profile counts the events", () => {
  assert.equal(eventsTogetherLabel(1), "1 event together");
  assert.equal(eventsTogetherLabel(4), "4 events together");
});

test("anyone on an event who hasn't said no is invited", () => {
  assert.equal(invited("host"), true);
  assert.equal(invited("yes"), true);
  assert.equal(invited("maybe"), true);
  assert.equal(invited("pending"), true);
  assert.equal(invited("no"), false);
  assert.equal(invited(undefined), false);
});

test("a list's events show only where both people are invited and neither said no", () => {
  const viewer = eventParts(["hosted"], [guest("both", "pending"), guest("owner-declined", "yes"), guest("viewer-declined", "no")]);
  const owner = eventParts([], [
    guest("hosted", "maybe"),
    guest("both", "yes"),
    guest("owner-declined", "no"),
    guest("viewer-declined", "yes"),
    guest("owner-only", "yes"),
  ]);
  const ids = ["hosted", "both", "owner-declined", "viewer-declined", "owner-only", "both"];
  assert.deepEqual(eventIdsBothInvited(ids, viewer, owner), ["hosted", "both"]);
});

// ── The next event with each friend ──────────────────────────

const TODAY = "2026-12-13";
const event = (id: string, eventDate: string | null): SharedEvent => ({
  id,
  title: id,
  eventType: "birthday",
  eventDate,
  time: null,
  href: `/e/${id}`,
});
const friend = (name: string, guests: PartGuestRow[], hosting: string[] = []) => ({
  person: { public_id: name.toLowerCase(), full_name: name },
  parts: eventParts(hosting, guests),
});
/** "dinner: Glinda, Oz", soonest first. */
const summary = (...args: Parameters<typeof nextEventsTogether>) =>
  nextEventsTogether(...args).map((e) => `${e.id}: ${e.friends.map((f) => f.full_name).join(", ")}`);

test("each friend's next event shows once, with every friend going to it", () => {
  const events = [event("late", "2027-03-01"), event("party", "2027-01-22"), event("dinner", "2026-12-20")];
  const viewer = eventParts(["party"], [guest("dinner", "yes"), guest("late", "yes")]);
  const friends = [
    // Glinda's next is the dinner. She's still named on the party, which is Oz's next.
    friend("Glinda", [guest("dinner", "yes"), guest("party", "yes"), guest("late", "yes")]),
    friend("Oz", [guest("late", "yes")], ["party"]),
    friend("Dorothy", [guest("dinner", "yes")]),
  ];
  // "late" is nobody's next, so it's left out.
  assert.deepEqual(summary(events, viewer, friends, TODAY), ["dinner: Glinda, Dorothy", "party: Glinda, Oz"]);
});

test("a maybe, a no or no reply isn't an event together, on either side", () => {
  const events = [event("a", "2026-12-20"), event("b", "2026-12-21"), event("c", "2026-12-22"), event("d", "2026-12-23")];
  const viewer = eventParts([], [guest("a", "yes"), guest("b", "yes"), guest("c", "yes"), guest("d", "maybe")]);
  const friends = [friend("Oz", [guest("a", "maybe"), guest("b", "pending"), guest("c", "no"), guest("d", "yes")])];
  assert.deepEqual(summary(events, viewer, friends, TODAY), []);
});

test("today's event counts, and a past one or one with no date doesn't", () => {
  const events = [event("past", "2026-12-12"), event("undated", null), event("today", TODAY)];
  const ids = events.map((e) => e.id);
  assert.deepEqual(summary(events, eventParts(ids, []), [friend("Oz", [], ids)], TODAY), ["today: Oz"]);
  assert.deepEqual(summary(events.slice(0, 2), eventParts(ids, []), [friend("Oz", [], ids)], TODAY), []);
});

test("with no friends going, nothing shows", () => {
  const viewer = eventParts(["a"], []);
  assert.deepEqual(nextEventsTogether([event("a", "2026-12-20")], viewer, [], TODAY), []);
  assert.deepEqual(nextEventsTogether([event("a", "2026-12-20")], viewer, [friend("Oz", [guest("b", "yes")])], TODAY), []);
});
