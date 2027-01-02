# Running Regibee

These notes are for anyone changing or running the live app, people and Claude alike. The [README](README.md) covers local setup.

[AGENTS.md](AGENTS.md) is a short version of this file for other coding agents. It repeats five parts: production and data safety, what to keep out of the public repo, database changes, the checks before a pull request, and the review page after one. When you change one of those parts here, make the same change in AGENTS.md in the same pull request. Changes to anything else here need nothing there, since AGENTS.md sends agents to this file and the files in `.claude/rules` for the rest. `mobile/CLAUDE.md` only imports `mobile/AGENTS.md`, so the app's notes have one copy.

## Rules by area

The rules for each feature are in `.claude/rules`, one file per area. Claude Code loads a file by itself when it reads or edits a file that matches the `paths` at the top of it. A search across many files doesn't load it, and other coding agents don't load these files at all. So before you plan or change something in an area, read its file. A change that shows a list, a gift or a guest's details somewhere new needs the file for that data, not only the one for the page.

Each line names the sections in the file. A code comment that says `see "Support view" in CLAUDE.md` means the section with that name, in the file below.

- [event-rsvps.md](.claude/rules/event-rsvps.md): "Event RSVPs, guest lists and invitations" (guest limits and the waitlist, "Ask to join", the RSVP form and its questions, the guest list and comments guests see, hidden addresses, cancelling).
- [event-families-and-groups.md](.claude/rules/event-families-and-groups.md): "Families and groups" (families on the guest list and the RSVP form, saved groups).
- [event-guest-list.md](.claude/rules/event-guest-list.md): "The guest list", "Texts and tags" (the host's Guests tab, its order and columns, text invites, guest tags).
- [event-messages-and-sends.md](.claude/rules/event-messages-and-sends.md): "The Messages tab", "Updates, messages and invitation emails", "Sending to guests" (the timeline of what went out and what's next, invitations, reminders, messages and change notices to guests, who they reach, opens, bounces and the Resend webhook).
- [event-sent-emails.md](.claude/rules/event-sent-emails.md): "Copies of sent emails" (keeping each email to guests as it was sent, and opening it later), "The day-before reminder" (who gets it and what it says).
- [event-invitation-design.md](.claude/rules/event-invitation-design.md): "Designing the invitation", "Scenes, the card and motion" (the invitation designer, its colors, photo, fonts and sections, the illustrated scenes and what moves).
- [event-hosting.md](.claude/rules/event-hosting.md): "Events without gifts", "Event links", "Event hosts and roles", "The event's host page", "Asking for a list", "Event places", "Mailing addresses", "Gift exchange addresses".
- [event-photos.md](.claude/rules/event-photos.md): "Event photos" (the album guests and hosts add to, who sees it, its private storage, limits and deleting).
- [event-planning.md](.claude/rules/event-planning.md): "The Planning tab", "Games, activities and links" (the schedule, its links to activities and supplies, and what stays out all party), "Icons" (which icon and color a row gets), "Changing things on the tab" (rows that open in place and save themselves), "The map" (what goes where as the day goes), "The day-of sheet" (one page for helpers, to print or copy), "Helpers" (sending each person their part as text), "The weekly email" (what's due, to hosts on Mondays), "The ready-made plan" (a baby shower's plan, filled in), "The setup screen" (the steps and pictures a host goes through), "How a plan is saved", "What a plan changes elsewhere", "The phone app" (its Planning tab), "The demo" (the hosts' plan for an event: theme, places, to-dos, supplies, activities, schedule and costs, which guests never see).
- [lists.md](.claude/rules/lists.md): "List occasions", "List links", "List order", "Item order", "List headers", "List designs", "Items on several lists", "Who a list is for", "Setting up a list".
- [home-and-profiles.md](.claude/rules/home-and-profiles.md): "Home and the tabs", "The Friends tab", "Profiles and invite links", "Lists on a profile", "Gift profiles".
- [gifts.md](.claude/rules/gifts.md): "Saying thanks", "Gift holds", "Hiding gifts from a list's owner", "Gift emails", "Bought at a store" (what was bought from the owner's Amazon registry), "Items a manager bought", "Paying the owners", "Gifts a manager marks", "Fixing a gift", "Asking for an address", "Offering guests an account", "Gifts you've given".
- [gift-ideas.md](.claude/rules/gift-ideas.md): "Gift ideas" (never show a gift idea, or that one exists, to anyone but its owner), "Reminders" (linking a name to an account, and where its owner is reminded).
- [inspiration.md](.claude/rules/inspiration.md): "Inspiration" (reels, TikToks and notes saved to come back to; only their owner sees them, and only a product goes on a list).
- [gift-history.md](.claude/rules/gift-history.md): "Gift history" (the gifts someone got and gave, by person or couple), "Who sees it" (only its owner, ever), "People and couples", "Adding a gift", "The round-up" (who gave what after Christmas or a party, and saying thanks).
- [products.md](.claude/rules/products.md): "Baby checklist", "Checking the picks" (the weekly job that looks for dead links and recalls), "Pictures for items without a photo", "Barcode numbers", "Tracking in links", "Already on the list" (the duplicate warning), "Guessing categories", "Filling in details later", "Checking prices", "Swapped store links".
- [support-view.md](.claude/rules/support-view.md): "Support view" (the support team's read-only pages at `/support`), "Support actions" (marking a report handled, suspending an account, and everywhere a suspended account is hidden).
- [reports.md](.claude/rules/reports.md): "Reports" (reporting a profile, a comment, an invitation or a list, and what the support team gets), "Filtering" (refusing slurs, sexual words and nudity when they're saved).
- [emails.md](.claude/rules/emails.md): "Emails", "Account levels", "Account emails".
- [sign-in.md](.claude/rules/sign-in.md): "Signing out", "Changing an account's email address", "Changing a password", "Agreeing to the terms", "Matching people by email" (a Gmail address matches whatever its dots), "Suspended accounts", "Signing in with Google or Apple".
- [website-ui.md](.claude/rules/website-ui.md): "Clickable cards", "Link buttons", "Loading screens", "Dark mode", "Fonts", "Dropdowns".
- [visual-tests.md](.claude/rules/visual-tests.md): "Visual tests (Chromatic)", "Flow canvas (prototype)", "Story screenshots".
- [end-to-end-tests.md](.claude/rules/end-to-end-tests.md): "End-to-end tests".
- [browser-extension.md](.claude/rules/browser-extension.md): "Browser extension".
- [mobile-app.md](.claude/rules/mobile-app.md): "Mobile app" (the app, and the loaders and server actions older app builds still call).
- [analytics.md](.claude/rules/analytics.md): "Analytics" (what may and may not be sent to PostHog), "Replies to comments" (whether people open the push and the email about a reply), "The weekly growth brief".
- [search-engines.md](.claude/rules/search-engines.md): "Search engines", "Link previews" (the picture and title a messaging app shows for a Regibee link).

Put a new rule in the file for its area. Put it here only if every change needs it. List a new file above and in AGENTS.md. Keep each file under 40,000 characters, since Claude Code cuts off a longer one (`wc -m .claude/rules/*.md`). When you add or move code, check that a `paths` pattern of that area matches it.

## Where each part runs

| Service | What it does | What to know |
| --- | --- | --- |
| GitHub `dango-design/regibee` | Code, pull requests, CI | CI reads the `CHROMATIC_PROJECT_TOKEN`, `EXPO_TOKEN`, `CWS_SERVICE_ACCOUNT_KEY`, `CWS_PUBLISHER_ID` and `CWS_ITEM_ID` repo secrets. |
| Vercel | Builds and hosts the site | `main` deploys to regibee.com and www.regibee.com. No other branch deploys (`git.deploymentEnabled` in `vercel.json`). The Hobby plan allows 100 deploys a day, production and previews together, and once they're used up regibee.com can't be updated until the next day. Don't use Vercel's Ignored Build Step (`ignoreCommand`) to save deploys: a build it cancels still counts. See "Previews" below. Every deployment URL except regibee.com needs a Vercel login. `vercel.json` runs the server code in `pdx1` (Portland), the Vercel region next to the database. A page makes several database queries in a row, so a server far from the database makes every page slow. If the Supabase project ever moves, change the region to match. |
| Supabase `regibee` (ref `ibfvmgpfwhhyrhnxaxig`) | Database and sign-in | This is the only database. Preview deploys and `vercel env pull` use it too, so anything you do on a preview or locally with those keys changes real data. Database changes are run by hand. See below. |
| GitHub `dango-design/regibee-backups` (private) and Cloudflare R2 | A nightly encrypted copy of the database and uploaded photos | The job, its setup and how to restore are in that repo's README. Copies are kept for 30 days, and one a month for a year, as the privacy policy says, so change both together. The job only downloads photos from public buckets, and leaves out event albums (`event-albums`, which is private) on purpose: each night's copy is a full one. A migration that adds another private bucket makes it fail until the job can read it or skips it. |
| Resend | Sends every email. Emails in a host's name come from `regibee@invites.regibee.com`, and all others from `notifications@regibee.com` | The site sends through Resend's API with `RESEND_API_KEY`. Supabase sends its account emails through Resend's SMTP server, with a second key kept in Supabase's settings. Both need the DNS records for regibee.com, and host emails need the ones for invites.regibee.com. Resend refuses an email from a domain it hasn't verified. A webhook tells the site when an invitation is delivered, bounces or is opened. See "Invitation emails" in [.claude/rules/event-messages-and-sends.md](.claude/rules/event-messages-and-sends.md). |
| Porkbun | Registrar and DNS for regibee.com | The DNS records point the site at Vercel and verify regibee.com and invites.regibee.com for Resend. |
| Expo (EAS) | Builds the phone app, uploads it to Google Play and TestFlight, and sends preview builds over-the-air updates | The project and its id are in `mobile/app.config.ts`. It also holds the keys that sign and upload both apps. The **Testing builds** workflow starts new Android and iPhone testing builds when a merge to main changes native code, and EAS uploads them. See "Updates" and "Testing builds" in [mobile/README.md](mobile/README.md). |
| Google Play Console | The Android app's listing and testing tracks | Testers install from the internal testing track. `eas build --profile testing --auto-submit` uploads to it. |
| App Store Connect | The iPhone app's listing and TestFlight | Testers install from TestFlight. A build there stops opening after 90 days. See "iPhone testers" in [mobile/README.md](mobile/README.md). |
| Chrome Web Store | The browser extension's listing. Chrome installs and updates the extension from it | One listing, private to testers for now. `.github/workflows/extension-publish.yml` sends each merge to main that changes the extension for review, with the `CWS_*` secrets. Google reviews every version, which usually takes a few days. See "Publishing" in [extension/README.md](extension/README.md). |
| PostHog (US Cloud) | Usage analytics: counts of what people do on the website, in the app and through the extension | One project, for production: the free plan allows one. While the app has only testers, its preview and testing builds send to it too; development builds send nothing. Either Brian or Denise can manage it. See [.claude/rules/analytics.md](.claude/rules/analytics.md). |
| Google Maps Platform | Place suggestions on the event form and in mailing addresses | The server calls the Places API (New) with `GOOGLE_PLACES_API_KEY`. Set a daily quota on the API in Google Cloud so going past the free amount turns suggestions off instead of sending a bill. See "Event places" in [.claude/rules/event-hosting.md](.claude/rules/event-hosting.md). |
| Chromatic | Visual tests of the Storybook stories | The project is in the `dango-design` Chromatic account, on the free plan. Its id is in `chromatic.config.json`. |

### Previews

- Pull requests get no preview and no `Vercel` check. The **Website build** check (`.github/workflows/website-build.yml`) runs `next build` on them instead, with placeholder values. It starts on every pull request, and passes in seconds when the pull request changes nothing the site builds from.
- To look at a branch, run it on your computer (`npm run dev`).
- When someone needs a preview URL, add the branch to `deploymentEnabled` in that branch's own `vercel.json`, such as `"claude/some-name": true`, and push. A branch deploys when any pattern that matches it is `true`. Each push then uses one of the day's 100 deploys, so take the line out again when you're done, and before merging.
- In those patterns `*` doesn't match a `/`, so `"*": false` would miss `claude/some-name`. `"**"` matches every branch.

Vercel holds these env vars for production, preview and development: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY` and `NEXT_PUBLIC_SITE_URL`. `GOOGLE_PLACES_API_KEY` turns on place suggestions; without it the event form shows plain fields. `RESEND_WEBHOOK_SECRET` turns on Resend's webhook; without it, invitations never show as delivered or bounced. Production alone also has `NEXT_PUBLIC_POSTHOG_KEY`, `POSTHOG_PERSONAL_API_KEY` and `POSTHOG_PROJECT_ID` (see [.claude/rules/analytics.md](.claude/rules/analytics.md)), and `GITHUB_TESTS_TOKEN`, which starts the daily test of `main` (see [e2e/README.md](e2e/README.md)). Run `vercel env pull .env.local` to copy them to your machine.

## Database changes

- Changes live in `supabase/migrations`. Nothing runs them on deploy. Someone runs each new file by hand.
- Production has no migration history table, so the Supabase CLI can't tell which files have run. Look at the database before running a file.
- Make a new file with `supabase migration new <name>`. It names the file with the current time in UTC, like `20261110113500_<name>.sql`, so two branches working at once won't pick the same name. It needs no login or link. Don't pick a number by hand.
- The older files are numbered `001` to `017`. Two pairs share a number, `009` and `015`, from when each branch took the next number after the highest. Run files in name order: that order is right for both pairs, and timestamped files come after `017`.
- The `Migration names` check (`.github/workflows/migrations.yml`) fails a pull request that adds another numbered file or reuses a version. `npm run check:migrations` runs the same check locally.
- There's no staging database, so read a new file closely before running it on production. Use the SQL Editor in the Supabase dashboard, or the Supabase CLI (version 3 or later, `brew install supabase/tap/supabase`):

  ```bash
  supabase login
  supabase link --project-ref ibfvmgpfwhhyrhnxaxig
  supabase db query --remote -f supabase/migrations/<file>.sql
  ```

  `--remote` runs the file on the linked project, and the CLI asks you to confirm first. Without it, `db query` runs against a local database. The older `--linked` flag still works in CLI 3 but is deprecated and goes away in v4.

- If a migration takes away access that the live code still uses, deploy the code first and run the migration after. Run the other way round, and the live site breaks until the code is deployed. `009_restrict_registry_reads.sql` was one of these. So was `20261212193700_links_follow_names.sql`, which changes links that only the new code redirects.
- Every other migration adds something the new code uses, so run it before merging its PR. Merged first, the feature fails on regibee.com until someone runs it: `20261120220437_invite_followed_people.sql` wasn't run when its PR merged, and adding a guest from the people you follow failed. The review page (`.claude/skills/pr-review-page`) checks production for a PR's migrations, and its Accept and merge button runs one first when you ask.
- A new table with foreign keys to two tables that already link to each other gives Supabase's API a second route between them. It then refuses any query that joins the two without naming the link (error `PGRST201`), and pages that use one show nothing. `20261112062733_item_placements.sql` did this to `registries` and `registry_items`, and the dashboard showed "No registries yet" until each join named its link, as in `registry_items!registry_items_registry_id_fkey(...)`. `exchange_exclusions` (in `20261111103947_event_hosts_lists_and_gift_exchanges.sql`) did the same to `events` and `event_guests`, and hosts' Events tab came back empty. The end-to-end tests passed with both in place. They now check that the dashboard lists an owner's registries and the Events tab lists a host's events, but a join on another page can still break unnoticed. Before running such a migration, name the link in every join between those tables, in the website and in `mobile/src/lib/data.ts`.
- To test access rules (RLS) on production without saving anything, put the test in a `DO` block. Set `local role` and `request.jwt.claims` inside it, run the queries, and end the block with `raise exception` so everything rolls back.

## Keys and access rules

- The anon key ships in the browser, so anyone can use it. The table access rules (RLS) are the only thing protecting data the anon key can reach.
- `SUPABASE_SERVICE_ROLE_KEY` skips every access rule. Use the service-role client only in server code, and filter by an id or slug the user is allowed to see. The public registry page (`src/app/r/[slug]/page.tsx`) works this way.

## Deleting things

- Deleting a registry, an event, a group or an account that holds something asks the person to type a sentence first, such as "I want to delete this registry". A brand-new one, with nothing in it, only asks with two buttons. The sentences and what counts as holding something are in `src/lib/delete-confirmation.ts`: a registry with an item or a gift fund, an event with a guest, a group with a member, an account with a registry or an event.
- Use `ConfirmDeleteDialog` (`src/components/confirm-delete-dialog.tsx`) on the website and `ConfirmDelete` (`mobile/src/components/confirm-delete.tsx`) in the app. Don't use the browser's `confirm()` or a system alert for these.
- Removing a gift someone gave asks for a typed sentence too (see "Fixing a gift" in [.claude/rules/gifts.md](.claude/rules/gifts.md)).
- The typing only slows the person down. The server actions don't check it.
- Every delete asks first, with a dialog or a "Remove this…? / Keep it" line in place. This goes for small things too: an RSVP question, a choice with words in it, a sign-up row, a group member, a send draft, a co-host invitation, a photo, a gift a manager recorded. The one exception is a row someone just typed into a form that isn't saved yet, such as a row in Add guests.
- Deleting an item whose gifts are hidden from the owner says that anyone who reserved it gets an email (`HIDDEN_GIFTS_DELETE_WARNING` in `src/lib/gifts.ts`), on the website and in the app. Every item on such a list says it, so it gives nothing away.
- Don't put a one-tap trash or X button on every row of a list. Put Remove in the row's "…" menu, or at the bottom of the row once it's opened, as the RSVP questions editor does.
- On an edit dialog or screen, Delete or Remove goes in a "…" menu too, not as a red button beside Save. On the website it's a "…" at the left of the dialog's footer (`RowActionsMenu` with `placement="top start"` and `DIALOG_FOOTER_MENU`, as in the guest, gift fund and gift idea dialogs; the edit item dialog has its own). In the app it's a `HeaderMenu` in the screen's header (`headerRight`), beside Save when there is one. A page or card with its own title, like a group or a sign-up sheet, puts it in a "…" beside the title. Solid red buttons are only for the final confirm inside the dialog that asks.
- Deleting an event emails the guests who were invited and haven't said no, unless its day has passed (`cancellationRecipients` in `src/lib/event-updates.ts`). The delete dialog says how many. Deleting an item, or a list, emails each guest whose gift went with it (`giftsOnItems` in `src/lib/gift-reservations-server.ts`), and so does taking an item off its only list from the Saved tab. A manager cancelling a reservation emails its guest too (`reservationToCancel`). Read what you need before the delete: the guest list and the gifts go with it.

## Words

- Spell it "wishlist", one word, or "Wishlist" at the start of a sentence. This goes for text people see, emails, code comments, docs and PR titles. Don't write "wish list". New code names use `Wishlist` too. Older names such as `GuestWishLists` and `WishListHero`, and the comments in migrations that have already run, still say it the old way.
- A list is called a "baby registry", a "wedding registry" or, for everything else, a "wishlist" (`listNounFor` and `listKindLabel` in `src/lib/occasions.ts`). The occasion shows only while a list is being made, as in "Make your Christmas list" and the title it suggests (`list.noun`). See "List occasions" in [.claude/rules/lists.md](.claude/rules/lists.md). "Gift list" is the general word, used where the kind isn't known yet, as on the New page.
- A guest who said yes is "going", not "coming", wherever a screen or an email shows a status, a count or a group: "12 going", "Everyone going", "Maya is going". It's the word on the button the guest tapped. Sentences about the party can still say "coming", as in "See who's coming" and "Ask how many children are coming". In the code, `coming` is still the name of the count (`headcount` in `src/lib/event-planning.ts`).

## Screen text

Keep text on screens short. People learn the app by using it, not by reading it. This covers the website, the phone app and the extension.

- A label or button names the thing. Don't add a line under it that says the same again ("Shipping address" doesn't need "Share your shipping address with gift givers so they know where to send gifts.").
- Don't explain what the app does when someone taps something. If it works as expected, they'll see.
- A hint is one short sentence, or nothing. A notice or empty state is one or two.
- Keep text that stops a surprise someone can't undo or would mind:
  - who can see something, when that isn't obvious ("Only you see gift ideas.")
  - what a delete or a link change breaks for other people
  - when an email goes out to someone
  - money: Regibee doesn't handle it (write "doesn't", not "never")
- Say it once. If a page's title or a field's label already makes a point, the hint doesn't repeat it.
- Don't name the code, the demo's internals or how the server works.
- The privacy policy and the emails are the exceptions. They can be as long as they need to be.

## Privacy policy

- `/privacy` is the privacy policy. The App Store, Google Play and the Chrome Web Store link to it. Its text is in `src/components/privacy-policy.tsx`.
- When a change collects something new, sends data to a new service, keeps something new on a phone or in the browser, or changes what the extension reads, update that page in the same PR and change its effective date.

## Terms of use

- `/terms` is the terms of use: what people may not post or do, what happens if they do, and what Regibee is responsible for. Its text is in `src/components/terms-of-use.tsx`. It shares its layout with the privacy policy (`src/components/policy-page.tsx`).
- When a change makes a line there untrue, such as how gifts, payments, blocking or reporting work, update that page in the same PR and change its effective date.

## What's new

- A What's new box opens once on signed-in pages after new updates are added (`WhatsNewPopup`, `src/components/whats-new-popup.tsx`, in the signed-in layout). It shows up to six big updates, with a sentence each, and four small ones as single lines (`POPUP_LIMITS`).
- The updates are in `src/lib/whats-new.ts`, newest first. When a pull request adds something people will notice, add a line there in the same PR. Leave out fixes and changes nobody sees.
- Only describe what people can use today. A change that waits for a new extension version or app build says so until it's out.
- Closing the box saves the newest update's date in the browser's localStorage (`regibee_updates_seen`), so each browser shows it once. Updates from before an account was made don't show, so a new account sees nothing.
- A big update can carry a `link`, shown under its sentence. The Android card's asks to join the test on Google Play by email (`ANDROID_BETA_EMAIL`).
- Changing a line doesn't reopen the box for people who closed it. Only a newer line does.
- The phone app shows the same updates as a What's new screen (`mobile/src/app/whats-new.tsx`). Home opens it once when the account has updates it hasn't seen (`useWhatsNew` in `mobile/src/lib/whats-new.ts`). It uses the same rules, and `created_at` from the account's session as the website does. Closing it saves the newest update's date on the phone, per account, so each phone shows it once. The app gets a new line with the next app update, and Home opens the screen then.
- Write each line for the website. When the app can't do it, add `app: false`, which leaves it out of the app, such as the Chrome extension or the Appearance menu. When the app does it another way, `app: { title, body }` gives the app's words (`appUpdates`).

## Issues and follow-ups

- Track follow-up work as GitHub Issues on `dango-design/regibee` (`gh issue create`): anything a PR leaves out, or an idea for later. Don't leave it only in a chat summary or a review page. A PR that fixes an issue says "Fixes #N" in its description, so merging closes it.
- The repo is public. Anyone can read its issues, pull requests and commit messages. Keep out anything that might not be public:
  - registry, user, purchase and event ids, slugs and invite tokens
  - names, emails and anything else about owners, guests or other accounts
  - real data, such as gift counts or what a registry holds
  - preview and deployment URLs, and links into the Vercel, Supabase, Resend or Chromatic dashboards
  - keys, tokens and env values, even partial ones
  - screenshots of real pages, and text copied from them
- Describe the problem through the code and the pages instead. If you aren't sure something is public, leave it out.

## Before opening a pull request

- Run `npx tsc --noEmit` and `npm run build`. The **Website build** check runs the build again on the pull request.
- If you changed components or stories, also run `npm run build-storybook`.
- If you added a migration, also run `npm run check:migrations`.
- `npm test` runs the unit tests in `src/lib/*.test.ts`, `supabase/*.test.mts`, `scripts/*.test.mts` and the folders in `scripts/` with Node's own test runner, such as the gift exchange name draw and what autofill reads from a store's page (`src/lib/product-page.ts`). Run it if you changed anything in `src/lib/`, `supabase/` or `scripts/`. The **Unit tests** check (`.github/workflows/unit-tests.yml`) runs it on every pull request.
- If you changed `src/lib/auth-email-templates.ts`, run `npm run auth-emails`, and copy any new subject into `supabase/config.toml`. After merging, update production's templates (see "Account emails" in [.claude/rules/emails.md](.claude/rules/emails.md)).
- If you changed a flow the end-to-end tests cover, emails, `supabase/migrations` or `e2e/`, and Docker is running on this computer, run the test files that cover your change, such as `npm run test:e2e -- e2e/gift-funds.spec.ts`. Don't run the whole suite locally: the End-to-end tests check on the pull request runs every file. Without Docker, leave it all to that check.
- Other sessions on this computer use the same local Supabase and the tests' port, 3100, so `npm run test:e2e` and `npm run e2e:db` take turns across worktrees. When another worktree has the turn, the command says so, waits, and starts by itself. Run it in the background, since the wait can be several minutes. Don't stop the other run, and don't copy `e2e/` to another port to avoid the wait (see "One run at a time" in [e2e/README.md](e2e/README.md)). After adding a migration, run `npm run e2e:db` first.
- If you changed `extension/` or a site file it's built from (`src/lib/extension.ts`, `clean-link.ts`, `gtin.ts`, `item-categories.ts`, `item-match.ts`, `retailers.ts`, `store-item-name.ts`, `store-purchases.ts` or `wishlist-import.ts`), also run `npm run extension:build` and `npm run test:extension`. The tests skip when this computer has no saved store pages. See "Tests" in [extension/README.md](extension/README.md).
- If you changed `mobile/`, `extension/src/product-reader.ts`, a file the app imports through `@shared/*`, or a loader or server action the app calls (see [.claude/rules/mobile-app.md](.claude/rules/mobile-app.md)), also run `npm run lint`, `npm run check` and `npm test` in `mobile/`. The **App tests** check (`.github/workflows/mobile-tests.yml`) runs `npm test` again on the pull request.
- If you changed components, stories or styles, the **Story screenshots** check will show what changed. You can't take its pictures locally (see "Story screenshots" in [.claude/rules/visual-tests.md](.claude/rules/visual-tests.md)).
- If you added stories, check that none sets `chromatic: { disableSnapshot: false }` unless Brian asked for it. Chromatic stays at about 40 snapshots (see "Visual tests (Chromatic)" in [.claude/rules/visual-tests.md](.claude/rules/visual-tests.md)).
- `npm run lint` fails right now. `eslint.config.mjs` imports `eslint-plugin-storybook`, which isn't in `package.json`.

## After opening a pull request

- Every push starts the checks again. One that changes the site uses about 45 minutes of machine time, and GitHub runs only 20 machines at once for the whole repo, so extra pushes hold up every open pull request:
  - Finish the work and check it yourself before the first push.
  - Let the checks finish, then send every fix in one push. Push sooner only when the running commit is already known to be broken.
  - Merge `main` into the branch only to fix a conflict, or when the branch needs something new on `main`. Being behind `main` doesn't block a merge, and the checks already test the pull request merged with `main` as it was at the last push.
- `main` only takes a pull request once its required checks pass. `gh pr checks <n> --required` lists them, and the ruleset on `main` in the repository's settings sets them. An admin can merge past a failing one, but do that only when the user asks for it on that pull request.
- A workflow with a required check must start on every pull request, so give it no `paths` under `pull_request`. Otherwise a pull request it skips can never merge. Chromatic's checks can't be required, since they don't run on every commit. Don't require `Vercel` either: pull requests don't deploy, so it never reports on them (see "Previews").
- Merge pull requests with squash (`gh pr merge <n> --squash`), so each one lands on `main` as a single commit named after it. Branches here are small, and most of their extra commits are accepted screenshots and merges of `main`. PRs merged before 2026-12-11 used merge commits. When a branch does need updating, merge `main` into it, never rebase: that needs a force-push.
- Turn on GitHub's auto-merge (`gh pr merge <n> --squash --auto`) only when the user asked to merge that pull request, and never on one that adds a migration: it could go live before anyone runs the migration. Auto-merge waits only for the required checks, so make sure the others, such as `Website build` and `Unit tests`, have passed before you turn it on. It works only while **Allow auto-merge** is on in the repository's settings.
- When the PR's `chromatic`, `Website build`, `Story screenshots` and `End-to-end tests` checks finish (the last three report on every pull request, and pass in seconds when it changes nothing they test), merge it yourself if "Merging without asking" below allows it. Otherwise publish a review page. There's no `Vercel` check to wait for, since pull requests don't deploy (see "Previews"). While Chromatic is paused, don't wait for `chromatic`; the page uses the Story screenshots pictures instead. Publish it with the `pr-review-page` skill (`.claude/skills/pr-review-page`) and give the user the link. End that turn with an Accept and merge button. The skill says how to set it up and what to do when the user clicks it.

### Merging without asking

Merge a pull request without asking, and skip its review page, when all of these are true:

- Your session opened it, for work the user asked for, and they haven't asked to see it before it merges.
- Every check on its latest commit passed, not only the required ones. Ignore `UI Tests` and `UI Review`, which wait for a person. The one exception is **Story screenshots**, which fails until its new pictures are accepted.
- If **Story screenshots** found changes, you looked at every changed picture, and each one shows only what the work was meant to change. Then accept them with `npm run screenshots:accept` and wait for the check to pass. Leave Chromatic alone: `main`'s daily build accepts its own changes.
- Every review comment on it, including Copilot's, is fixed or answered.
- It changes nothing in the list below.

Ask first, with the review page, when it changes any of these:

- `supabase/`, or anything else about the database
- signing in, or who can see or do something, including gifts hidden from a list's owner
- what gets sent to people, to whom or when: emails, pushes and texts
- the privacy policy, the terms or analytics
- payments, or what a delete removes
- `extension/`, or native code in the phone app, since a merge sends those to Google or to testers
- how the repo runs: `.github/`, `vercel.json`, packages, `CLAUDE.md`, `AGENTS.md`, or a skill

If you aren't sure, ask. A merge goes live on regibee.com within minutes, and there's no staging site.

Merge with `gh pr merge <n> --squash --match-head-commit <full sha>`, so it stops if someone pushed since you checked. Once it's live, open the page you changed if it's public. Then tell the user in two or three lines what merged and anything they should look at. If the page is broken, say so right away and offer to revert the pull request.
