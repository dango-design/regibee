---
paths:
  - "src/app/*/support/**"
  - "src/components/support/**"
  - "src/lib/support*"
  - "src/lib/suspensions*"
  - "src/lib/actions/support.ts"
  - "supabase/migrations/*_support_actions.sql"
  - "src/components/read-only*"
  - "src/components/list-manage-view*"
  - "src/components/event-manage-view*"
  - "src/components/registry-settings-view*"
  - "src/lib/registry-settings-page*"
  - "src/components/checklist-manager*"
  - "src/components/account-settings*"
  - "src/components/dashboard-home*"
  - "src/components/event-form*"
  - "src/components/group-manager*"
  - "src/components/group-gift-page*"
  - "src/components/owner-list-top*"
  - "src/components/item-card*"
  - "src/components/home-feed*"
  - "src/lib/list-page*"
  - "src/lib/events-page*"
  - "src/lib/checklist-page*"
  - "src/lib/people-page*"
  - "src/lib/dashboard-page*"
  - "src/lib/app-loaders.ts"
  - "e2e/support-view*"
  - "e2e/support-actions*"
---

# Support view

## Support view

- `/support` lets the support team find any account or list and see it, and the account's events, as their owner does, without being invited. The code is in `src/lib/support.ts`, `src/app/(protected)/support` and `src/components/support`. The tables are in `20261123064207_support_view.sql` and `20261201082711_support_views_events.sql`.
- An account is on the support team when its confirmed email address is in `support_emails`. Add someone in the Supabase SQL Editor. Never put their address in a migration or any other file, since the repo is public:

  ```sql
  insert into public.support_emails (email) values (lower('person@example.com')) on conflict do nothing;
  ```

  `delete from public.support_emails where email = lower('…')` removes one. Either takes effect on their next page load.
