import { test } from "node:test";
import assert from "node:assert/strict";
import { BOUNCE_LIMIT, bounceNote, emailStopped, stoppedNotice } from "./email-bounces.ts";

test("an address stops after two bounces in a row", () => {
  assert.equal(BOUNCE_LIMIT, 2);
  assert.equal(emailStopped({ email_bounces: 0 }, {}), false);
  assert.equal(emailStopped({ email_bounces: 1 }, {}), false);
  assert.equal(emailStopped({ email_bounces: 2 }, {}), true);
  assert.equal(emailStopped({ email_bounces: 5 }, { retry_bounced_emails: false }), true);
  assert.equal(emailStopped({}, {}), false);
  assert.equal(emailStopped({ email_bounces: null }, {}), false);
});

test("a host who keeps emailing addresses that bounce never stops", () => {
  assert.equal(emailStopped({ email_bounces: 2 }, { retry_bounced_emails: true }), false);
  assert.equal(emailStopped({ email_bounces: 9 }, { retry_bounced_emails: true }), false);
});

test("the guest's details say when Regibee stopped, or that the last one bounced", () => {
  assert.equal(
    bounceNote({ email_stopped: true, email_bounces: 2, email_bounced_at: "2027-03-01T10:00:00Z" }),
    "Emails to this address bounced twice, so Regibee stopped sending to it. Check the address.",
  );
  assert.match(bounceNote({ email_stopped: true, email_bounces: 3 })!, /bounced 3 times/);
  assert.equal(
    bounceNote({ email_bounces: 1, email_bounced_at: "2027-03-01T10:00:00Z" }),
    "The last email bounced. Check the address, then send it again.",
  );
  // Over the limit on an event that keeps emailing: the loader doesn't mark it stopped.
  assert.equal(
    bounceNote({ email_stopped: false, email_bounces: 4, email_bounced_at: "2027-03-01T10:00:00Z" }),
    "The last email bounced. Check the address, then send it again.",
  );
  assert.equal(bounceNote({}), null);
});

test("send dialogs count the guests they skip", () => {
  assert.equal(stoppedNotice(0), "");
  assert.equal(stoppedNotice(1), "1 more won't get it: their email bounced twice.");
  assert.equal(stoppedNotice(3), "3 more won't get it: their emails bounced twice.");
  assert.equal(stoppedNotice(1, 0), "1 guest won't be emailed: their address bounced twice.");
  assert.equal(stoppedNotice(2, 0), "2 guests won't be emailed: their addresses bounced twice.");
  assert.equal(stoppedNotice(2, 4), "2 more won't get it: their emails bounced twice.");
});
