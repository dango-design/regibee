import assert from "node:assert/strict";
import { test } from "node:test";
import { emailsToGuest } from "./guest-sent-emails.ts";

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
