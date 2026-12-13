---
paths:
  - "src/lib/event-sends*"
  - "src/lib/event-updates*"
  - "src/lib/event-email*"
  - "src/lib/event-reminders-server.ts"
  - "src/lib/email-tracking*"
  - "src/lib/email-bounces*"
  - "src/lib/guest-opens*"
  - "src/lib/guest-emails*"
  - "src/lib/send-undo*"
  - "src/lib/email.ts"
  - "src/lib/invitation-page*"
  - "src/lib/events-page*"
  - "src/lib/actions/events.ts"
  - "src/lib/actions/event-sends.ts"
  - "src/lib/actions/event-messages.ts"
  - "src/app/api/webhooks/resend/**"
  - "src/app/api/email/**"
  - "src/app/api/event-card/**"
  - "src/app/api/cron/event-reminders/**"
  - "src/app/api/cron/gift-holds/**"
  - "src/assets/fonts/card/**"
  - "src/components/event-send-composer*"
  - "src/components/event-outbox*"
  - "src/components/change-notice-dialog*"
  - "src/components/event-guest-manager*"
  - "src/components/guest-todos*"
  - "src/components/guest-table*"
  - "src/components/save-the-date-notice*"
  - "mobile/src/app/event-send*"
  - "mobile/src/app/event-email*"
  - "mobile/src/app/event-form*"
  - "mobile/src/lib/event-sends-data.ts"
  - "mobile/src/components/event/sends-panel*"
  - "mobile/src/components/event/messages-panel*"
  - "mobile/src/components/event/email-preview*"
  - "mobile/src/components/event/guest-todos*"
  - "mobile/src/components/event/guest-row.tsx"
  - "mobile/src/components/event/guests-panel*"
  - "mobile/src/components/event/cancel-event*"
  - "e2e/event-sends*"
  - "e2e/rsvp-and-messages*"
---

# Emails, messages and updates to guests

## Updates, messages and invitation emails

