---
paths:
  - "src/app/*auth*/**"
  - "src/app/*/dashboard/name/**"
  - "src/lib/sign-in-providers*"
  - "src/lib/account-email*"
  - "src/lib/account-password*"
  - "src/lib/email-address*"
  - "src/lib/actions/account-email.ts"
  - "src/lib/auth-email-templates.ts"
  - "supabase/config.toml"
  - "src/components/social-sign-in*"
  - "src/components/agree-to-terms*"
  - "src/components/email-change*"
  - "src/components/password-change*"
  - "src/components/name-step*"
  - "mobile/src/app/sign-*"
  - "mobile/src/app/account/email*"
  - "mobile/src/app/account/password*"
  - "mobile/src/components/social-sign-in*"
  - "mobile/src/components/agree-to-terms*"
  - "mobile/src/lib/social-sign-in.ts"
  - "mobile/src/lib/people-data.ts"
  - "mobile/src/lib/auth.tsx"
  - "mobile/src/lib/api.ts"
  - "src/components/account-menu.tsx"
  - "mobile/app.config.ts"
  - "e2e/change-email*"
  - "e2e/change-password*"
  - "e2e/accounts*"
---

# Signing in and account addresses

## Signing out

- Signing out ends only that browser's or phone's session (`scope: "local"`): the website's account menu (`src/components/account-menu.tsx`) and the app's `signOut` (`mobile/src/lib/auth.tsx`). Supabase's default ends the account's sessions everywhere. Until December 2026 the website's Sign out did that, and a phone signed in to the same account kept showing "Sign in first." on every screen.
- An ended session isn't noticed on a phone by itself: its access token still looks good there for up to an hour, but the website's server asks Supabase about each one and refuses it. So when the server refuses the account's token (401), the app asks Supabase whether the session still exists, and signs the phone out when it doesn't (`signOutIfSessionEnded` in `mobile/src/lib/api.ts`). That covers a session ended any other way too, such as from Supabase's dashboard. `mobile/tests/launch.test.tsx` checks both answers.

## Changing an account's email address

- A signed-in person changes their account's email address in the "Email address" card on the Account page (`EmailChangeForm`, `src/components/email-change-form.tsx`) or on the app's Email address screen (`mobile/src/app/account/email.tsx`). The words and rules are in `src/lib/account-email.ts`, which the app shares.
- Supabase Auth does the change. The browser or the app calls `supabase.auth.updateUser({ email })`, like sign-up, and Supabase emails a link to the new address. The address changes when the link is opened. Until then the account keeps its address, and the page says which address it's waiting on, from `new_email` on Supabase's user (`accountEmail`).
- Only the new address confirms: `double_confirm_changes` is off in `supabase/config.toml`, and production's "Secure email change" (Authentication → Sign In / Providers → Email) must be off too. The old address gets the `email_changed` notice instead. Asking the old address as well would lock out someone who lost it, and a password change asks for no more. With the setting on, the change still works but needs both links, and the pages' words would be wrong.
- The link lands on `/auth/callback?next=/email-changed`, which shows `/email-changed` (`EmailChangedCard`) signed in or not. The link signs nobody in: Supabase's client forgets the key for the link's code as soon as a signed-in account asks (`updateUser` saves the session, which clears it), so the callback doesn't exchange it. The browser that asked is signed in already, and any other is told to sign in with the new address.
- Supabase has no way to cancel a waiting change, so `cancelEmailChange` (`src/lib/actions/account-email.ts`) calls `cancel_email_change` (`20261206233713_account_email_change.sql`), which clears what Supabase Auth keeps for it in `auth.users` and `auth.one_time_tokens`. If a Supabase Auth upgrade changes how it stores a waiting change, the end-to-end test in `e2e/change-email.spec.ts` fails. Send again calls `updateUser` with the same address.
- Supabase refuses an address another account has. `emailChangeError` words it without saying so outright. Supabase's own API answers a signed-in caller plainly, which the site can't change.
- Everything reads the account's address from Supabase live (`auth.getUser()`, `auth.admin.getUserById`), so account levels, support access, invitations matched by email and Regibee's emails follow the confirmed address at once. `star_emails` and `support_emails` hold addresses, so when a tester or support person changes theirs, a trigger on `auth.users` moves their row to the new address, keeping when it was added (`20261207202048_email_change_moves_account_access.sql`). It moves only an address the account had confirmed, the same rule `account_level` and `is_support` use. A new table that grants something by email address needs a line there too. Invitations a host typed for the old address stop matching the account.
- Three tables keep a copy of an account's address beside its id: `event_guests` (`profile_id`), `group_members` (`profile_id`) and `group_gift_pledges` (`user_id`). A trigger on `auth.users` in the same migration moves each copy that holds the old address to the new one. A new table that copies an account's address needs a line there. A guest's gift (`purchases.buyer_email`) has no account id and keeps its address.
- The app's saved session keeps the old address until its token refreshes. `useSessionEmailSync` (`mobile/src/lib/people-data.ts`) refreshes it when the Account screen loads a different address.

