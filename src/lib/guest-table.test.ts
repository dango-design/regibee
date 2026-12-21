import { test } from "node:test";
import assert from "node:assert/strict";
import {
  familySeenCounts,
  familySeenState,
  familySendCell,
  familySharedFacts,
  gridSends,
  guestCounts,
  notSentGuests,
  guestProgress,
  guestTodos,
  lastSent,
  matchesSearch,
  nextSort,
  peopleText,
  reachedVia,
  sendCell,
  sendResult,
  sortGuests,
  type GridSend,
  type TableGuest,
} from "./guest-table.ts";
import { SEEN_LABELS } from "./guest-opens.ts";
import { newQuestion, presetQuestion } from "./rsvp-questions.ts";

const nov3 = "2026-11-03T10:00:00Z";
const nov24 = "2026-11-24T10:00:00Z";
const dec5 = "2026-12-05T10:00:00Z";
const now = Date.parse("2026-12-08T10:00:00Z");

function guest(over: Partial<TableGuest> & { name: string }): TableGuest {
  return {
    id: over.name,
    email: `${over.name.toLowerCase()}@example.com`,
    rsvp_status: "pending",
    party_size: 1,
    kids_count: 0,
    invited_at: null,
    reminded_at: null,
    ...over,
  };
}

test("last sent names the latest thing a guest got, with its date", () => {
  assert.deepEqual(lastSent(guest({ name: "A" })), { label: "Not sent", at: null, none: true });
  assert.equal(lastSent(guest({ name: "A", save_the_date_at: nov3 })).label, "Save the date");
  assert.deepEqual(lastSent(guest({ name: "A", save_the_date_at: nov3, invited_at: nov24 })), { label: "Invitation", at: nov24, none: false });
  assert.deepEqual(lastSent(guest({ name: "A", invited_at: nov24, reminded_at: dec5 })), { label: "Reminder", at: dec5, none: false });
  assert.equal(lastSent(guest({ name: "A", email: null, phone: "5035550142", invited_at: nov24 })).label, "Text");
  assert.equal(lastSent(guest({ name: "A", invite_method: "mail", invited_at: nov24 })).label, "By mail");
  assert.equal(lastSent(guest({ name: "A", added_by_guest: true, rsvp_status: "yes" })).label, "From the event link");
});

test("the line under the RSVP follows how far a guest who hasn't replied got, and only a bounce after", () => {
  assert.equal(guestProgress(guest({ name: "A" }), SEEN_LABELS, "Email stopped"), null);
  assert.deepEqual(guestProgress(guest({ name: "A", invited_at: nov24, first_opened_at: nov24 }), SEEN_LABELS, "Email stopped"), {
    state: "opened",
    label: "Viewed invite",
    tone: "strong",
  });
  assert.equal(
    guestProgress(guest({ name: "A", invited_at: nov24, email_bounced_at: nov24, email_stopped: true }), SEEN_LABELS, "Email stopped")?.label,
    "Email stopped",
  );
  // Once they've answered, only a bounce or a stopped address matters: later emails won't reach them.
  assert.equal(guestProgress(guest({ name: "A", rsvp_status: "yes", invited_at: nov24, responded_at: dec5, first_opened_at: dec5 }), SEEN_LABELS, "x"), null);
  assert.equal(
    guestProgress(guest({ name: "A", rsvp_status: "yes", invited_at: nov24, email_delivered_at: nov24, email_opened_at: dec5 }), SEEN_LABELS, "x"),
    null,
  );
  assert.equal(guestProgress(guest({ name: "A", rsvp_status: "no", invited_at: nov24, email_bounced_at: nov24 }), SEEN_LABELS, "x")?.tone, "error");
  assert.equal(
    guestProgress(guest({ name: "A", rsvp_status: "yes", invited_at: nov24, email_bounced_at: dec5, email_stopped: true }), SEEN_LABELS, "Email stopped")?.label,
    "Email stopped",
  );
  assert.equal(guestProgress(guest({ name: "A", rsvp_status: "yes", added_by_guest: true, responded_at: dec5 }), SEEN_LABELS, "x"), null);
  // A guest who answered from the event link can still bounce on a host's message.
  assert.equal(
    guestProgress(guest({ name: "A", rsvp_status: "yes", added_by_guest: true, responded_at: dec5, email_bounced_at: dec5 }), SEEN_LABELS, "x")?.state,
    "bounced",
  );
});

