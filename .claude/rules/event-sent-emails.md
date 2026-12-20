---
paths:
  - "src/lib/sent-email*"
  - "src/lib/guest-sent-emails*"
  - "src/components/sent-email*"
  - "src/components/guest-details-dialog*"
  - "src/components/message-timeline*"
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
- Each guest's email is built twice, by the same function: once to send, and once for the copy, with "#" for the guest's own links and a random slot for the name in the greeting (`guestInvitationHtml`, `oneMessageHtml`, `eventChangeEmail`, `dayBeforeReminderEmail` in `src/lib/email.ts`). Guests whose copies come out the same share a row in `event_email_copies` (`20261220053130_save_event_emails.sql`). `event_email_copy_guests` says which one each guest got, and the name it greeted. So an email that differs by the address or by what a guest signed up for gets a row of its own, with no rule for either.
- Never put a guest's RSVP link, gift link, calendar file or the open-tracking image in a copy. A new link in one of these emails that belongs to the guest needs "#" in its copy. `e2e/sent-email-copies.spec.ts` checks for tokens.
- Copies are saved after the emails go, and only for the addresses the email went to (`to` from `sendGuestEmails`). A failure is logged and never fails the send.
- The design's usual address draws the event as it is now, so `keepDesignPicture` saves the picture as `sent-….png` in the event's folder of the public `event-images` bucket. Deleting the event deletes it (`deleteKeptPictures`). Keep it out of a subfolder: deleting an account empties only the event's own folder. A host's uploaded picture needs no copy, since a replaced one is never deleted.
- `openSentEmail` (`src/lib/actions/event-sends.ts`) loads one when someone opens it, never with the page, for the event's hosts and the support team, whose look is recorded. `previewEventSend` and `previewEventMessage` give older app builds the copy too.
- An email from before copies were kept has none, and neither does one whose copy wasn't saved. The page draws it from the event as it is now, with a note that says so (`src/components/sent-email.ts`). Then the full address shows only if the guest had answered before the email went (`hadAnswered` in `src/lib/guest-sent-emails.ts`). For someone with no address, like a child, that guest is the relative whose address got the email (`readerOf`). The email about a new date, time or place can't be drawn without a copy, since the old details aren't kept, so it shows only its line.
- A new kind of email that shows on the Messages tab needs a `keepSentEmails` call.