## Changing a password

- A signed-in person changes their password in the "Password" card on the Account page (`PasswordChangeForm`, `src/components/password-change-form.tsx`) or on the app's Password screen (`mobile/src/app/account/password.tsx`). The words and rules are in `src/lib/account-password.ts`, which the app shares.
- They type the current password first. `changePassword` signs in with it on a second client that saves nothing, then ends that session, and sends it with the change too. Supabase also refuses a change without it: `require_current_password` is on in `supabase/config.toml`, and production's "Require current password when updating" (Authentication → Sign In / Providers → Email) must be on too. A reset link needs no current password, and neither does setting a first one.
- An account made with Google or Apple has no password. The card then says so and offers "Set a password", with no current one to type. `account_has_password` (`20261218214609_account_has_password.sql`) says whether there is one, and until that migration has run the card is left out. Don't go by Supabase's `identities`: an account made with Google that later sets a password still lists only Google.
- Supabase signs the account out everywhere else, emails the `password_changed` notice, and ends the link of an email address change that was waiting. The forms say the first. The Email address card then says the link has ended.
- A reset link asked for on the website brings `/auth/callback` a code. One asked for in the app brings the session after a `#`, which the server can't see, so the callback sends it on to `/reset-password`, and that page signs in with it (`recoverySession`). Until December 2026 those links opened the sign-in page and reset nothing.

## Agreeing to the terms

- Making an account means agreeing to the terms of use, and the page says so. Google Play asks for this in an app where people post things. The line is `AgreeToTerms`, one for the website (`src/components/agree-to-terms.tsx`) and one for the app (`mobile/src/components/agree-to-terms.tsx`), with the same words.
- It goes right under each button that can make an account: "Create account" on sign-up, and Continue with Google and Apple on both pages (inside `SocialSignIn`, so it shows only when one is turned on). With those on, sign-up shows it twice. The one under the form is off the bottom of a phone's screen, so someone who taps Continue with Google wouldn't see it.
- A signed-out guest never makes an account, so the forms where they write something other people read have the line too:
  - on an invitation, the comment and reply boxes, the RSVP form, and "Save answers", since a host may have filled in the RSVP for them;
  - on a list, "Suggest an item", asking for an address, and reserving, buying or covering an item or giving to a gift fund;
  - on a group gift, chipping in.
- It shows only to someone signed out, since an account has agreed already, and not in the demo, which saves nothing. On the website the page passes `signedOut`, the gift dialogs go by `useAccountOffer`, and a group gift by its viewer. In the app, `GuestAgreeToTerms` checks the session and the demo.
- The gift forms and chipping in say "By continuing". "By sending this" next to "I sent $45" could mean the money.
- These have no line: changing or taking back a pledge, since they agreed when they chipped in; the wishlist step of an RSVP, since a wishlist takes an account and sign-up asks; a new email address for the hosts to approve; and a report, which only the support team reads.
- Google Play's policy says people must accept the terms before they post, and not how to ask. So a line by the button is enough, with no checkbox. Checked in December 2026.
- Nothing records that someone agreed. A new way to make an account, or a new form where a guest writes something other people read, needs the line too.

## Matching people by email

- An invitation, a gift or a group member with no account id belongs to the account with the same confirmed email address. Compare the two with `sameEmail`, and look rows up with `.filter("email", ...emailFilter(email))` (`src/lib/email-address.ts`), never with `===` or `.eq("email", …)`.
- Gmail ignores dots before the @, so both treat `sam.smith@gmail.com` and `samsmith@gmail.com` as one address, and `googlemail.com` as `gmail.com`. Comparing letter by letter hid an event from a guest in December 2026: the host typed the address without the dot, and the guest signed up with it. A `+tag` still makes a different address, since people add one to keep accounts apart.
- Finding the account for an address goes through the database, `account_id_for_email` and `account_ids_for_emails` (`accountsByEmail` in `src/lib/guest-follows.ts`). Their rule is `email_match_key` (`20261217213131_match_gmail_addresses.sql`). Change it and `sameEmail` together.
- When both spellings are there, the exact one wins (`exactEmailFirst`).
- `star_emails` and `support_emails` need the exact address, since they say what an account may do. So do the checks for an address that's already on a guest list or in a group gift.