test("sorting by a column keeps ties in the list's order, and a third click goes back to it", () => {
  const list = [
    guest({ name: "Cy", rsvp_status: "no" }),
    guest({ name: "Al", rsvp_status: "yes", party_size: 2 }),
    guest({ name: "Bo", rsvp_status: "pending" }),
    guest({ name: "Di", rsvp_status: "yes", party_size: 4 }),
  ];
  assert.deepEqual(sortGuests(list, { key: "name", dir: "asc" }).map((g) => g.name), ["Al", "Bo", "Cy", "Di"]);
  assert.deepEqual(sortGuests(list, { key: "rsvp", dir: "asc" }).map((g) => g.name), ["Al", "Di", "Bo", "Cy"]);
  assert.deepEqual(sortGuests(list, { key: "people", dir: "desc" }).map((g) => g.name), ["Di", "Al", "Cy", "Bo"]);
  assert.deepEqual(sortGuests(list, null).map((g) => g.name), ["Cy", "Al", "Bo", "Di"]);

  assert.deepEqual(nextSort(null, "name"), { key: "name", dir: "asc" });
  assert.deepEqual(nextSort({ key: "name", dir: "asc" }, "name"), { key: "name", dir: "desc" });
  assert.equal(nextSort({ key: "name", dir: "desc" }, "name"), null);
  assert.deepEqual(nextSort({ key: "name", dir: "asc" }, "sent"), { key: "sent", dir: "desc" });
});

test("the RSVP sort orders each answer by the line under it, furthest first", () => {
  const list = [
    guest({ name: "Bounced", invited_at: nov24, email_bounced_at: nov24 }),
    guest({ name: "Going bounced", rsvp_status: "yes", invited_at: nov24, email_bounced_at: dec5 }),
    guest({ name: "Not sent" }),
    guest({ name: "Delivered", invited_at: nov24, email_delivered_at: nov24 }),
    guest({ name: "Going", rsvp_status: "yes", invited_at: nov24 }),
    guest({ name: "Viewed", invited_at: nov24, first_opened_at: dec5 }),
  ];
  assert.deepEqual(sortGuests(list, { key: "rsvp", dir: "asc" }).map((g) => g.name), [
    "Going bounced",
    "Going",
    "Viewed",
    "Delivered",
    "Bounced",
    "Not sent",
  ]);
});

