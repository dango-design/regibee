---
paths:
  - "src/lib/sent-email*"
  - "src/lib/plain-event-links*"
  - "src/lib/guest-sent-emails*"
  - "src/components/sent-email*"
  - "src/components/guest-details-dialog*"
  - "src/components/message-timeline*"
  - "src/components/day-before-dialog*"
  - "src/lib/message-timeline*"
  - "mobile/src/app/event-day-before*"
  - "src/lib/email.ts"
  - "src/lib/email-templates.ts"
  - "src/lib/event-sends-server.ts"
  - "src/lib/event-message-server.ts"
  - "src/lib/event-change-server.ts"
  - "src/lib/event-reminders-server.ts"
  - "src/lib/actions/event-sends.ts"
  - "src/lib/actions/email-previews.ts"
  - "src/app/api/event-card/**"
  - "mobile/src/app/event-email*"
  - "mobile/src/components/event/email-preview*"
---

# Sent emails

The Messages tab and when each email goes are in [event-messages-and-sends.md](event-messages-and-sends.md).

## Copies of sent emails

- A host who opens a sent email sees what the guest got, whatever has changed on the event since. Regibee keeps the finished email when it goes: invitations, save the dates, reminders, messages, the email about a new date, time or place, and the day-before reminder (`keepSentEmails` in `src/lib/sent-emails-server.ts`).
- Each guest's email is built twice, by the same function: once to send, and once for the copy, with plain links in place of the guest's own and a random slot for the name in the greeting (`guestInvitationHtml`, `oneMessageHtml`, `eventChangeEmail`, `dayBeforeReminderEmail` in `src/lib/email.ts`). Guests whose copies come out the same share a row in `event_email_copies` (`20261220053130_save_event_emails.sql`). `event_email_copy_guests` says which one each guest got, and the name it greeted. So an email that differs by the address or by what a guest signed up for gets a row of its own, with no rule for either.
- Never put a guest's RSVP link, gift link, calendar file or the open-tracking image in a copy. A new link in one of these emails that belongs to the guest needs its plain version in the copy, the one that works for anyone with the event's link: `/e/<slug>` with no token, `sendGiftsPath` and `calendarMenuUrl` without one. `e2e/sent-email-copies.spec.ts` checks for tokens.
- Copies are saved after the emails go, and only for the addresses the email went to (`to` from `sendGuestEmails`). A failure is logged and never fails the send.
- The design's usual address draws the event as it is now, so `keepDesignPicture` saves the picture as `sent-….png` in the event's folder of the public `event-images` bucket. Deleting the event deletes it (`deleteKeptPictures`). Keep it out of a subfolder: deleting an account empties only the event's own folder. A host's uploaded picture needs no copy, since a replaced one is never deleted.
- `openSentEmail` (`src/lib/actions/event-sends.ts`) loads one when someone opens it, never with the page, for the event's hosts and the support team, whose look is recorded. `previewEventSend` and `previewEventMessage` give older app builds the copy too.
- Links in an opened email work, for hosts and the support team, and open in a new tab (`SentEmailDialog`). A guest's own link would open the invitation as that guest, where a click could answer for them, so the plain ones stand in and a note beside the email says so. An email drawn on the page gets the same links from `plainEventLinks` (`src/lib/plain-event-links.ts`). A link to "#" can't be clicked: the demo's, and those in copies from before 2026-12-30, which didn't keep where they went. The previews beside a form (`EmailFrame`) and the app's keep their links off.
- An email from before copies were kept has none, and neither does one whose copy wasn't saved. The page draws it from the event as it is now, with a note that says so (`src/components/sent-email.ts`). Then the full address shows only if the guest had answered before the email went (`hadAnswered` in `src/lib/guest-sent-emails.ts`). For someone with no address, like a child, that guest is the relative whose address got the email (`readerOf`). The email about a new date, time or place can't be drawn without a copy, since the old details aren't kept, so it shows only its line.
- A new kind of email that shows on the Messages tab needs a `keepSentEmails` call.

## The day-before reminder

- It goes to guests going or maybe. While there's no RSVP deadline, or it hasn't passed, it also goes to guests who have the invitation and haven't replied (`dayBeforeAsks`, `getsDayBefore` in `src/lib/message-timeline.ts`, which the daily job, both editors and the timeline share). When the reminder to reply goes the same day, those guests get only that one.
- Its words are set. The host can add a note (`DayBeforeDialog`, `events.day_before_note`), pick how many days before the event it goes (`events.day_before_days`, 1 to 30), leave guests out or turn it off. Screens call it "Event reminder", since it doesn't always go the day before. The subject says "tomorrow" or "in 3 days" (`dayBeforeSubject`).
- Read the day with `dayBeforeDays`, never the column. When the picked day has passed, such as after the event moved closer, it goes the day before instead.
- The email has the uploaded picture, or the invitation's design, and the event's colors. Under the title it says what the guest answered (`dayBeforeReply`): the reader's own answer, or for an email about only a child with no address, the child's. Someone who hasn't replied gets the details as `eventForGuest` allows.
- When the host closed RSVPs at the deadline, the links to change an answer would open "RSVPs are closed", so the email says to reply to it instead (`closed`).
- Guests it asks to reply get `reminded_at`, as from any reminder.
