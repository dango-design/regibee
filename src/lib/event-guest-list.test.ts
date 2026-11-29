import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanComment, guestListName, invitationGuestList, MAX_COMMENT_LENGTH } from "./event-guest-list.ts";
import { cleanPhone, formatPhone, smsLink, textInviteMessage } from "./text-invites.ts";

const guests = [
  { id: "a", name: "Maya", rsvp_status: "yes", party_size: 3 },
  { id: "b", name: "Leo", rsvp_status: "maybe", party_size: 1 },
  { id: "c", name: "Ana", rsvp_status: "yes", party_size: 1 },
  { id: "d", name: "Sam", rsvp_status: "waitlist", party_size: 2 },
  { id: "e", name: "Kai", rsvp_status: "no", party_size: 0 },
];

test("guests on their own link see names, with themselves first", () => {
  const list = invitationGuestList(guests, { you: "c", showNames: true });
  assert.equal(list.goingCount, 4);
  assert.equal(list.waitlistCount, 2);
  assert.deepEqual(
    list.going?.map((g) => guestListName(g)),
    ["Ana (you)", "Maya +2"],
  );
  assert.deepEqual(
    list.maybe?.map((g) => g.name),
    ["Leo"],
  );
});

test("someone on the plain link sees only how many are going", () => {
  const list = invitationGuestList(guests, { you: null, showNames: false });
  assert.equal(list.going, null);
  assert.equal(list.maybe, null);
  assert.equal(list.goingCount, 4);
});

test("a comment must have words and fit", () => {
  assert.deepEqual(cleanComment("  hi  "), { body: "hi" });
  assert.ok("error" in cleanComment("   "));
  assert.ok("error" in cleanComment("x".repeat(MAX_COMMENT_LENGTH + 1)));
  assert.deepEqual(cleanComment("a\n\n\n\nb"), { body: "a\n\nb" });
});

test("phone numbers keep only digits and a leading plus", () => {
  assert.equal(cleanPhone(""), null);
  assert.equal(cleanPhone("(415) 555-0134"), "4155550134");
  assert.equal(cleanPhone("+44 20 7946 0958"), "+442079460958");
  assert.equal(cleanPhone("123"), "invalid");
  assert.equal(formatPhone("+14155550134"), "(415) 555-0134");
  assert.equal(formatPhone("+442079460958"), "+442079460958");
});

test("a text invite opens the messaging app with the guest's link", () => {
  const body = textInviteMessage({ eventTitle: "Game night", hostName: "Jo", url: "https://regibee.com/e/x?g=t" });
  assert.equal(body, "Jo invited you to Game night! RSVP here: https://regibee.com/e/x?g=t");
  assert.equal(
    textInviteMessage({ eventTitle: "Game night", hostName: null, url: "u" }),
    "You're invited to Game night! RSVP here: u",
  );
  assert.equal(smsLink("4155550134", "hi there", "ios"), "sms:4155550134&body=hi%20there");
  assert.equal(smsLink("4155550134", "hi", "android"), "sms:4155550134?body=hi");
  assert.equal(smsLink(null, "hi", "ios"), "sms:&body=hi");
});