test("grouped alphabetical sorting treats each family as one unit and ignores a leading 'The '", () => {
  const list = [
    guest({ name: "Zoe Smith" }),
    guest({ id: "g-luis", name: "Luis Garcia", household_id: "fam-g", household_name: "The Garcias", household_position: 1 }),
    guest({ name: "Bob Adams" }),
    guest({ id: "g-maria", name: "Maria Garcia", household_id: "fam-g", household_name: "The Garcias", household_position: 0 }),
    guest({ id: "g-alex", name: "Alex Garcia", household_id: "fam-g", household_name: "The Garcias", household_position: 2 }),
    guest({ id: "c-zoe", name: "Zoe Chen", household_id: "fam-c", household_position: 0 }),
    guest({ id: "c-aaron", name: "Aaron Chen", household_id: "fam-c", household_position: 1 }),
  ];

  // Unsorted: families sit together in family order, grouped or not.
  const together = ["Zoe Smith", "Maria Garcia", "Luis Garcia", "Alex Garcia", "Bob Adams", "Zoe Chen", "Aaron Chen"];
  assert.deepEqual(sortGuests(list, null, { groupFamilies: true }).map((g) => g.name), together);
  assert.deepEqual(sortGuests(list, null, { groupFamilies: false }).map((g) => g.name), together);
  // An order the host set by hand stays as it is once families aren't grouped.
  assert.deepEqual(
    sortGuests(list, null, { groupFamilies: false, manualOrder: true }).map((g) => g.name),
    list.map((g) => g.name),
  );
  assert.deepEqual(sortGuests(list, null, { groupFamilies: true, manualOrder: true }).map((g) => g.name), together);

  // Grouped A-Z: "Bob Adams", "The Garcias" (under G, members kept in household_position order), "Zoe & Aaron" (under Z), "Zoe Smith".
  assert.deepEqual(
    sortGuests(list, { key: "name", dir: "asc" }, { groupFamilies: true }).map((g) => g.name),
    ["Bob Adams", "Maria Garcia", "Luis Garcia", "Alex Garcia", "Zoe Chen", "Aaron Chen", "Zoe Smith"],
  );
  // Grouped Z-A reverses unit order while preserving member order inside each family.
  assert.deepEqual(
    sortGuests(list, { key: "name", dir: "desc" }, { groupFamilies: true }).map((g) => g.name),
    ["Zoe Smith", "Zoe Chen", "Aaron Chen", "Maria Garcia", "Luis Garcia", "Alex Garcia", "Bob Adams"],
  );
  // Flat A-Z sorts every individual regardless of family.
  assert.deepEqual(
    sortGuests(list, { key: "name", dir: "asc" }, { groupFamilies: false }).map((g) => g.name),
    ["Aaron Chen", "Alex Garcia", "Bob Adams", "Luis Garcia", "Maria Garcia", "Zoe Chen", "Zoe Smith"],
  );
  // Filtered subset still sorts by the full family's name when `everyone` is provided.
  const onlyLuisAndHugo = [list[1], guest({ name: "Hugo Bell" })];
  assert.deepEqual(
    sortGuests(onlyLuisAndHugo, { key: "name", dir: "asc" }, { groupFamilies: true, everyone: list }).map((g) => g.name),
    ["Luis Garcia", "Hugo Bell"],
  );
});

test("grouped sorting on RSVP, Last sent and People aggregates each family", () => {
  const list = [
    // Mixed family: one Going + one Can't go; invited dec5 + child not invited; one opened + one bounced.
    guest({
      id: "m1",
      name: "Mom",
      household_id: "fam-mix",
      household_position: 0,
      rsvp_status: "yes",
      party_size: 1,
      invited_at: dec5,
      first_opened_at: dec5,
    }),
    guest({
      id: "m2",
      name: "Dad",
      household_id: "fam-mix",
      household_position: 1,
      rsvp_status: "no",
      party_size: 0,
      invited_at: nov24,
      email_bounced_at: nov24,
    }),
    guest({
      id: "m3",
      name: "Kid",
      household_id: "fam-mix",
      household_position: 2,
      rsvp_status: "yes",
      party_size: 1,
      email: null,
      invited_at: null,
    }),
    // Solo Maybe, invited nov24, opened invite.
    guest({
      id: "s1",
      name: "Solo",
      rsvp_status: "maybe",
      party_size: 1,
      invited_at: nov24,
      first_opened_at: nov24,
    }),
    // Pending family: one viewed invite + child with no email; invited nov3.
    guest({
      id: "p1",
      name: "Pat",
      household_id: "fam-pend",
      household_position: 0,
      rsvp_status: "pending",
      party_size: 1,
      invited_at: nov3,
      first_opened_at: nov3,
    }),
    guest({
      id: "p2",
      name: "Pip",
      household_id: "fam-pend",
      household_position: 1,
      rsvp_status: "pending",
      party_size: 1,
      email: null,
      invited_at: null,
    }),
    // Unsent family: everyone Can't go, no emails.
    guest({
      id: "u1",
      name: "Uma",
      household_id: "fam-no",
      household_position: 0,
      rsvp_status: "no",
      party_size: 0,
      email: null,
    }),
    guest({
      id: "u2",
      name: "Uri",
      household_id: "fam-no",
      household_position: 1,
      rsvp_status: "no",
      party_size: 0,
      email: null,
    }),
  ];

  // RSVP asc: fam-mix (min=yes) -> Solo (maybe) -> fam-pend (pending) -> fam-no (no).
  assert.deepEqual(
    sortGuests(list, { key: "rsvp", dir: "asc" }, { groupFamilies: true }).map((g) => g.id),
    ["m1", "m2", "m3", "s1", "p1", "p2", "u1", "u2"],
  );
  // Last sent desc: fam-mix (dec5) -> Solo (nov24) -> fam-pend (nov3) -> fam-no (0).
  assert.deepEqual(
    sortGuests(list, { key: "sent", dir: "desc" }, { groupFamilies: true }).map((g) => g.id),
    ["m1", "m2", "m3", "s1", "p1", "p2", "u1", "u2"],
  );
  // People desc: fam-mix (2 coming) -> Solo (1 coming) -> fam-pend (0) & fam-no (0).
  assert.deepEqual(
    sortGuests(list, { key: "people", dir: "desc" }, { groupFamilies: true }).map((g) => g.id),
    ["m1", "m2", "m3", "s1", "p1", "p2", "u1", "u2"],
  );
});