- When someone on the team changes their account's address, their row moves to the new one by itself (see "Changing an account's email address" in [sign-in.md](sign-in.md)).
- The search on `/support` finds accounts by part of their email or name, lists and events by part of their title, and a list or profile by its pasted link (`searchForSupport` in `src/lib/support.ts`). Each account it finds brings the lists and events that account owns, up to 50 of each, so searching for a person finds their lists and events whatever they're called. Lists and events they only co-manage or co-host aren't included; their account page has those.
- `/support/reports` lists the reports people sent (see [reports.md](reports.md)).
- Everyone else gets the not-found page at `/support`. The account menu's Support link shows only to the team.
- The pages call `requireSupport` first, then read with the service-role client. There are no access rules (RLS) for the support team, on purpose: a support account's own session can read no more through the anon key, in the browser, the phone app or the extension, than anyone else's. Each support loader checks `getSupportViewer` again, and none of them are in `src/lib/app-loaders.ts`.
- A list's support page shows the list's manage page itself, as the owner sees it: `ListManageView` (`src/components/list-manage-view.tsx`) with `readOnly`, loaded by `loadListPageForSupport` (`src/lib/list-page.ts`). An event's support page (`/support/events/<id>`) does the same with `EventManageView` (`src/components/event-manage-view.tsx`) and `loadEventPageForSupport` (`src/lib/events-page.ts`). Its tabs stay live. Its details and settings show their values with nothing to change, and "Edit event" above it opens the support copy of the edit page. A list's Settings and Checklist pages have support copies too, at `/support/lists/<id>/settings` and `/checklist`, linked from the list's support page: `RegistrySettingsView` (`src/components/registry-settings-view.tsx`) with data from `loadListSettingsForSupport` (`src/lib/registry-settings-page.ts`), and `ChecklistManager` with `loadChecklistPageForSupport` (`src/lib/checklist-page.ts`). An account's Account page has one at `/support/users/<id>/settings`, linked from the account's support page: `AccountSettings` with `loadAccountPageForSupport` (`src/lib/people-page.ts`). So does its Home tab, at `/support/users/<id>/home`: `DashboardHome` with `loadDashboardForSupport` (`src/lib/dashboard-page.ts`), which shows Home as the person would see it now. The person's own visit to Home accepts their pending co-manager invites first; the support copy doesn't, so it changes nothing. An event's edit page has one at `/support/events/<id>/edit`, linked from the event's support page: `EventForm` with `loadEventFormForSupport` (`src/lib/events-page.ts`). A group has one at `/support/groups/<id>`, linked from its owner's account page: `GroupManager` with `loadGroupPageForSupport` (`src/lib/events-page.ts`), recorded as a look at the owner's account. A group gift has one at `/support/group-gifts/<id>`, linked from the list it's on and from the accounts of its organizer and the people who chipped in: `GroupGiftPage` as the organizer sees it, with every pledge, from `loadGroupGiftForSupport` (`src/lib/support.ts`). It's recorded as a look at the list, under the organizer's account. The list's managers never see a group gift's pledges, so the list's support page lists its group gifts above the owner's view. Each of the subpages of a list, an account and an event sits in `SupportSubpage` (`src/components/support/support-subpage.tsx`). The managers' Settings page and its support copy get their data from the same function in that file. The managers' pages render the same views, so a change to any of them shows on the support page too. Above the list's page, the support page adds what the owner's page doesn't say: the owner, co-managers, pending invites and old links.
- The pages are read-only, except for the two actions in "Support actions" below. `readOnly` shows every button but makes it unclickable with the HTML `inert` attribute (`ReadOnly`, `src/components/read-only.tsx`). What only opens or shows something stays live, and its links go to support pages, never to the person's own `/dashboard` pages, which would show the support account's own or nothing. The next three points list what's live on a list, on an event and on the other pages. Server actions still refuse a support account that doesn't manage the list or host the event. To let the team change something more, add that one action on purpose, with its own `isSupportAccount` check and a row in `support_actions`, as in "Support actions".
- On a list's page, these are live: the tabs, Share (it copies the link and has "Open list", and who can open the list shows but can't be changed), Preview and Settings in the "…" menu, the checklist and event links, and each item. An item's title opens its store page, its tag opens who gave it, and its "…" menu has only Share and Shop. Only `http` and `https` store links open, since people type them. The Suggestions tab's filters and Shop links work, and so do the Store perks tab's links. Items can't be dragged or edited. A private list has no Preview or "Open list", since its guest page gives the support team the not-found page. Copying a link here doesn't tick the setup card's Share step. `OwnerListTop`, `ItemCard`, `CashFundCard`, `SuggestionInbox` and `StorePerksCard` each take `readOnly` for this.
- On an event's page, everything that only looks stays live too, so the team can click through every tab: the Overview's links, the guest list's filters, each guest's details (their dialog, where a family's people still open, and nothing that copies, sends or edits can be clicked), the emails sent on Messages and the links in them (see "Copies of sent emails" in [event-sent-emails.md](event-sent-emails.md)), the linked lists (which open their support pages) and every link to the edit page. The guest list leaves out what only leads to a change, as for a co-host who can only view, and its follow buttons and CSV download. Sign-ups, Gift exchange and Comments stay inert, since they hold nothing to open. On Photos, a photo opens large, so the team can look into a report about one, and nothing can be added or removed.
- On the other pages, these are live: the section links on the Settings, Account and edit event pages, the checklist's filters and expand buttons, the edit event page's Preview, a group gift's links and share link, and on Home the person's lists, their events, the invitations they haven't answered (with no RSVP button) and "On your lists" (`supportUserId` on `DashboardHome`). An event opens its support page, not the person's own guest link, which would open the invitation as them. The rest of Home's "Needs you" and "From people you follow" stay inert.
- A dialog or panel that opens on these pages draws outside them, so give it `ph-no-capture` (see "Analytics" in [analytics.md](analytics.md)).
- A list's page leaves out the parts that ask the browser extension to read store pages (filling in details and price checks), since they'd run with the support account's extension. It shows when the list last synced with Elfster, but never starts a sync. A new part of either page that does something on its own when the page opens, with no click, needs the same.
- Every account, list or event the team opens is recorded in `support_views`, and so is showing the gifts an owner hid from themselves. If the row can't be saved, the page fails instead of showing the data. Only people with access to the Supabase project can read it, in the SQL Editor; the migration has a sample query. Owners don't see it.
- The support pages show gift ideas, account levels and every pledge on a group gift. The rest of the site shows a gift idea only to its owner, each pledge's amount and email only to the group gift's organizer, and account levels to nobody. The support pages don't show an account's gift history (see [gift-history.md](gift-history.md)).
- The privacy policy's security section says the support team can access the information in an account. Describe the team by its role ("our support team"), not by how many people are on it.

## Support actions

- The support team can do two things: mark a report handled, and suspend an account. The actions are in `src/lib/actions/support.ts`. Each one checks the support team itself (`getSupportViewer`), since a server action is a public endpoint, and records what it did in `support_actions` (`20261220232023_support_actions.sql`): who, what, which account or report, the note, and when. The migration has a sample query. Neither is in the phone app's action route (`src/app/api/app/action/route.ts`), and neither emails anyone. The words and rules are in `src/lib/suspensions.ts`, which the app shares, with tests.
- `/support/reports` opens on the open reports, with Open, Handled and All as links (`?show=handled`, `?show=all`, `parseReportFilter`). "Mark handled" asks first and takes an optional note; it saves `handled_at`, `handled_by` and `handled_note` on the report. A handled report says who handled it, when, and the note, and has "Reopen", which clears all three. Two people handling one report at once: the second is told it's done. The search page's Reports link shows how many are open.
- An account's support page has "Suspend account" at the top right, which asks for a reason. Suspending saves a row in `account_suspensions` (the reason, when, and who), records it, then bans the account in Supabase Auth for 100 years (`ban_duration`) and deletes its push tokens. "Lift suspension" takes the ban off and deletes the row. The page shows the reason, who and when, and lists the reports about the account. Nobody can suspend their own account.
- Supabase's ban stops every sign-in: password, Google, Apple, email links and refreshing a session. Every page and API route asks Supabase who's signed in (`getUser`), which refuses a banned account at once, so an open browser, the app and the extension are signed out on their next request. The website's sign-in page, the auth callback and the app's sign-in screens say the account is suspended (`SUSPENDED_SIGN_IN`, `isSuspendedError`). One gap: the app's direct database reads (gift ideas, "Most wanted", photo uploads) only check the access token, which lasts up to an hour.
- The table, not the ban, hides what the account made. Guest pages read with the service-role client, so each place checks it itself with `isSuspended`, `suspendedAmong`, `withoutSuspended` or `commentsBySuspended` (`src/lib/suspensions-server.ts`). A missing table counts as nobody suspended. These show the not-found page, the same as for something deleted, so nobody learns the account was suspended:
  - the profile (`findProfile`), the list (`listHiddenFromViewer`), the invitation (`invitationHiddenFromViewer`), a group gift on their list or that they started, and the link previews of all three;
  - invite links they sent: co-manage, co-host, follow and list requests (`src/lib/invite-pages.ts`, `getFollowInvite`).
- Co-managers of a suspended owner's list and co-hosts of their event keep their own pages, and still open the list and the invitation. Guests don't.
- Left out everywhere else: people search, followers and following, the Friends tab, Home's follow requests and "From people you follow", birthdays and their emails, "friends going", "friends in common", lists shared with a group, the Events tab's invitations and co-host invitations, guest-list profile links, "Hosted by" links, a linked list on someone else's invitation, and their comments on invitations. Following them is refused, and so is an RSVP to their event.
- Nothing goes out in their name: the automatic event reminders and their retries, scheduled and held sends, and waiting reply emails all skip an event whose owner, or an email whose writer, is suspended.
- A new place that shows one account's profile, lists, events or words to someone else needs one of these checks too.

