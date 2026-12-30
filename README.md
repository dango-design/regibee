# Regibee - One Registry, Every Store

A gift registry app built with Next.js, Supabase, and Tailwind CSS. It started as a baby registry and now also handles birthdays, Christmas, weddings, housewarmings and graduations. You add items from any store and share one link. Guests reserve gifts without signing up.

## Features

### Building a registry

- **Baby or personal registries** - Choose a type when you create a registry. A personal registry can name an occasion (birthday, Christmas, wedding, housewarming, graduation or other), which changes its labels and placeholders. Baby registries start with 10 categories. Personal registries start with none.
- **Items from any store** - Paste a product link and Regibee fills in the title, price and picture from that page where it can. You can also type the details yourself.
- **Browser extension** - The Chrome extension brings the items on your Amazon, Target, Walmart and Pottery Barn Kids registries into Regibee, with their registry links. On any shop's product page, it can also add that one item, or save it as a gift idea for someone else. See [extension/README.md](extension/README.md).
- **Gift ideas for other people** - See something that would suit your mom? Save it as a gift idea, to think about before her birthday. Ideas are grouped by who they're for, on the Saved tab's Gift ideas view (`/dashboard/saved/ideas`), with a link, price, picture and note, and a "Bought it" tick. Only you can see them: they aren't on any list, have no link, and the person never hears about them. Save one by pasting a link, from the Android share sheet, or from the Chrome extension.
- **Inspiration** - Save a reel, a TikTok or any link to come back to, with a note, even when it's a look and not a product. The Saved tab's Inspiration view (`/dashboard/saved/inspiration`) keeps them, and only you can see them. Add to a wishlist puts a product on a list without the video or your note.
- **iPhone and Android app** - Share a product to Regibee from any store's app or Safari, and it's added with its name, price and pictures. The app also manages registries and shows gift activity. See [mobile/README.md](mobile/README.md).
- **Baby checklist** - Baby registries get a checklist of 100 suggested items in 10 categories (Nursery & Sleep, Feeding, Diapering, Gear & Travel, Bath, Clothing, Health & Safety, Toys & Books, Maternity & Postpartum, Gifts & Extras). Add the ones you want and dismiss the rest.
- **Cash funds** - Set up money goals, such as a diaper fund or a college fund. Guests pledge an amount and pay you directly by Venmo, PayPal or Zelle. Regibee doesn't handle money.
- **Items you already bought** - Mark an item as bought by you. Guests can still give it by sending you the money for it. With a US ZIP code and the sales tax option on, Regibee adds estimated sales tax to the price of these items.
- **Open to used** - Mark an item as fine to buy used, with a minimum condition.
- **Guest suggestions** - Guests can suggest items. You accept or decline them on the registry page.
- **Co-managers** - Invite a partner or family member by email or with an invite link. Managers can add and edit items, see gift activity and manage categories.
- **Gift activity** - See who reserved what, and cancel a reservation if you need to.
- **How long a gift is held** - A reserved gift is held for the guest while they buy it, then goes back on the list if they don't say they bought it. Each list's managers choose how long in its settings: 12 hours, 24 hours (the default), 2 days, 3 days or a week.
- **Hide what's been reserved from me** - A list's owner can choose not to see what people reserve or pledge, on the website and in the app, and gets no gift emails. Guests still see what's taken, so nobody buys the same thing twice, and co-managers still see everything. Regibee turns it on when the owner adds a personal wishlist to a gift exchange. A list marked "I keep this list for my child" always shows reservations, so the parent can plan.

### Giving gifts

- **No account needed** - Guests open the share link (`/r/your-slug`) and reserve a gift without signing up. Regibee gives them an anonymous Supabase session behind the scenes.
- **No duplicate gifts** - Reservations go through a database function that locks the item's row (`SELECT ... FOR UPDATE`), so two guests can't both take the last one.
- **Shipping address after reserving** - A guest sees your shipping address only after they reserve an item. It's also in their confirmation email.
- **Emails** - Every manager gets an email when someone reserves an item, gives an item you already bought, pledges to a cash fund or suggests an item. Guests who give their email get a confirmation with a signed link back to the registry that highlights their gifts.

### Planning events