test("the people column counts who's coming, and how many of a family", () => {
  assert.equal(peopleText(guest({ name: "A", rsvp_status: "yes", party_size: 4, kids_count: 2 }), 4, true), "4 · 2 children");
  assert.equal(peopleText(guest({ name: "A", rsvp_status: "yes", party_size: 4, kids_count: 2 }), 4, false), "4");
  assert.equal(peopleText(guest({ name: "A", rsvp_status: "yes", party_size: 2 }), 3, true), "2 of 3");
  assert.equal(peopleText(guest({ name: "A", rsvp_status: "no" }), 3, true), "—");
  assert.equal(peopleText(guest({ name: "A" }), 3, true), "3");
});

test("to-dos sort guests who need the host into what to do about them", () => {
  const list = [
    guest({ name: "Email" }),
    guest({ name: "Phone", email: null, phone: "5035550142" }),
    guest({ name: "Nothing", email: null }),
    guest({ name: "Bounced", invited_at: nov24, email_bounced_at: nov24 }),
    guest({ name: "Stopped", invited_at: nov24, email_bounced_at: dec5, email_stopped: true }),
    guest({ name: "Waiting", invited_at: nov24 }),
    guest({ name: "Reminded", invited_at: nov24, reminded_at: "2026-12-08T08:00:00Z" }),
    guest({ name: "Mail", invite_method: "mail" }),
    guest({ name: "Going", rsvp_status: "yes", invited_at: nov24 }),
    guest({ name: "Linked", rsvp_status: "pending", added_by_guest: true }),
  ];
  const undated = { event_date: null, rsvp_by: null, time_zone: null };
  const todos = guestTodos(list, undated, now);
  const names = (gs: TableGuest[]) => gs.map((g) => g.name);
  assert.deepEqual(names(todos.toEmail), ["Email"]);
  assert.deepEqual(names(todos.toText), ["Phone"]);
  assert.deepEqual(names(todos.noWay), ["Nothing"]);
  assert.deepEqual(names(todos.bounced), ["Bounced", "Stopped"]);
  // Bounced once is still emailed, so Remind reaches them. A stopped address isn't.
  assert.deepEqual(names(todos.remind), ["Bounced", "Waiting"]);
  assert.deepEqual(names(todos.offline), ["Mail"]);

  // Before a nudge is due, only the "…" menu offers the reminder.
  const early = guestTodos(list, { ...undated, rsvp_by: "2026-12-20" }, now);
  assert.deepEqual(names(early.remind), []);
  assert.deepEqual(names(early.remindable), ["Bounced", "Waiting"]);
});

