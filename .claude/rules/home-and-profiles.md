---
paths:
  - "src/app/*/dashboard/*tabs*/**"
  - "src/app/demo/dashboard/*"
  - "src/app/*/dashboard/account/**"
  - "src/app/u/**"
  - "src/lib/dashboard-page*"
  - "src/lib/home-feed*"
  - "src/lib/list-access*"
  - "src/lib/audience-icons*"
  - "src/lib/registry-listing*"
  - "src/lib/gift-profile*"
  - "src/lib/list-gift-profile*"
  - "src/lib/birthdays-server.ts"
  - "src/lib/follow*"
  - "src/lib/people-page*"
  - "src/lib/guest-follow*"
  - "src/lib/upcoming-events*"
  - "src/lib/profile-*"
  - "src/lib/actions/gift-profile.ts"
  - "src/lib/actions/profile.ts"
  - "src/lib/actions/follow*"
  - "src/lib/actions/list-order.ts"
  - "src/components/dashboard-*"
  - "src/components/home-*"
  - "src/components/gift-profile-*"
  - "src/components/profile-*"
  - "src/components/public-profile*"
  - "src/components/follow*"
  - "src/components/people-search*"
  - "src/components/birthday*"
  - "src/components/account-settings*"
  - "src/components/list-access-field*"
  - "src/components/audience-button*"
  - "mobile/src/app/*tabs*/**"
  - "mobile/src/app/account/**"
  - "mobile/src/components/home/**"
  - "mobile/src/components/gift-profile-*"
  - "mobile/src/components/profile-*"
  - "mobile/src/components/list-access-*"
  - "mobile/src/components/audience-button*"
  - "mobile/src/lib/people-data.ts"
  - "e2e/home*"
  - "e2e/profile-*"
  - "e2e/birthdays*"
  - "e2e/follow*"
---

# Home, profiles and gift profiles

## Home and the tabs

- The website's tabs and the phone app's tabs are the same five: Home, Gift lists, Saved, Events and Friends. Friends is the page of people you follow, still at `/dashboard/following`. Gift lists is `/dashboard/lists`.
- The account settings aren't a tab. On the website they're in the account menu at the top right of every page. In the app, Home has a round account button at the top right that opens the Account screen (`mobile/src/app/account/index.tsx`), with a dot when someone wants to follow you.
- Home shows what matters to the person now, most urgent first, each section only when it has something: an event today or tomorrow that they host or are going to, "Needs you" (follow requests to answer, co-host invitations waiting for an answer, guests asking for their address, new prices to review, lists whose gift check-in is due, the profile prompt), Coming up, "On your lists" (gifts, items a co-manager added, suggestions and RSVPs from the last 14 days), "From people you follow" (items they added, and birthdays in the next two weeks), then the first few of their lists.
- On a busy day, when "On your lists" or "From people you follow" has something, those can run long, so the lists move up. On a phone they come right after "Needs you", in one row of cards that scrolls sideways. On a wide screen they go under Coming up, in the column at the right. On a quiet day they stay last, where they have more room. A new section that can run long counts as busy too (`busy` in both files). The website's markup is `DashboardHome` (`src/components/dashboard-home.tsx`), and the app's is `mobile/src/app/(tabs)/(home)/index.tsx`.
- `loadDashboard` (`src/lib/dashboard-page.ts`) loads it, with the sections in `src/lib/home-feed-server.ts`. Co-host invitations come from `listHostInvitesForUser`, as on the Events tab: emailed invitations to the account's confirmed address, for events that aren't over or cancelled. Each opens `/host-invite/<token>` to accept, and goes once accepted or expired. Co-manager invites for lists are accepted on the person's own visit to Home instead, so they never wait there. Their words and rules are in `src/lib/home-feed.ts`, which the app shares. A section that fails to load is left out, and Home still shows.
- The rules for any update on Home: no gift ideas; nothing about gifts on a list whose owner hides what's been reserved; and a followed person's list only if the viewer sees it on their profile (`profileAudience` and `seesOnProfile`), never a private one.
- `registry_items.added_by` (`20261130092200_item_added_by.sql`) records who added each item. A signed-in session's insert always records that session's user. Items added before it, or by the service-role client without one, have none and aren't shown as added by anyone.

## Lists on a profile

- Who can open a list and who sees it on its owner's profile are separate choices. The profile choice is nobody, friends, followers or everyone (`profileAudience` in `src/lib/list-access.ts`). It only decides who finds the list on the profile, on the Following page and in birthday reminders. Anyone with a link-only or public list's link can still open it, so say "on your profile" wherever the choice is shown.
- Friends are two accounts that follow each other, with both follows approved. Nothing stores it: work it out from `follows` (`profileViewer`, `mutualFollowIds`). Friends are followers too, so they see what followers see.
- The database keeps the choice as `listed_on_profile` and `profile_audience` (`20261124085210_profile_audience.sql`). A null `profile_audience` means what a listed list showed to before the choice existed: everyone for a public list, followers for a link-only one. Older phone app builds only send `listedOnProfile`, so keep reading it.
- Only a public list can show to everyone. Otherwise the profile would hand a link-only list's link to people it was never sent to. `profileAudience` reads a saved "everyone" on a link-only list as followers.
- Any new place that shows someone's listed lists to other people must pass each list through `profileAudience` and `seesOnProfile`, not only filter on `listed_on_profile`.

## Gift profiles

- A person's gift profile (birthday, sizes, colors, likes, things to skip, notes) is in `profiles.gift_profile`. The rules are in `src/lib/gift-profile.ts`.
- The person chooses who sees each of three parts: the birthday, the sizes, and likes and dislikes (colors, likes, things to skip and notes). Each is only them, friends, followers or everyone, saved in `gift_profile.audience`. A part they haven't chosen uses the old rule: the birthday shows to followers, the rest to friends.
- Each choice has one icon everywhere, on the website and in the app: a lock for only me, two people for friends, a person with a check for followers, a globe for everyone. Take it from `audienceIcon` (`src/lib/audience-icons.ts`) and `AUDIENCE_ICONS` (`audience-button.tsx`), never from a list of your own. Elsewhere, two people (`Users` on the website, `people` in the app) marks families, groups and co-hosts, beside words that say which. Don't use Lucide's `UsersRound` for them: it's a second drawing of the same thing.
- Pass a gift profile through `visibleGiftProfile` on the server before it reaches a page, so the hidden parts never leave the server. The birthday's choice also decides who gets it on the Following page and in reminder emails (`src/lib/birthdays-server.ts`).
- Older phone app builds save a gift profile without `audience`. `saveGiftProfile` keeps the saved choices then.
- A list managed for someone else, such as a child (`for_child`), keeps its own gift profile in its settings, with no choices: it shows to anyone who opens the list, and its birthday only to approved followers while the list is on the owner's profile. The settings' words for it are in `someoneElsesProfileWords` (`src/lib/gift-profile.ts`), which the phone app shares. They say "them" and "their" when the list has no name, since the person can be an adult.