- **One New button** - "New" on the dashboard and the Events tab asks three questions: what you're planning (18 occasions, from a baby shower to a potluck or a meal train), who it's for (you, a couple, your child, someone else, everyone, or no one) and how gifts work. Occasions where guests usually bring no gifts, like a potluck or a game night, skip the gifts question. Then it makes everything in one go: the event, a gift list for you or your child linked to it, a link to someone else's list, a Secret Santa draw, a sign-up sheet, or a "No gifts" note. "Ask them to make one" emails the person the event is for a link (`/list-request/<token>`); the list they make is linked to the invitation as soon as it exists. "Make just a wishlist" skips the event. The full registry and event forms are still a link away.
- **Events with invitations** - Plan a baby shower, birthday, kid's birthday, gift exchange, Christmas party, bridal shower, wedding, retirement or any other event on the Events tab (`/dashboard/events`). Add the date, time, place, who's hosting and a message for guests. Choosing an occasion sets sensible defaults: a gift exchange turns on the name draw, a kid's birthday asks how many kids are coming.
- **Your own invitation** - Upload a picture of the invitation you designed, or a photo. Guests see it at the top of the event page and in their email.
- **Guest list and emails** - Add guests one at a time, paste a list from a spreadsheet, or copy the guests of another event you host. A family or couple can share one invitation. Adding a guest emails nobody: the host picks guests and sends an invitation, a save the date or a reminder from the composer, now or at a set time. Each guest gets their own RSVP link. The guest list shows how far each invitation got (delivered, opened, viewed or bounced). Replies to the email go to the host.
- **RSVPs** - Guests answer Going, Maybe or Can't go, say how many people are coming (and, if the host asks, how many are kids), and leave a note. They don't need an account. The host chooses who can RSVP from the plain event link: anyone, people who ask and are approved, or invited guests only. The host sees counts, can change an answer they heard in person, and can download the list as a CSV.
- **RSVP questions** - The host can ask for a meal choice (one for each person coming), dietary needs, the names of plus-ones, or anything else, each required or optional. A wedding starts with a meal choice, plus-ones and dietary needs; a kid's birthday, a potluck and a get-together ask about dietary needs. The guest list shows each guest's answers and counts the meals for everyone going, and the CSV has a column per question.
- **Messages to guests** - "Message everyone going" emails the guests the host picks (going, going and maybe, or everyone who hasn't said no), up to five times a day, with replies going to the host. After the host changes the date, time or place, Regibee asks whether to tell guests, and whom. The day before the event, everyone going or maybe gets a reminder, and so do invited guests who haven't replied while RSVPs are open. It has their RSVP, the time, the place and anything they signed up to bring. A daily job (`/api/cron/event-reminders`) sends it, and the host can turn it off. The event page lists what went out.
- **Co-hosts** - Invite co-hosts by email or with a link, as "Can edit" or "Can view". A co-host who can edit does everything the owner does except cancel or delete the event and manage other co-hosts. The owner can hand the event to a co-host.
- **Gifts on the invitation** - Link any number of registries: your own, or anyone's by pasting its share link, like the parents' registry for a shower a friend is throwing. Linking a registry gives no rights over it, and the registry's owners get an email saying it was linked and can unlink it from their registry's page. Guests see a few gifts still needed right on the invitation, and a gift note like "Bring a book instead of a card". When a guest follows a gift link from their invitation, the gift form already has their name and email, and the gift is matched to their RSVP.
- **Sign-up sheets** - Add a sign-up sheet for things to bring ("Sides, 3 needed") or days to help ("Tue, Nov 18: Dinner"). Start from a potluck, meal train or volunteer preset, or an empty sheet, and add a row for each day of a meal train in one go. Guests pick rows in their RSVP ("I'll bring…") and say what they're bringing, with no account. Each row locks in the database while it's claimed, so two guests can't take the last spot. Guests see what's left and what others are bringing, but not who; the host sees who took each spot, on the sheet and on the guest list. A potluck or meal train starts with its sheet. A meal train has no party: guests answer "I can help" or "Not this time", and only people who signed up for a day see the drop-off address, on their link and in their email.
- **Gift exchanges** - Turn on a gift exchange (Secret Santa) with a budget and a draw date. Guests join when they RSVP and add a wishlist link or gift ideas, plus a shipping address when there's no get-together and gifts are mailed. The host sets pairs who won't draw each other, then draws names. Each person gets an email with their person, and sees them on their own RSVP link. Nobody else, the host included, can see who drew whom. A Secret Santa who reserves a gift on their person's Regibee wishlist shows up as "Secret Santa" to the wishlist's owner, everywhere.
- **Plan it again** - Copy an event to the same date next year, with its guests, co-hosts, Planning tab, registries and gift exchange settings. A gift exchange avoids last year's pairs.
- **Groups** - Keep a guest list as a group, like "The Chens" or "Book club": save an event's guest list as a group, or make one on the Events tab. "Invite a group" on an event's Add guests adds everyone at once. A group's page starts its gift exchange, and the next one copies it a year later with whoever is in the group then, keeping its budget and exclusions and avoiding last year's pairs. Share a wishlist with a group from its Settings page, and people in the group who have an account see it on their Following page, and on your profile when it's shown there, even when it's private.
- **Celebrating you** - When someone else's event links your registry, your Events tab shows it, and your registry's page lists it with an Unlink button.
- **Calendars and maps** - The event page has Google Calendar and .ics links, and a map link for the address. Event pages are always hidden from search engines.

### Privacy

- **Anyone with the link can open it** - A registry's link (`/r/<title>-<code>`) opens it for anyone, with no account, so guests never need to sign up. New links end in 12 random characters, so they can't be guessed. Links made before November 2026 end in 6, and getting a new link gives them 12.
- **Private, anyone with the link, or public** - "Private" opens only for you and your co-managers. "Anyone with the link", the default, keeps a registry out of search engines. "Public" lets search engines list it too. Who sees a list on your profile is a separate choice (see below).
- **Get a new link** - On a registry's Settings page, any manager can turn its link off and get a new one, for when a link went further than it should. Guests' gift emails still lead to their gifts (`src/lib/list-links.ts`). Anyone else with the old link sees "This link doesn't open a list".

### Profiles and following

- **Profiles** - Every account has a profile at a link like `/u/jane-doe-k7m2p9qx4t`. The random id at the end is what's looked up, so the link can't be guessed and survives a name change. A profile shows only the registries its owner chose to show there. Profiles are hidden from search engines.
- **Finding people** - The Following page searches by name, for people who chose to show up in search, or by a whole email address, for people who turned on email search. Results never show email addresses. When an address finds nobody, you can email it a follow invite (`/follow-invite/<token>`), which the person accepts after signing in or signing up.
- **You choose which registries appear** - Each registry's owner picks who sees it on their profile: nobody, friends, followers, or everyone (public lists only). A private list never shows on a profile.
- **Follows need approval** - Following someone sends them a request. They approve or decline it on their Account page, and can get an email about it (at most one a day from the same person).
- **Friends tab** - `/dashboard/following` shows the people you follow in a row at the top, with a ring on anyone who has a birthday soon or added something this week. Under them, a feed shows what's new from the last 30 days: items they added, lists they started and people who followed you back, with birthdays in the next two weeks first. The Lists filter shows every list you can see, grouped into "Coming up", "Anytime" and "Past events", and so does the tab itself when there's nothing new. "Birthdays coming up" lists the birthdays in the next 30 days of people who approved your follow, and of the children whose lists they show on their profiles.
- **Gift profiles** - On the Account page, anyone can add their birthday (month and day), sizes, favorite colors, likes, things to skip and notes. They choose who sees the birthday, the sizes, and the likes and dislikes: only them, friends, followers or everyone. A list kept for a child ("I keep this list for my child") gets its own gift profile on its Settings page.
- **Birthday emails** - Ten days before the birthday of someone you follow, who approved you, a daily job (`/api/cron/birthdays`) emails you a link to their wishlist or profile. Each email is logged in `reminder_log`, so it's never sent twice. Turn them off on the Account page.
- **Follow back and friends** - Approving a request, or answering a follow invite, offers a one-tap "Follow back", and so do your followers on the Account page and a follower's profile. Following back is a request like any other. Two people who follow each other are friends.
- **People search** - Search by name or username on the Following page. Only people who turned on "Show me in people search" appear. If you're searchable, your own profile shows up too, labeled "That's you".
- **Follow from a registry** - A registry that's shown on its owner's profile says who shared it and has a Follow button.
- **Blocking** - Blocking someone removes any follow between you, stops their follow requests, and hides your profile and search result from them while they're signed in.

### Accounts and demo

- **Sign-up and password reset** - Accounts use an email and password. "Forgot password" sends a reset link by email. The Account page changes the password.
- **Delete account** - On the Account page and in the app. The confirmation lists what goes: registries only you manage, with their items, gifts and photos; your events, with their guest lists; your profile and follows. A registry other people help manage stays with them, and the co-manager who joined first becomes its owner. `DELETE /api/account` does it (`src/lib/account-deletion.ts`).
- **Demo** - `/demo/dashboard` is the owner's side, signed in as the sample couple Remi & Max: a baby registry and a birthday wishlist, events with guest lists and RSVPs, following and profiles, and a guide to all of it. `/demo` is the gift giver view. No account needed, and nothing is saved. The demo pages mirror the real ones under `/demo` (`/demo/r/...`, `/demo/e/...`, `/demo/u/...`) and use the same components, with stand-ins for their server actions.

## Tech Stack

- **Framework:** Next.js 16 (App Router, Server Components, Server Actions)
- **Database & Auth:** Supabase (PostgreSQL + RLS + Auth)
- **Styling:** Tailwind CSS v4 + shadcn/ui
- **Email:** Resend
- **Visual tests:** Storybook, with Chromatic and a Playwright screenshot check ([story-screenshots/README.md](story-screenshots/README.md))
- **End-to-end tests:** Playwright, against local Supabase with a Mailpit inbox ([e2e/README.md](e2e/README.md))
- **Deployment:** Vercel

## Getting Started

### Prerequisites

- **Node.js 20.9 or later** (Next.js 16 doesn't run on older versions)
- **npm**
- A free [Supabase](https://supabase.com) account

### 1. Clone and install

```bash
git clone git@github.com:dango-design/regibee.git
cd regibee
npm install
```

### 2. Set up Supabase

1. Go to [supabase.com](https://supabase.com) and create a new project (free tier works fine for dev)
2. Copy the env example and fill in your credentials:

```bash
cp .env.local.example .env.local
```

3. Find your credentials in the Supabase Dashboard:
   - Go to **Project Settings > API**
   - `NEXT_PUBLIC_SUPABASE_URL` = the **Project URL** (e.g., `https://abcdefg.supabase.co`)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = the **anon / public** key
   - `SUPABASE_SERVICE_ROLE_KEY` = the **service_role** key (keep this secret)

4. Run the database migrations:
   - Go to **SQL Editor** in your Supabase Dashboard
   - Run every file in `supabase/migrations` in name order, the way `ls` lists them, starting with `001_initial_schema.sql`. Two files start with `009` and two with `015`; name order runs each pair in the right order. Files after `017` are named by the time they were made, like `20261110113500_<name>.sql`, so they come after the numbered ones.
   - For each file, paste its contents in and click **Run**
   - You should see "Success. No rows returned" — that means it worked

5. Enable anonymous sign-ins (required for gift givers to reserve items without an account):
   - Go to **Authentication > Providers > Anonymous Sign-In**
   - Toggle it **ON** and save

### 3. Run the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). You should see the landing page. Click **Sign up** to create an account and start building a registry.

### Quick walkthrough

1. **Sign up** with an email and password. If your Supabase project asks new users to confirm their email (new projects do by default), use an address you can read and click the link it sends.
2. **Create a registry** — choose Baby or Personal and give it a title. The date, welcome message, ZIP code and payment methods are optional.
3. **Browse the checklist** (baby registries only) — click "Checklist" to see the 100 suggested items and add the ones you want.
4. **Add your own items** — click "Add Item" and paste a product link. Regibee fills in what it can find on the page.
5. **Fill in Settings** — click "Settings" to add the names guests see (for example "Denise & Brian") and your shipping address. Under Managers, invite a co-manager by email or with a link.
6. **Share your registry** — click "Share Link" to copy the public link (for example `/r/your-slug`).
7. **Try the gift giver view** — open that link in a private window and reserve an item. Your shipping address appears after you reserve.
8. **Fill in your profile (optional)** — on a list's page, open Share and pick who sees it under "On your profile". Then open Account from the menu and click View profile.
9. **Try following (optional)** — sign up a second account in another browser. On its Following page, search for the first account by name or email and click Follow. Approve the request on the first account's Account page. The first account's registries now appear on the second account's Friends tab.

## Project Structure

```
src/
├── app/
│   ├── (auth)/           # Log in, sign up, password reset, email change
│   ├── (protected)/      # Pages that need an account
│   │   ├── dashboard/
│   │   │   ├── (tabs)/        # Home, Gift lists, Saved, Events and Friends (following)
│   │   │   ├── registry/      # A list's page, its checklist and settings, and New list
│   │   │   ├── events/        # An event's host page, its edit page, and New event
│   │   │   ├── groups/        # Saved guest groups
│   │   │   ├── account/       # Account settings
│   │   │   └── new/           # The New picker
│   │   ├── share/        # Where shared links land
│   │   └── support/      # The support team's read-only view
│   ├── api/
│   │   ├── app/          # The phone app's routes (loaders, actions, web view sign-in)
│   │   ├── extension/    # The browser extension's API
│   │   ├── cron/         # Daily and hourly jobs
│   │   ├── webhooks/     # Resend's delivery webhook
│   │   └── account/      # Deletes the signed-in account
│   ├── r/[slug]/         # A list's guest page
│   ├── e/[slug]/         # An event's invitation and RSVP
│   ├── u/[profile]/      # Profiles
│   ├── group-gift/       # Group gift pages
│   ├── invite/, host-invite/, follow-invite/, list-request/  # Invite links
│   ├── demo/             # Demo pages with sample data, under /demo
│   └── page.tsx          # Landing page
├── components/           # App components, many with a Storybook story beside them
│   ├── ui/               # shadcn/ui components
│   └── base/             # Shared inputs, buttons, menus and other building blocks
├── lib/                  # Page loaders, rules and their tests, emails, shared code
│   └── actions/          # Server actions, also called by the phone app
├── middleware.ts         # Refreshes the Supabase session on each request
└── utils/supabase/       # Browser and server Supabase clients
extension/                # Chrome extension (see extension/README.md)
mobile/                   # iPhone and Android app (see mobile/README.md)
e2e/                      # End-to-end tests (see e2e/README.md)
story-screenshots/        # Screenshot test of every story (see story-screenshots/README.md)
supabase/                 # Migrations, local config and auth email templates
```

## Database Schema

The files in `supabase/migrations` hold the full schema, the access rules (RLS) and the database functions, such as the one that reserves gifts. Every table has RLS turned on. Many tables have no access policies at all, so only server code using the service-role key can read or write them. [CLAUDE.md](CLAUDE.md) and the files it lists under "Rules by area" explain which rules each part of the app depends on.

## Deployment

### Vercel

1. Push to GitHub
2. Import the repo in [Vercel](https://vercel.com)
3. Add environment variables from `.env.local`
4. Deploy

Only `main` deploys. `git.deploymentEnabled` in `vercel.json` turns other branches off. See "Previews" in [CLAUDE.md](CLAUDE.md).

### Environment Variables

| Variable | Where | Description |
|----------|-------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Client + Server | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client + Server | Supabase anon key (safe to expose - RLS protects data) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Admin key - never expose to client |
| `NEXT_PUBLIC_SITE_URL` | Client + Server | The site's address, used in links in emails. Defaults to `http://localhost:3000` |
| `RESEND_API_KEY` | Server only | Resend key for notification emails |
| `RESEND_TEST_RECIPIENT` | Server only | Optional. Sends every email to this address instead, for testing |
| `CRON_SECRET` | Server only | Needed by the five daily jobs in `vercel.json`. Vercel Cron sends it, and without it the jobs don't run: no reservation reminders, no releasing reservations that ran out, no completion discount emails, no event reminders the day before, no birthday reminders, no daily test of `main`. Supabase's account email check sends it too, from the `cron_secret` secret in Supabase Vault |
| `ALERT_EMAIL` | Server only | Where to send warnings about the site itself: when Supabase's hourly limit on account emails is nearly used up, or used up, when basic accounts' emails in a day reach 1, 10, 100 and 200, and when the daily test of `main` didn't start. Several addresses go with commas between them. Without it, nothing is sent. See "Account levels" and "Account emails" in [.claude/rules/emails.md](.claude/rules/emails.md) |
| `GITHUB_TESTS_TOKEN` | Server only | Production only. Lets the daily job start the end-to-end tests on `main`. Without it, they don't start. See "The daily test of main" in [e2e/README.md](e2e/README.md) |
| `AUTH_EMAIL_HOURLY_LIMIT` | Server only | Optional. The number set under Authentication → Rate Limits in Supabase, for those warnings. Defaults to 30 |
| `EMAIL_TRANSPORT`, `MAILPIT_URL` | Server only | End-to-end tests only. `mailpit` sends every email to the local Mailpit inbox instead of Resend. See [e2e/README.md](e2e/README.md) |

For how the live site and database are run, see [CLAUDE.md](CLAUDE.md). It lists a file of rules for each area, such as [.claude/rules/visual-tests.md](.claude/rules/visual-tests.md).