test("the emails view has a column per send that went or will go, and a cell per guest", () => {
  const sends: GridSend[] = [
    { id: "r", kind: "reminder", status: "sent", guestIds: ["a", "b"], sendAt: null, sentAt: dec5, automatic: false, results: { a: "opened" } },
    { id: "d", kind: "invitation", status: "draft", guestIds: ["a"], sendAt: null, sentAt: null, automatic: false },
    { id: "s", kind: "save_the_date", status: "sent", guestIds: ["a"], sendAt: null, sentAt: nov3, automatic: false, results: { a: "bounced" } },
    { id: "auto", kind: "reminder", status: "scheduled", guestIds: ["b"], sendAt: "2026-12-31T10:00:00Z", sentAt: null, automatic: true },
  ];
  const columns = gridSends(sends);
  assert.deepEqual(columns.map((s) => s.id), ["s", "r", "auto"]);
  assert.equal(sendCell(columns[1], "a"), "opened");
  assert.equal(sendCell(columns[1], "b"), "skipped");
  assert.equal(sendCell(columns[1], "c"), null);
  assert.equal(sendCell(columns[2], "b"), "scheduled");
  assert.equal(sendCell(columns[2], "a"), null);
  // An older server sends no results: every guest it picked reads as skipped.
  assert.equal(sendCell({ ...columns[0], results: undefined }, "a"), "skipped");
});

test("a send's row for a guest keeps the furthest it got", () => {
  assert.equal(sendResult({ delivered_at: null, opened_at: null, bounced_at: null }), "sent");
  assert.equal(sendResult({ delivered_at: nov24, opened_at: null, bounced_at: null }), "delivered");
  assert.equal(sendResult({ delivered_at: nov24, opened_at: nov24, bounced_at: null }), "opened");
  assert.equal(sendResult({ delivered_at: null, opened_at: null, bounced_at: nov24 }), "bounced");
});

test("search matches a name, an email or a family person's name", () => {
  const g = guest({ name: "Garcia family", email: "maria@example.com" });
  assert.equal(matchesSearch(g, "garc"), true);
  assert.equal(matchesSearch(g, "MARIA@"), true);
  assert.equal(matchesSearch(g, "luis"), false);
  assert.equal(matchesSearch(g, "luis", ["Luis Garcia"]), true);
  assert.equal(matchesSearch(g, "  "), true);
});

test("familySharedFacts lifts single RSVP-wide answers, signups and messages to the family row", () => {
  const meal = presetQuestion("meal", "meal");
  const song = { ...newQuestion("text", "song"), label: "Song request" };
  const questions = [meal, song];

  const shared = familySharedFacts(
    [
      { id: "a", rsvp_status: "yes", answers: { meal: ["Chicken"], song: "Dancing Queen" }, rsvp_note: null },
      {
        id: "b",
        rsvp_status: "yes",
        answers: { meal: ["Chicken"], song: "Dancing Queen" },
        rsvp_note: "We might be 10 minutes late!",
      },
      { id: "c", rsvp_status: "no", answers: {}, rsvp_note: null },
    ],
    questions,
    { a: ["Side (Mac and cheese)"] },
  );
  // Per-person answers never lift, even when identical.
  assert.deepEqual(shared.answers, { song: "Dancing Queen" });
  assert.deepEqual(shared.signups, ["Side (Mac and cheese)"]);
  assert.deepEqual(shared.message, { text: "We might be 10 minutes late!", from: "note" });

  // Differing answers, split signups, or distinct messages stay on each member's own row.
  const split = familySharedFacts(
    [
      {
        id: "a",
        rsvp_status: "yes",
        answers: { song: "Dancing Queen" },
        message: { text: "Can't wait!", from: "rsvp" },
      },
      {
        id: "b",
        rsvp_status: "maybe",
        answers: { song: "September" },
        message: { text: "Is there parking?", from: "comment" },
      },
    ],
    questions,
    { a: ["Side (Mac and cheese)"], b: ["Dessert (Brownies)"] },
  );
  assert.deepEqual(split.answers, {});
  assert.equal(split.signups, null);
  assert.equal(split.message, null);
});