## Suspended accounts

- A suspended account is banned in Supabase Auth, so every sign-in fails with the code `user_banned` (see "Support actions" in [support-view.md](support-view.md)). The website's sign-in form, the auth callback (which sends Google, Apple and email links to `/login?suspended=1`) and the app's `errorMessage` show `SUSPENDED_SIGN_IN` from `src/lib/suspensions.ts`. Use `signInErrorMessage` or `isSuspendedError` for a new sign-in form.

## Signing in with Google or Apple

- The website's sign-in and sign-up pages, and the app's sign-in and sign-up screens, show "Continue with Google" and "Continue with Apple" above the email form. Each shows only once it's turned on in Supabase (Authentication → Sign In / Providers). Both ask Supabase's public settings endpoint, `/auth/v1/settings`: the website every 5 minutes (`getSignInProviders`, `src/lib/sign-in-providers-server.ts`), the app when the screen opens (`useSignInProviders`). The rules and their tests are in `src/lib/sign-in-providers.ts`, which the app shares. Local Supabase has neither turned on, so the end-to-end tests see only the email form.
- On the website, `SocialSignIn` (`src/components/social-sign-in.tsx`) sends the browser to Google or Apple through Supabase, and back to `/auth/callback?next=`, which signs it in like an email link. A new account gets the welcome email there, as one confirming its address does, and one made in the app gets it on the app's first request (`noteNewAccount`, see "Account emails" in [emails.md](emails.md)).
- In the app (`mobile/src/lib/social-sign-in.ts`), Apple on an iPhone or iPad uses the system's Sign in with Apple sheet (`expo-apple-authentication`) and hands Apple's token to Supabase (`signInWithIdToken`). Google, and Apple on Android, open Supabase's page in the system's browser sheet, which comes back to `regibee://auth-callback` with the session in the link. `+native-intent.ts` sends that link to the start, since it isn't a screen. These need an app build with the Apple package and entitlement; an over-the-air update can't add them.
- The App Store requires Sign in with Apple in any iPhone app that offers Google. So turn both on together, or neither.
- The profile comes from the `handle_new_user` trigger, as for an email sign-up (`20261209074247_sign_in_with_google_and_apple.sql`). It takes the name Google or Apple sent and never copies a Google photo. Apple sends a name only to the app, and only the first time: the app saves it on the profile itself. A new account made with Apple on the website has no name, so `/auth/callback` sends it to `/dashboard/name` first.
- A new account made this way starts out of search (`discoverable` and `findable_by_email` off), since the person never saw sign-up's "Let friends find me" box. They turn it on on the Account page.
- Supabase links a Google or Apple sign-in to an existing account with the same confirmed email address. Apple's "Hide my email" gives a relay address instead, which matches no account and no invitation, so that person gets a new account.
- Setting it up, once (Brian and Denise can both change the auth settings):
  1. Run `20261209074247_sign_in_with_google_and_apple.sql` on production.
  2. Google: in the `regibee` Google Cloud project, make an OAuth client of type "Web application", with `https://ibfvmgpfwhhyrhnxaxig.supabase.co/auth/v1/callback` as its redirect URI. Fill in the consent screen with the privacy policy link. Put its client id and secret in Supabase's Google provider.
  3. Apple: Sign in with Apple is already on for the `com.regibee.app` App ID (the first iPhone build did it). In the Apple Developer account, make a Services ID for the website with the same callback URL as its return URL and regibee.com as its domain, and make a Sign in with Apple key. In Supabase's Apple provider, list the Services ID and `com.regibee.app` as client ids, and make the secret from the key, which Apple lets last at most six months: set a reminder to make a new one.
  4. Add `regibee://**` to Supabase's Redirect URLs (Authentication → URL Configuration), for the app.
  5. Check that testers' builds have the Apple package. The testing builds on Play (version code 14) and TestFlight (build 1) and later do.
- Then add a What's new line, once people can use it.
