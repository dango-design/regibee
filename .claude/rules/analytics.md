---
paths:
  - "src/lib/analytics-*"
  - "src/lib/new-accounts.ts"
  - "src/lib/signup-source*"
  - "src/lib/use-count-signup-opened.ts"
  - "src/lib/account-prompt*"
  - "src/lib/registry-create.ts"
  - "src/app/(protected)/layout.tsx"
  - "supabase/reports/**"
  - "src/instrumentation-client.ts"
  - "next.config.ts"
  - "src/lib/actions/**"
  - "src/app/api/extension/**"
  - "src/app/**/page.tsx"
  - "mobile/src/lib/analytics.ts"
  - "src/components/gift-idea*"
  - "src/components/inspiration*"
  - "src/lib/actions/inspirations.ts"
  - "src/components/privacy-policy*"
---

# Analytics

## Analytics

- PostHog counts what people do, so we can see which features get used and where people stop. The plan and the choices behind it are in the "Plan: adding PostHog analytics to Regibee" doc.
- Events and their properties never name a person or open a list: no names, emails, messages, item names or links, list slugs, invite tokens, or anything about a gift idea, not even that one exists. Something saved to Inspiration is counted (`inspiration_saved`), with nothing about it. A gift someone writes down in their gift history is counted (`gift_written_down`), with nothing about it. Anyone with a PostHog login can read what's there, and unlike the support pages, nothing records who looked.
- Session recordings are the one place PostHog sees what a page shows: names, items, messages and comments on the screen. They never get what's typed into a field, a list slug or invite token, a gift idea, a save in Inspiration or a support page (see the recording bullets below).
- The server sends most events. Server actions and API routes call `track` (`src/lib/analytics-server.ts`) after a save succeeds. The phone app runs the same server actions, so those count for both. `AnalyticsEvents` in that file lists every event and the only properties it may carry; add one there on purpose. Guests' events (`{ guest: true }`) go with a new random id and no person profile.
- Lists, events and items are made in several places: their forms, the New page (`startPlan`), an invitation, a list request, a group's exchange, "Plan it again", an accepted suggestion and the extension's import. Each one calls `track` itself. Until December 2026 only the forms did, so PostHog showed almost no new lists or events. When you add another place that makes one, call `track` there. Items an Elfster sync adds by itself aren't counted.
- `item_added` says how the item was added (`source`) and which baby checklist entry it was for (`checklist_entry`, the entry's key). Both come from `itemOrigin` in `src/lib/item-source.ts`, which lists the sources. `checklist_pick` is a product Regibee suggested, `checklist_placeholder` an entry added with no product, and `checklist_other` the owner's own product for an entry. It works them out on the server from the saved item, so older apps and extensions count too. The key is one of ours, never the item's name. Items added from a product page with the extension are counted since December 2026, so `item_added` goes up then.
- `account_confirmed` counts each new account once, however it was made (`noteNewAccount`, `src/lib/new-accounts.ts`).
- Its `source` says what kind of page or email led to the account: one word from the list in `src/lib/signup-source.ts`, never a link. A sign-up or log-in link names it with `from=`, as the offer of an account and its emails do. Without one, the page in `redirect=` decides, so a new sign-up link on an invitation or a list needs nothing extra. Add a word there for a new kind of page. The email form saves the word on the account (`signup_source` in Supabase's user metadata), since the confirmation link may open in another browser. Google and Apple can't save it, so the website's callback link and the app's `X-Signup-Source` header carry it. All of these come from the browser, so the server keeps only words on the list. `unknown` is an app without this change, and accounts from before it, December 2026, have no source.
- `signup_opened` counts the sign-up page once someone taps, types or scrolls there, or has it on screen for 10 seconds (`useCountSignupOpened`). Use it, not page views of `/signup`, which are mostly bots. Its `source` is how taps on an email's "Sign up free" are counted (`email_rsvp`, `email_gift`): mail scanners open those links too, but leave sooner.
- `account_active` says an account used the website while signed in. The signed-in layout sends it, about once per visit, and it never says which page. Count active accounts (DAU, WAU, MAU) with `account_active` and the app's `$screen` events, for people with a profile. Don't count them from page views: the website's visitor id lasts only as long as a tab, so each tab looks like a new person.
- The website's browser sends page views, a few clicks and two views, of the offer of an account and of the sign-up page (`trackClick`, `src/lib/analytics-client.ts`), heatmaps and session recordings. `src/instrumentation-client.ts` starts PostHog without autocapture, surveys, or network and console capture, and never identifies the account. It sends through `/ingest` on our domain (rewrites in `next.config.ts`).
- Recordings need a session id that lasts across page loads, and PostHog's cookieless mode doesn't record. So the website keeps a random visitor id and session id in session storage, which the browser clears when the tab closes. Nothing goes in cookies or local storage.
- Recordings hide every field's value. Every word and attribute on the page goes through `scrubLinksInText` and `scrubAttribute` (`src/lib/analytics-urls.ts`), which hide slugs, tokens and ids in links. Recording stops before a gift idea, inspiration, gift history or support page and starts again after it (`onRouterTransitionStart` in `src/instrumentation-client.ts`), and those pages' content and the gift idea dialog carry the `ph-no-capture` class, which records as a blank box. A new page or dialog that shows gift ideas or the gift history, or anything only the support team may see, needs both: a line in `isUntrackedPath` and `ph-no-capture` on its content. A dialog renders outside the page, so it needs its own.
- The phone app isn't recorded.
- The phone app sends screen views, app opens, views, taps and closes of the offer of an account, and opens of the sign-up screen (`mobile/src/lib/analytics.ts`), and identifies the account by its user id only. A signed-out phone keeps one random id until someone signs in, and gets a new one only when they sign out (`useAnalyticsAccount`).
- Every address goes through `src/lib/analytics-urls.ts` first. It turns `/r/<slug>` into `/r/:slug`, hides tokens and ids, drops query strings and page titles, and lists the pages and app screens that send nothing (gift ideas, inspiration, the gift history, support). Any new page with a secret in its address needs a line in `SECRET_SEGMENTS` there, with a test.
- Deleting an account deletes its PostHog person and events (`deleteAnalyticsPerson`).
- Nothing is sent without a key. On Vercel, set `NEXT_PUBLIC_POSTHOG_KEY` (the production project's token, `phc_…`) for production only, so previews and local runs send nothing. Account deletion needs `POSTHOG_PERSONAL_API_KEY` (a personal API key with the `person:write` scope) and `POSTHOG_PROJECT_ID`. The app reads `EXPO_PUBLIC_POSTHOG_KEY` from its EAS environment: the production project's token in `production` and `preview`, and none in `development`. While testers are the app's only users, preview and testing builds send so we can see how they use it. Their screen views count with real users' in the one project, so take the key off `preview` when the app goes to the stores. App updates are published with the `preview` environment, so adding or removing it there reaches testers' phones with the next update, without a new build.
- The PostHog project needs these settings, or the privacy policy is wrong: "Discard client IP data" on, the GeoIP transformation on (the policy says PostHog gets a rough location), surveys off, and session recording on for web only, with a sample rate and minimum duration that keep it under the plan's free recordings a month (5,000 on the free plan). Leave network and console capture off. The code sets heatmaps and masking itself. In the organization's settings, leave "Enable PostHog features that use third-party AI services" off: recordings show names and comments, and the policy doesn't mention AI companies.
- PostHog works out a rough location (country, region, city) from the IP address of each browser and app event. Server events set `$geoip_disable`, since their address is Vercel's.
- A new event or property is a change to what we collect, so it goes with a privacy policy change too.

## The weekly growth brief

- Claude writes a short brief on Monday mornings, from a scheduled task on Brian's computer. It says how Regibee is growing, what people do, where they stop, and one thing worth building next, with the evidence.
- The database says how much: accounts, lists, events, RSVPs and gifts. `supabase/reports/growth.sql` counts them by week, for the time before PostHog too. It only reads and returns only counts. Never add a name, an email, an id, a title or a link to what it returns.
- PostHog says how: active accounts, the pages people open, and where they stop. The "Regibee growth" dashboard there has these, and the saved action "Active account" is the one meaning of an active account. Its weeks start on Monday, like the report's.
- The main number is `hosts_with_response`: people whose list or event got an RSVP or a gift that week. Daily active accounts will always look low, since people come to Regibee around an occasion.
- The report leaves out only the support team (`support_emails`). Testers (`star_emails`) host real events, so they count as users. PostHog can't tell by itself who is on the team. Its dashboard leaves out people with the property `$internal_or_test_user` set to true, so set it there on the person of anyone who joins the support team (found by account id), and on nobody else. Never put an account id in this repo.
- Page views of `/signup` aren't interest; `signup_opened` is. Most views are bots that open a page, follow its sign-up link and leave within 8 seconds (checked December 2026). Visits of under 2 seconds have no recording, and most of those are bots too.
- Change a count's meaning in the file's comment and here together. When the file changes, check it against rows you know, in a transaction that rolls back.

## Replies to comments

- Since December 2026 a reply to a comment on an invitation sends both a push and an email. `supabase/reports/replies.sql` says how often that happens and how many of each get opened, for guests and for hosts, over the last 30 days. Use it to decide whether both are needed. It only reads and returns only counts, like the growth report. Run it the same way. Its "without team" rows leave out only the support team, so testers count as users there too.
- Emails are in `comment_reply_emails`, with their delivery (from Resend's webhook) and first open (from an image in the email, as invitations do it, see [event-messages-and-sends.md](event-messages-and-sends.md)). Neither goes to PostHog.
- Pushes are in `push_sends`. Every kind of push carries a random id (`ref`). When someone taps one, the app sends the id back (`pushes.recordPushOpen`) and `opened_at` is saved, so the same numbers exist for every kind.
- Read the rates with care. Email opens run high, since Apple Mail loads images by itself. Push opens run low: an app from before this change doesn't report taps, and reading a push on the lock screen isn't a tap. `app_emails_opened` is the useful one: people who had the push and opened the email too.