test("someone with no address, reached through a family member's email, takes how that email went", () => {
  const family = { household_id: "h1", invited_at: nov24 };
  const krystal = guest({ name: "Krystal Middendorp", ...family, first_opened_at: dec5 });
  const tully = guest({ name: "Tully Middendorp", ...family, email: null });
  const tucker = guest({ name: "Tucker", ...family, email: null });
  const loner = guest({ name: "Lone", email: null, invited_at: nov24 });
  const everyone = [krystal, tully, tucker, loner];

  assert.deepEqual(reachedVia(tully, everyone).map((g) => g.id), ["Krystal Middendorp"]);
  assert.deepEqual(reachedVia(krystal, everyone), [], "someone with an address speaks for themselves");
  assert.deepEqual(reachedVia(loner, everyone), [], "no family to go through");
  assert.deepEqual(reachedVia({ ...tully, invited_at: null }, everyone), [], "sent nothing yet");
  assert.deepEqual(reachedVia({ ...tully, invite_method: "mail" }, everyone), [], "invited by mail");
  assert.deepEqual(reachedVia({ ...tully, phone: "5035550142" }, everyone), [], "texted");

  // Without the family, Tully would read "Not opened yet".
  assert.equal(guestProgress(tully, SEEN_LABELS, "Email stopped")?.label, "Not opened yet");
  assert.deepEqual(guestProgress(tully, SEEN_LABELS, "Email stopped", everyone), {
    state: "opened",
    label: "Via Krystal",
    tone: "strong",
    detail: "Krystal: Viewed invite",
  });
  assert.equal(familySeenState(tully, everyone), "opened");
  assert.deepEqual(familySeenCounts(everyone, everyone), { opened: 3, email_opened: 0, delivered: 0, not_opened: 1, bounced: 0 });

  // Krystal answered for herself: her email still reached the rest of the family.
  const answered = { ...krystal, rsvp_status: "yes", responded_at: dec5 };
  assert.equal(guestProgress(tully, SEEN_LABELS, "x", [answered, tully])?.label, "Via Krystal");
  // Once Tully has an answer too, there's nothing to say.
  assert.equal(guestProgress({ ...tully, rsvp_status: "yes" }, SEEN_LABELS, "x", everyone), null);
  // Opening their own link beats the family's email.
  assert.equal(guestProgress({ ...tully, first_opened_at: dec5 }, SEEN_LABELS, "x", everyone)?.label, "Viewed invite");

  // Two grown-ups with addresses: the furthest either got, and both names.
  const joe = guest({ name: "Joe Middendorp", ...family, email_bounced_at: nov24 });
  const bounced = { ...krystal, first_opened_at: null, email_bounced_at: nov24, email_stopped: true };
  assert.deepEqual(guestProgress(tucker, SEEN_LABELS, "Email stopped", [bounced, joe, tucker]), {
    state: "bounced",
    label: "Via Krystal & Joe",
    tone: "error",
    detail: "Krystal & Joe: Email bounced",
  });
  assert.equal(guestProgress(tucker, SEEN_LABELS, "Email stopped", [bounced, tucker])?.detail, "Krystal: Email stopped");
  const delivered = { ...joe, email_bounced_at: null, email_delivered_at: nov24 };
  assert.equal(familySeenState(tucker, [bounced, delivered, tucker]), "delivered");
});

test("sorting by RSVP puts someone reached through family where that email got", () => {
  const family = { household_id: "h1", invited_at: nov24 };
  const krystal = guest({ name: "Krystal", ...family, first_opened_at: dec5 });
  const tully = guest({ name: "Tully", ...family, email: null });
  const other = guest({ name: "Other", invited_at: nov24, email_delivered_at: nov24 });
  const everyone = [other, tully, krystal];
  // Tully would be "Not opened yet", after Other's "Delivered", without the family.
  assert.deepEqual(sortGuests([other, tully], { key: "rsvp", dir: "asc" }).map((g) => g.id), ["Other", "Tully"]);
  assert.deepEqual(sortGuests([other, tully], { key: "rsvp", dir: "asc" }, { everyone }).map((g) => g.id), ["Tully", "Other"]);
});

