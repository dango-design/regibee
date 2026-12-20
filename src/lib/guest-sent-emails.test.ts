import assert from "node:assert/strict";
import { test } from "node:test";
import { emailsToGuest, hadAnswered, readerOf } from "./guest-sent-emails.ts";

type Args = Parameters<typeof emailsToGuest>;
const guest = (id: string, more: object = {}) =>
  ({ id, name: id, email: `${id}@example.com`, rsvp_status: "pending", invited_at: null, reminded_at: null, ...more }) as unknown as Args[0];
const send = (id: string, more: object = {}) =>
  ({ id, kind: "invitation", status: "sent", guestIds: ["maria"], sendAt: null, sentAt: "2026-12-01T10:00:00Z", createdAt: "2026-12-01T09:00:00Z", content: { subject: "" }, results: { maria: "opened" }, ...more }) as unknown as Args[2][number];
const message = (id: string, more: object = {}) =>
  ({ id, kind: "message", subject: "Parking", recipients: 1, guest_ids: ["maria"], created_at: "2026-12-05T10:00:00Z", ...more }) as unknown as Args[3][number];

const maria = guest("maria", { household_id: "f" });
const sofia = guest("sofia", { household_id: "f", email: null });
const boq = guest("boq");
const everyone = [maria, sofia, boq];

test("lists the emails a guest got, oldest first", () => {
  const sends = [
    send("note", { kind: "message", content: { subject: "Parking" }, sentAt: "2026-12-04T10:00:00Z" }),
    send("invite"),
    send("draft", { status: "draft" }),
    send("later", { status: "scheduled" }),
  ];
  const messages = [message("same", { send_id: "note" }), message("old"), message("change", { kind: "change", created_at: "2026-12-06T10:00:00Z" })];
  assert.deepEqual(
    emailsToGuest(maria, everyone, sends, messages).map((e) => [e.id, e.label]),
    [["invite", "Invitation sent"], ["note", "Message sent: Parking"], ["old", "Message sent: Parking"], ["change", "New details sent"]],
  );
});

test("leaves out emails that skipped the guest, or went to nobody", () => {
  assert.deepEqual(emailsToGuest(boq, everyone, [send("invite", { guestIds: ["maria", "boq"] })], [message("old")]), []);
  assert.deepEqual(emailsToGuest(maria, everyone, [], [message("posted", { recipients: 0 })]), []);
});

test("a person with no address counts the ones sent through their family", () => {
  const invite = send("invite", { results: { maria: "delivered", sofia: "sent" } });
  assert.deepEqual(emailsToGuest(sofia, everyone, [invite], []).map((e) => e.id), ["invite"]);
});

test("a message to one guest names them by id alone when it's older", () => {
  const note = message("one", { guest_id: "maria", guest_ids: null });
  assert.deepEqual(emailsToGuest(maria, everyone, [], [note]).map((e) => e.id), ["one"]);
  assert.deepEqual(emailsToGuest(boq, everyone, [], [note]), []);
});

test("a sent email goes by the answer the guest had when it went", () => {
  const invite = { kind: "invitation", sentAt: "2026-12-02T10:00:00Z" } as const;
  assert.equal(hadAnswered({ rsvp_status: "pending", responded_at: null }, invite), false);
  assert.equal(hadAnswered({ rsvp_status: "yes", responded_at: "2026-12-01T10:00:00Z" }, invite), true);
  // Answered, or changed their answer, after it went.
  assert.equal(hadAnswered({ rsvp_status: "yes", responded_at: "2026-12-03T10:00:00Z" }, invite), false);
  assert.equal(hadAnswered({ rsvp_status: "yes", responded_at: null }, invite), false);
  // One that hasn't gone yet goes by the answer they have now.
  assert.equal(hadAnswered({ rsvp_status: "yes", responded_at: "2026-12-03T10:00:00Z" }, { ...invite, sentAt: null }), true);
  assert.equal(hadAnswered({ rsvp_status: "no", responded_at: "2026-12-01T10:00:00Z" }, { ...invite, kind: "reminder" }), false);
});

test("a child's email is read by the relative it went to", () => {
  const kid = guest("sofia", { household_id: "f", email: null, is_kid: true });
  const family = [kid, maria, boq];
  // The host picked both.
  assert.deepEqual(readerOf(kid, family, ["sofia", "maria"]), { to: maria, greeting: "maria and sofia" });
  // The host picked only the child, so the send names nobody else.
  assert.deepEqual(readerOf(kid, family, ["sofia"]), { to: maria, greeting: "maria and sofia" });
  // Opened from Maria, whose email covers the child only when the child was in the send.
  assert.deepEqual(readerOf(maria, family, ["sofia", "maria"]), { to: maria, greeting: "maria and sofia" });
  assert.deepEqual(readerOf(maria, family, ["maria"]), { to: maria, greeting: "maria" });
});

test("a relative the send is recorded as reaching comes before one it isn't", () => {
  const kid = guest("sofia", { household_id: "f", email: null, is_kid: true });
  const luis = guest("luis", { household_id: "f" });
  assert.equal(readerOf(kid, [luis, maria, kid], ["sofia", "maria"]).to.id, "maria");
});

test("a guest with an address, or nobody to reach them through, reads their own email", () => {
  assert.deepEqual(readerOf(boq, everyone, ["boq"]), { to: boq, greeting: "boq" });
  const alone = guest("alone", { email: null });
  assert.deepEqual(readerOf(alone, [...everyone, alone], ["alone"]), { to: alone, greeting: "alone" });
  // An address the host can't see still gets the email.
  const hidden = guest("hidden", { email: null, email_hidden: true, household_id: "f" });
  assert.equal(readerOf(hidden, [maria, hidden], ["hidden"]).to.id, "hidden");
});