- Saving a new date, time or place emails nobody. The website and the app send `notifyGuests: "ask"`, and `updateEvent` hands back `change` (what changed, the old details, and how many each choice emails) when someone already has the invitation. The page then asks whether to tell guests: going and maybe, those plus guests who were sent the invitation and haven't answered, or everyone invited including people who said no (`CHANGE_AUDIENCES` in `src/lib/event-updates.ts`). Send calls `sendEventChange`, which emails them and posts the change line on the invitation. "Don't send" does neither. The website's prompt is `ChangeNoticeDialog` (`src/components/change-notice-dialog.tsx`); the app's is in `mobile/src/components/event/change-notice.tsx`. Both show the email before it goes (`previewEventChange`). An older app build sends `notifyGuests: "true"` from a box on its form, which still emails right away.
- "Updates from the host" on the invitation are rows in `event_messages`: a message a host wrote, or the line Regibee writes when the date, time or place changes. A host can edit one's words or delete it, on the event's page and in the app (`editEventUpdate`, `deleteEventUpdate` in `src/lib/actions/event-messages.ts`). Neither emails anyone or changes an email already sent. Deleting sets `removed_at` and keeps the row, so it still counts toward the five messages a day. Any new read of `event_messages` that shows updates must leave removed rows out.
- A change line shows only on the own link of a guest who answered before the change (`updatesForGuest` in `src/lib/event-updates.ts`). Everyone else, the plain link included, only needs the details as they are now, which the invitation already shows; a guest who answers again after a change has seen the new details. The host's messages show as before.
- The updates are kept small. On a guest's own link, an update from before their last visit (`last_opened_at`, read before this visit is recorded) is marked `earlier` and folds behind an "N earlier updates" line, on the website and in the app.
- A host messages guests by their answer (`MESSAGE_AUDIENCES` in `src/lib/event-updates.ts`, shared with the phone app): everyone going, going and maybe, maybe, no reply yet, waitlist, can't go, or everyone who hasn't said no. "No reply yet" leaves out guests who were never sent the invitation and never opened their link. A host can also message one guest, from the envelope on the guest's row on the website or Message in the guest's details in the app (`sendEventMessage` with a `guestId`, saved with `audience = 'guest'` and `guest_id`). All of them share the five messages a day, and emails to typed-in addresses go through `reserveEmails`. A guest with no email address can't get one: the dialog says how many in the audience will. The email shows beside the form as it's typed, unless nobody would be emailed.
- A message to everyone going, going and maybe, or everyone who hasn't said no shows on the invitation for anyone with its link. A message to a narrower audience shows only on the own links of guests who are in that audience now, and one to a single guest only on that guest's link (`updateShowsTo`). The loader strips who it was for before anything reaches the page. A message to "No reply yet" or to one guest who hasn't replied sets their `reminded_at`, so the automatic RSVP reminder doesn't follow it.
- The guest list's Remind button opens the composer as a reminder (see "Sending to guests"), for invited guests with an email address who haven't replied and weren't reminded in the last day (`remindableGuests`). Older app builds call `sendEventReminders`, which sends the same reminder at once, with the host's note on top (`DEFAULT_REMINDER_NOTE`). The automatic RSVP reminder three days before the reply-by date (`processRsvpReminders`) skips anyone reminded in the last two days, by either, and guests invited in person or by mail.
- For each guest who hasn't replied, the host's guest list shows how far they got, furthest first: "Viewed invite" (opened their own link), "Opened email", "Delivered" or "Not opened yet", with "Email bounced" in red. Filters under "No reply" pick each one, the CSV has the dates, and the guest's dialog lists every step with its date (`seenState`, `guestTimeline` in `src/lib/guest-opens.ts`, which the phone app shares). Only hosts see it, and nothing about it goes to PostHog.
- Viewing the invite: `loadInvitationPage` records `event_guests.first_opened_at` and `last_opened_at` after the page is sent, when a guest opens their own link on the website or in the app (`recordGuestOpen` in `src/lib/guest-opens-server.ts`). It skips the event's hosts, the support team, link previews (iMessage makes one on the sender's phone when a host texts the link) and prefetches (`countsAsOpen`). An email scanner that follows links for a guest's mail server can still count as an open.
- Invitation emails: invitations and reminders are tracked in full (`src/lib/email-tracking.ts`). Every other email to an event guest is tracked only for bounces (see the next bullet). Each ends with a 1x1 image at `/api/email/open/<guest id>.gif`; the first load sets `email_opened_at`. It names the guest's id, not the RSVP token, since image proxies log the addresses they load. Apple Mail and some others load every image when the email arrives, so "Opened email" is a hint, and the page says so. Each email also carries Resend tags (`kind`, `guest_id`, and `send_id` for an email from a send), and the image names the send too (`?s=<send id>`), so the send's history in `event_send_guests` gets the delivery and the open. Resend sends them back to `/api/webhooks/resend`, which sets `email_delivered_at` or `email_bounced_at` (each clears the other), and `email_opened_at` from Resend's own open tracking. It skips an event for an address the guest no longer has. A new send clears an old bounce, and a host changing the guest's address clears all three (`20261204000437_invitation_email_tracking.sql`).
- After a guest's address bounces twice in a row, Regibee stops emailing it, unless the host turns on "Keep emailing addresses that bounce" in the event's RSVP settings (`events.retry_bounced_emails`). The rule is in `src/lib/email-bounces.ts`, which the phone app shares. Every email to an event guest carries Resend tags: an invitation names the guest, and any other the event (`guestEmailTags`), and the webhook finds the guest by the address. Each bounce adds one to `event_guests.email_bounces`, once per email, and a delivery sets it back to 0 (`20261204090940_email_bounce_limit.sql`). A trigger clears it, with the rest of the tracking, when the guest's address changes. Every guest email sender in `src/lib/email.ts` and `src/lib/event-email.ts` skips stopped addresses (`withoutStopped` in `src/lib/email-bounces-server.ts`), so a new one must too. The recipient rules in `src/lib/event-updates.ts` (`messageRecipients`, `changeRecipients`, `cancellationRecipients`) skip guests with `email_stopped`, so the message, change, cancel and delete actions pass guests through `withStopped` first, and the invite and reminder actions leave them out too, so every count is right. The host's loader sets `email_stopped` on each guest for the pages, and each send dialog says how many it skips (`stoppedNotice`, `skippedForBounces`). A stopped guest has no Message button. The guest list shows "Email stopped" and the guest's details say why. Resend won't send to an address that hard-bounced on any of our emails, whatever the host chose; those come back as `email.suppressed` and count as bounces.
- The webhook needs setting up once: in Resend's dashboard, under Webhooks, add `https://www.regibee.com/api/webhooks/resend` with the events `email.delivered`, `email.bounced`, `email.failed`, `email.suppressed` and `email.opened`, then copy its signing secret into Vercel as `RESEND_WEBHOOK_SECRET` for production and redeploy. Until then the route answers 503 and guests go from "Not opened yet" straight to "Opened email" or "Viewed invite". Preview deploys share production's database, so give them the secret only if Resend sends to their URL too.