test("the emails view shows someone reached through family how the family's email went", () => {
  const family = { household_id: "h1", invited_at: nov24 };
  const krystal = guest({ name: "Krystal", ...family });
  const joe = guest({ name: "Joe", ...family });
  const tully = guest({ name: "Tully", ...family, email: null });
  const everyone = [krystal, joe, tully];
  const send: GridSend = {
    id: "i",
    kind: "invitation",
    status: "sent",
    guestIds: ["Krystal", "Joe", "Tully"],
    sendAt: null,
    sentAt: nov24,
    automatic: false,
    results: { Krystal: "opened", Joe: "bounced", Tully: "sent" },
  };
  assert.deepEqual(familySendCell(send, tully, everyone), { cell: "opened", via: "via Krystal & Joe" });
  assert.deepEqual(familySendCell(send, krystal, everyone), { cell: "opened", via: null });
  assert.deepEqual(familySendCell({ ...send, results: { ...send.results, Krystal: "bounced" } }, tully, everyone), {
    cell: "bounced",
    via: "via Krystal & Joe",
  });
  // Only family members the send reached count.
  assert.deepEqual(familySendCell({ ...send, results: { Krystal: "delivered", Tully: "sent" } }, tully, everyone), {
    cell: "delivered",
    via: "via Krystal",
  });
  // No family member on the send: their own cell as it is.
  assert.deepEqual(familySendCell({ ...send, results: { Tully: "sent" } }, tully, everyone), { cell: "sent", via: null });
});

const counts = { attending: 70, maybeHeadcount: 5, no: 3, pending: 38, waitlist: 0, invited: 116, guests: 116 };

test("guestCounts splits going into adults and children, apart from the other replies and invitations", () => {
  assert.deepEqual(guestCounts({ summary: counts, kidsComing: 15, countsKids: true, spotsLeft: null, notSent: 0 }), {
    going: 70,
    split: "55 adults, 15 children",
    full: false,
    replies: [
      { count: 5, label: "maybe" },
      { count: 3, label: "can't go" },
      { count: 38, label: "no reply" },
    ],
    invitations: { sent: 116, total: 116, note: "All sent" },
  });
});

test("guestCounts leaves out the split when no child is coming or children aren't counted", () => {
  assert.equal(guestCounts({ summary: counts, kidsComing: 0, countsKids: true, spotsLeft: null, notSent: 0 }).split, null);
  assert.equal(guestCounts({ summary: counts, kidsComing: 15, countsKids: false, spotsLeft: null, notSent: 0 }).split, null);
  assert.equal(
    guestCounts({ summary: { ...counts, attending: 2 }, kidsComing: 1, countsKids: true, spotsLeft: null, notSent: 0 }).split,
    "1 adult, 1 child",
  );
});

test("guestCounts drops zeros from the other replies and puts the waitlist first", () => {
  const some = { ...counts, maybeHeadcount: 0, no: 0, waitlist: 4 };
  assert.deepEqual(guestCounts({ summary: some, kidsComing: 0, countsKids: false, spotsLeft: 0, notSent: 0 }).replies, [
    { count: 4, label: "waiting" },
    { count: 38, label: "no reply" },
  ]);
  assert.equal(guestCounts({ summary: some, kidsComing: 0, countsKids: false, spotsLeft: 0, notSent: 0 }).full, true);
  const allGoing = { ...counts, maybeHeadcount: 0, no: 0, pending: 0 };
  assert.deepEqual(guestCounts({ summary: allGoing, kidsComing: 0, countsKids: false, spotsLeft: null, notSent: 0 }).replies, []);
});

test("notSentGuests leaves out guests who answered, were invited another way or were added by a guest", () => {
  const list = [
    guest({ name: "Waiting" }),
    guest({ name: "Emailed", invited_at: nov24 }),
    guest({ name: "Answered", rsvp_status: "yes" }),
    guest({ name: "InPerson", invite_method: "in_person" }),
    guest({ name: "Brought", added_by_guest: true }),
  ];
  assert.deepEqual(notSentGuests(list).map((g) => g.name), ["Waiting"]);
});

test("guestCounts says how many invitations went out", () => {
  assert.deepEqual(guestCounts({ summary: counts, kidsComing: 0, countsKids: false, spotsLeft: null, notSent: 18 }).invitations, {
    sent: 98,
    total: 116,
    note: "18 not sent yet",
  });
  const empty = { attending: 0, maybeHeadcount: 0, no: 0, pending: 0, waitlist: 0, invited: 0, guests: 0 };
  assert.equal(guestCounts({ summary: empty, kidsComing: 0, countsKids: false, spotsLeft: null, notSent: 0 }).invitations, null);
});
