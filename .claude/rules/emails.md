---
paths:
  - "src/lib/*email*"
  - "src/lib/mailer.ts"
  - "src/lib/account-levels*"
  - "src/lib/push*"
  - "src/app/api/cron/**"
  - "src/app/auth/callback/**"
  - "supabase/auth-emails*"
  - "supabase/templates/**"
  - "supabase/config.toml"
  - "src/components/email-preview*"
  - "src/components/email-pane*"
  - "src/lib/actions/email-previews.ts"
  - "src/components/group-gift-emails*"
  - "src/lib/actions/events.ts"
  - "src/lib/actions/event-sends.ts"
  - "src/lib/actions/event-messages.ts"
  - "src/lib/actions/registry.ts"
  - "src/lib/actions/group-gifts.ts"
  - "src/lib/actions/follow-invites.ts"
  - "src/lib/*upload*"
  - "e2e/account-levels*"
  - "e2e/visitor-email-limits*"
  - "e2e/auth-email-alerts*"
  - "e2e/mailbox.ts"
---

# Emails and sending limits

## Emails

- Every email uses `emailLayout` (`src/lib/email-font.ts`): the wordmark, a white card with a heading that says what happened, and the fine print under the card. The templates are in `src/lib/email-templates.ts`, `event-email-templates.ts` and `group-gift-email-templates.ts`, and every one has a story under "Email Templates". `npm test` fails if a template skips `emailLayout`.
- An email in a host's name (invitations, reminders, messages, changes, cancellations, name draws and asking for a list) comes from `regibee@invites.regibee.com`: use `fromHost` in `src/lib/email-senders.ts`. Every other email uses `FROM`, on regibee.com. Host emails go to addresses a host typed in, so they're the likeliest to be marked as spam. The subdomain helps keep that from hurting account emails such as password resets. Resend must have verified a domain before the code sends from it, or every email from it fails.
- Emails are in Regibee's colors (`EMAIL_COLORS`). Only an invitation, save the date, reminder or day-before reminder passes its own `colors`, from its event (see "Sending to guests" in [event-messages-and-sends.md](event-messages-and-sends.md)), and puts a picture across the top of the card (`banner`).
- An event's date and place show in one shaded box (`eventFactsBlock`). Its Map button, and its Calendar button, which opens the "Add to calendar" menu on the guest's event page (`calendarMenuUrl`), sit at the right of their own row, not on a line under it.
- A link opens what its words say: "See the registry" opens the registry, not the RSVP. When a link has to open something else, change its words to match, and say so in the pull request, so someone can question it. Test a new link in an email with `linkCalled` (`e2e/mailbox.ts`), which finds it by its words. Screenshots and previews can't show where a link goes: "See the registry" opened the RSVP for a day in December 2026, and every check passed.
- Name a list by its title in an email, not "your registry": the same email goes to every kind of list.
- Anyone about to send an email sees it first. A form whose words go in the email shows it beside the form (`WithEmailPreview`, `src/components/email-pane.tsx`): the invitation composer, a message to guests, a new date, time or place, and cancelling an event. A form whose email has set words has a "Preview email" button (`PreviewEmailButton`): inviting a co-host, a list manager or someone to follow, asking for a list, drawing names and deleting an event. A new form that sends an email needs one of the two. When the email beside a form comes from the server, pass `"loading"` until it arrives and `"failed"` if it doesn't, never null: the dialog would grow under the host's click and lose it, as it did in a new time's dialog until December 2026. Emails Regibee sends by itself after something happens, such as an RSVP confirmation, have none. An email to guests from a host also asks once more before it goes, naming who gets it, and waits 15 seconds for Undo (see "Asking first, and Undo" in [event-messages-and-sends.md](event-messages-and-sends.md)).
- A preview uses the same template and subject function as the email (`eventCancelledSubject`, `eventChangeEmail`), so the two can't drift apart. The page draws it when it has everything the email says. Otherwise, and always in the phone app, the server does, in `src/lib/actions/email-previews.ts`, which sends nothing. The app has a "Preview email" button (`PreviewEmailToggle`, `mobile/src/components/event/email-preview.tsx`) everywhere the website shows one or the other. The day-before note's screen always shows the email instead, under the note. A new preview on the website needs an action there too, and the button in the app.
- Give each email a `preheader`, the line inbox apps show under the subject, and a `footer` that says why the person got it.
- An email someone can turn off carries a `List-Unsubscribe` header that opens the page with the switch (`unsubscribeHeaders` in `src/lib/email.ts`). Gift, birthday, follow request and weekly planning emails have theirs on the Account page.
- When Resend refuses a host's invitations, reminders, messages or test email, `sendFailedMessage` (`src/lib/email-failure.ts`) writes the error the host sees. Regibee is on Resend's Pro plan since December 2026: 50,000 emails a month and no daily limit. If it goes back to the free plan, which sends 100 a day, lower the limits in `src/lib/account-levels.ts` again. At a daily limit, the error gives the time sending works again: the next midnight UTC, in the event's time zone. Resend doesn't queue or retry refused emails. Only the automatic event reminders are sent again later (see `processReminderRetries` in [event-messages-and-sends.md](event-messages-and-sends.md)).
- Resend's batch endpoint takes no attachments, so only single sends can attach a file, like the RSVP confirmation's `.ics`. Every event email also has the Calendar button.