## Sending to guests

- Adding a guest never emails them. A host picks guests on the guest list (Send invitations, Remind, or Select → Email) and the composer opens for those guests (`EventSendComposer`, `src/components/event-send-composer.tsx`). The rules and their tests are in `src/lib/event-sends.ts`, which the phone app shares. Sending is in `src/lib/event-sends-server.ts`, and the actions in `src/lib/actions/event-sends.ts`.
- A send is an invitation, a save the date or a reminder, kept in `event_sends` (`20261205083753_event_sends.sql`) with its own wording (`SendContent`): subject, message, the picture on top, the greeting, and switches for the date and place, the reply-by line, the gift line, and the sign-up and gift exchange lines. Changing the event later doesn't change a send already saved. Read content with `cleanSendContent`, which drops what the event can't show. A new send starts from the latest one of its kind the host sent.
- "Please reply by" shows only when the event has a reply-by date and the send's `replyBy` switch is on. The date still drives the automatic reminder and closing RSVPs when the line is off.
- The picture on top is the uploaded picture, the invitation's design, or nothing. The design is drawn on the server as a PNG (`src/app/api/event-card/[file]/route.tsx`), from the same color, pattern, icon and font as the invitation's band. Its address names the event's id, not its link, and `v` changes with the design (`designCardUrl`), so it's cached for good. It reads `.ttf` fonts from `src/assets/fonts/card`, which `next.config.ts` adds to the function. A new title font needs a `.ttf` there too.
- Who a send reaches is `sendAudience`: it skips guests invited in person or by mail, guests with no email or one Regibee stopped emailing, and for a reminder, guests who replied or got one in the last day. An invitation can go again to a guest who already has one. The composer says how many it skips and why (`skippedLines`).
- A send to go now waits `SEND_UNDO_SECONDS` (10, or 1 in the end-to-end tests) so the host can undo it: the page shows Undo, then calls `deliverEventSend`. A scheduled send waits for its `send_at`. The hourly cron job delivers anything due, including a send whose page closed during the wait (`processDueSends`). `deliverSend` claims a row before it emails anyone, so nothing goes twice. The emails count against the sender's daily allowance when they go, not when they're saved.
- A sent invitation sets `invited_at`, a save the date `save_the_date_at`, a reminder `reminded_at`, and each guest it reached gets a row in `event_send_guests` with how their email went. A guest with a save the date and no invitation sees "Save the date" in place of the RSVP form on their own link (`waitingForInvitation`). The guest list says what each guest was sent (`guestSendState`).
- A host can mark a guest invited in person or by mail (`event_guests.invite_method`, `setGuestInviteMethod`). They count as invited, and sends and the reminders skip them.
- The Messages tab lists sends above the host's messages (`EventOutbox`, `src/components/event-outbox.tsx`): scheduled and drafts first, then sent ones with how many were delivered and opened. A draft opens in the composer; a scheduled send can go back to being a draft. The automatic reminder before the reply-by date is saved as a send too, marked as sent by Regibee.
- The phone app has the same composer (`mobile/src/app/event-send.tsx`), opened from its guest list, with a preview from `previewEventSend`, since the email template can't be shared. Its Messages section lists sends (`mobile/src/components/event/sends-panel.tsx`), and a sent one opens in `mobile/src/app/event-email.tsx`. On an older server without `sendSetup`, the app keeps its old buttons.
- Older app builds and a guest's own "Send invitation" call `sendEventInvites`, which sends at once with the look and words of the latest invitation, and saves it as a send. The demo has no composer: without `sendSetup`, the guest list's buttons send at once as before.