## Account levels

- Every account is basic unless its email address is in `star_emails`. Then it's star. Star is for people we know, like testers. Nobody can buy it, and the site never shows anyone their level (only the support pages show it, to the support team). Keep it that way: a level people pay for would bring the app stores' in-app purchase rules into the phone app.
- Both levels can do everything. Star only gets higher limits on what costs money or reaches people who never signed up:
  - Emails to addresses someone typed in: invitations, reminders, messages to guests, change notices, cancellations, name draws, co-host and list-manager invites, asking someone to make a list, invites to follow, a test of an invitation sent to someone else, an address sent to a guest who asked for it, and thanks for a gift. Each account has a daily allowance, 60 for basic and 500 for star, and all basic accounts share another, of 500. The numbers are in `src/lib/account-levels.ts`.
  - Test invitations, to the host or anyone else: 10 a day for basic, 30 for star (`DAILY_TEST_EMAILS`). See "Sending to guests" in [event-messages-and-sends.md](event-messages-and-sends.md).
  - Photo uploads: 50 for basic, 500 for star. The numbers are in `can_upload_photo` in `20261116074752_account_levels.sql`.
  - Emails a visitor sets off on a list, event or group gift: gift, RSVP and chip-in confirmations, owners' notices about them, suggestions, requests for the owner's address, emails to guests about replies to their comments, and the reminder and "reservation ended" emails that follow a reservation. Each page has a daily allowance, sized by its owner's level, and all basic owners' pages share another. An email to the address the visitor typed also counts against that address, 12 a day across every page (`DAILY_EMAILS_TO_ADDRESS`). Over a limit, the gift or RSVP still saves and only the email is skipped. The numbers are in `src/lib/account-levels.ts`, and the counting is in `20261117085323_visitor_email_limits.sql` and `20261213073019_visitor_email_address_limit.sql`. The address is kept only as a keyed hash, which the daily gift job clears after a day.
- `ALERT_EMAIL` gets an email when basic accounts' emails to typed-in addresses reach 1, 10, 100 and 200 in a day, once a day for each (`src/lib/basic-email-alert.ts`). The day starts at midnight Pacific, while the limits count the last 24 hours. Passing two numbers at once sends one email. The job that checks account emails every 5 minutes sends it (see "Account emails"), so it needs no job of its own.
- A new feature that emails an address someone typed in must call `reserveEmails` (`src/lib/email-budget.ts`) before sending and `settleEmails` after. Emails to the account's own address, emails to guests who gave their own address, and the daily cron emails don't count.
- A new email that goes out because a visitor did something on a list, event or group gift must pass `visitorEmailAllowance` (`src/lib/email-budget.ts`) to its sender as `allow`, as the gift and RSVP emails do. When it goes to the address the visitor typed, pass that address to `allow` too.
- The visitor's own confirmation is taken from the allowance before the action answers (`takeGiftConfirmation`, `takenAllowance`), so the action can return `confirmationSkipped`. The dialogs on the website and in the app then say no email is coming (`NO_CONFIRMATION_EMAIL`) in place of "We emailed you a copy".
- Add a tester in the Supabase SQL Editor. Never put their address in a migration or any other file, since the repo is public:

  ```sql
  insert into public.star_emails (email) values (lower('tester@example.com')) on conflict do nothing;
  ```

  `delete from public.star_emails where email = lower('…')` removes one. Either takes effect on the account's next send or upload.
- When a tester changes their account's address, their row moves to the new one by itself (see "Changing an account's email address" in [sign-in.md](sign-in.md)).
- The phone app and the extension don't send emails or upload photos, so the levels don't change them.

## Account emails

- Supabase sends five emails itself: one to confirm a new account's email address, one to reset a password, a notice after a password changes, one to confirm an account's new email address, and a notice to the old address after it changes (see "Changing an account's email address" in [sign-in.md](sign-in.md)). The website and the phone app both trigger them. Every other email goes through `src/lib/mailer.ts`, the welcome email included. It goes once, the first time Regibee sees a confirmed account made in the last three days (`noteNewAccount`, `src/lib/new-accounts.ts`). The auth callback, the signed-in pages and the app's routes all call it, since an account made in the app, or confirmed in another browser, never gets through the callback. The same step counts the new account (see "Analytics" in [analytics.md](analytics.md)).
- On production, Supabase sends them through Resend's SMTP server. The settings are under Authentication → Emails → SMTP Settings in the Supabase dashboard: host `smtp.resend.com`, port `465`, username `resend`, a Resend API key as the password, and sender `Regibee <notifications@regibee.com>`. Without them, Supabase uses its own sender, which only delivers to members of the Supabase team, about 2 emails an hour.
- With custom SMTP, Supabase sends at most 30 account emails an hour to start with, for the whole project. Confirmations and password resets share the limit. Past it, sign-ups and password resets fail on the website and in the phone app until the hour is up. Raise it under Authentication → Rate Limits if sign-ups need more, once you've checked that Resend's plan can send that many.
- Supabase sends no warning, so the site does. A pg_cron job in Supabase calls `/api/cron/auth-emails` every 5 minutes. That route counts the account emails sent in the last hour and emails `ALERT_EMAIL` at two thirds of the limit (20 of 30) and again at the limit, at most once an hour for each (`src/lib/auth-email-alert.ts`). `ALERT_EMAIL` can hold several addresses, with commas between them. The count can run a little low, since a user's resent email replaces the time of the one before.
- The site can't read Supabase's limit. When you change it, set `AUTH_EMAIL_HOURLY_LIMIT` in Vercel to the same number and redeploy. Unset, it's 30.
- The job reads the site's address and `CRON_SECRET` from Supabase Vault, in secrets named `site_url` and `cron_secret`, and does nothing until both are there. `20261116074313_auth_email_alerts.sql` shows how to add them. If `CRON_SECRET` changes in Vercel, change `cron_secret` in Vault too, with `vault.update_secret`, or the checks get a 401.
- The templates are in `src/lib/auth-email-templates.ts`, with stories under "Email Templates" in Storybook. `npm run auth-emails` writes them to `supabase/templates/`, which local Supabase reads. Their subjects are also in `supabase/config.toml`. `npm test` fails if any of those is out of date.
- Nothing deploys the templates to production. After changing one, paste its subject and the contents of its file into the matching template under Authentication → Emails in the Supabase dashboard: `confirmation.html` is "Confirm sign up", `recovery.html` is "Reset password", `email_change.html` is "Change email address", and `password_changed_notification.html` and `email_changed_notification.html` are the "Password changed" and "Email address changed" notifications, which have to be turned on there too.
- The live auth server can run on settings that differ from the saved ones. In December 2026 the dashboard showed Resend and the right Site URL, while account emails came from `noreply@mail.app.supabase.io` and their links opened the home page. Saving a changed auth setting made the server reload, which put the Site URL right. To check the live server, open `/auth/v1/verify?token=invalid&type=signup&redirect_to=https://www.regibee.com/auth/callback` on the Supabase project's address: it should redirect to `www.regibee.com/auth/callback`. The `mail.send` lines in the auth logs show the sender.
- Don't use `supabase config push` to do it. It sends whatever `supabase/config.toml` declares, and that file holds local settings such as `site_url`.
