---
paths:
  - "src/app/*/dashboard/*tabs*/**"
  - "src/app/demo/dashboard/*"
  - "src/app/*/dashboard/account/**"
  - "src/app/u/**"
  - "src/lib/dashboard-page*"
  - "src/lib/home-feed*"
  - "src/lib/viewer-today*"
  - "src/lib/event-times*"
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
  - "src/components/upcoming-events*"
  - "src/components/rsvp-requests*"
  - "src/components/event-picture*"
  - "mobile/src/components/event/event-picture*"
  - "src/lib/profile-*"
  - "src/lib/shared-events*"
  - "src/lib/actions/gift-profile.ts"
  - "src/lib/actions/profile.ts"
  - "src/lib/actions/follow*"
  - "src/lib/actions/list-order.ts"
  - "src/components/dashboard-*"
  - "src/components/home-*"
  - "src/components/gift-profile-*"
  - "src/components/profile-*"
  - "src/lib/photo-ask*"
  - "src/components/photo-ask*"
  - "src/components/account-menu*"
  - "src/components/public-profile*"
  - "src/app/*invite/**"
  - "src/app/list-request/**"
  - "src/app/**/not-found.tsx"
  - "src/components/invite-card*"
  - "src/components/product-shots*"
  - "src/components/listed-for-badge*"
  - "src/lib/inviters-server.ts"
  - "src/components/follow*"
  - "src/components/people-search*"
  - "src/components/birthday*"
  - "src/components/friends-feed*"
  - "src/lib/friends-feed*"
  - "src/lib/friends-in-common*"
  - "src/components/friends-in-common*"
  - "src/lib/demo-friends.ts"
  - "src/components/account-settings*"
  - "src/components/list-access-field*"
  - "src/components/audience-button*"
  - "mobile/src/app/*tabs*/**"
  - "mobile/src/app/account/**"
  - "mobile/src/components/home/**"
  - "mobile/src/components/friends/**"
  - "mobile/src/components/gift-profile-*"
  - "mobile/src/components/profile-*"
  - "mobile/src/components/list-access-*"
  - "mobile/src/components/audience-button*"
  - "mobile/src/components/photo-ask*"
  - "mobile/src/lib/people-data.ts"
  - "mobile/src/lib/profile-photo.ts"
  - "e2e/home*"
  - "e2e/profile-*"
  - "e2e/birthdays*"
  - "e2e/follow*"
  - "e2e/friends*"
  - "e2e/shared-events*"
---

# Home, profiles and gift profiles

## Home and the tabs

- The website's tabs and the phone app's tabs are the same five: Home, Gift lists, Saved, Events and Friends. Friends is what's new with the people you follow (see "The Friends tab"), still at `/dashboard/following`. Gift lists is `/dashboard/lists`.
- The account settings aren't a tab. On the website they're in the account menu at the top right of every page. In the app, Home has a round account button at the top right that opens the Account screen (`mobile/src/app/account/index.tsx`), with a dot when someone wants to follow you.
- Home shows what matters to the person now, most urgent first, each section only when it has something: an event on now, today or tomorrow that they host or are going to, "Needs you" (invitations they haven't answered, follow requests, co-host invitations waiting for an answer, guests asking for their address, new prices to review, lists whose gift check-in is due, "Who gave you what?" after Christmas or a party of theirs (see [gift-history.md](gift-history.md)), the profile prompt), Coming up, "On your lists" (gifts, items a co-manager added, suggestions and RSVPs from the last 14 days), "From people you follow" (items they added, and birthdays in the next two weeks), then the first few of their lists.
- Every event on Home has its invitation's picture: across the top of the large card, beside the words on an invitation to answer, and as a small square in each "Coming up" row. `EventPicture` (`src/components/event-picture.tsx`, and `mobile/src/components/event/event-picture.tsx` in the app) draws it there and on the Events tab's cards, from `eventCardLook`. It's the top of the invitation drawn small, so it has the event's name on it in the host's font, though the title is beside it too: without the name, a scene looked empty next to uploaded invitations that have their own words. A photo on top of the invitation shows alone, since it's often such an invitation. A photo behind it all has the name over it, and a framed one is a circle above the name. `src/lib/event-picture-words.ts` sizes the name to fit any box. Screen readers skip the picture. In a test, find an event by its link or heading, since `getByText` can match its picture too.
- An invitation the person hasn't answered comes first in "Needs you", as a card with an RSVP button (`RsvpRequests` in `rsvp-requests.tsx`, on the website and in the app): the left column on a wide screen, and above the lists and "Coming up" on a phone. Home shows three, then "See all", which opens the Events tab. `waitingForReply` (`src/lib/upcoming-events.ts`) picks them: not cancelled, over or closed to RSVPs, and ones with no date count. They don't take up places in "Coming up", and `comingUpEvents` leaves them out of it. The loader still sends them in `upcomingEvents` too, for older app builds. Once answered, even with a maybe, an event is in "Coming up". A cancelled event shows only on the Events tab.
- On a busy day, when "On your lists" or "From people you follow" has something, those can run long, so the lists move up. On a phone they come right after "Needs you", in one row of cards that scrolls sideways. On a wide screen they go under Coming up, in the column at the right. On a quiet day they stay last, where they have more room. A new section that can run long counts as busy too (`busy` in both files). The website's markup is `DashboardHome` (`src/components/dashboard-home.tsx`), and the app's is `mobile/src/app/(tabs)/(home)/index.tsx`.
- `loadDashboard` (`src/lib/dashboard-page.ts`) loads it, with the sections in `src/lib/home-feed-server.ts`. Co-host invitations come from `listHostInvitesForUser`, as on the Events tab: emailed invitations to the account's confirmed address, for events that aren't over or cancelled. Each opens `/host-invite/<token>` to accept, and goes once accepted or expired. Co-manager invites for lists are accepted on the person's own visit to Home instead, so they never wait there. Their words and rules are in `src/lib/home-feed.ts`, which the app shares. A section that fails to load is left out, and Home still shows.
- An event stays on Home, and out of "Past events" on the Events tab, until it ends: at its end time, or two hours after it starts when it has none, even past midnight. With no start time it lasts its whole day. `eventProgress` (`src/lib/event-times.ts`) decides, from the same start and end as the calendar files, in the event's own time zone. While it's on, `onNow` puts it first and its card says "Now".
- "Today" on Home, the Events tab, the Friends tab, a profile and a list's events is the viewer's own day (`viewerToday`, `src/lib/viewer-today.ts`), never the server's. The server's day is UTC's, which starts at 4 PM in California, so by its clock an event that evening is already over. The app sends its phone's time zone with every request (`TIME_ZONE_HEADER`), and for a browser or an older app build Vercel works it out from the IP address (`visitorTimeZone` in `src/lib/time-zones.ts`). A new page that says what's coming up or counts days uses it too. The gift history and its round-ups still go by UTC (`homeAsksAboutChristmas` counts on it).
- The rules for any update on Home: no gift ideas; nothing about gifts on a list whose owner hides what's been reserved; and a followed person's list only if the viewer sees it on their profile (`profileAudience` and `seesOnProfile`), never a private one.
- `registry_items.added_by` (`20261130092200_item_added_by.sql`) records who added each item. A signed-in session's insert always records that session's user. Items added before it, or by the service-role client without one, have none and aren't shown as added by anyone.

## The Friends tab

- The tab has two views, What's new and Gifts. On the website they're in the row under the tabs (`FriendsViews`), and in the app they're a switch at the top of the tab. Gifts is the person's private gift history (see [gift-history.md](gift-history.md)). The rest of this section is about What's new.
- The tab is a What's new feed: a row of faces, filters (Everything, New items, Birthdays, Lists), then posts. The website's is `FollowingFeed` (`src/components/following-feed.tsx`, with its parts in `friends-feed.tsx`), and the app's is `mobile/src/app/(tabs)/following/index.tsx` with `mobile/src/components/friends`. The words and rules, with their tests, are in `src/lib/friends-feed.ts`, which the app shares.
- A post is one of three things from the last 30 days: items someone added to a list, a list they started, or someone following the person back. Items added less than a day apart share a post, and a new list's first day of items goes in the post about the list. Birthdays in the next two weeks go above the posts.
- Nothing in the feed is stored. `loadFollowingTab` works the posts out from `registries`, `registry_items` and `follows` each time. It uses only the lists `listFollowingFeed` (`src/lib/follows.ts`) found the person may see on their owners' profiles, so a new kind of post about a list must start from those too. Never add anything about gifts given or reserved, gift ideas or the gift history.
- A yellow ring with a cake is a birthday in the next two weeks, and a green one is something new in the last 7 days. The green ring goes by date, not by what the person has seen: nothing records when they last looked.
- "Coming up together" has the next event the person and each friend are both going to, with the friends going named on it. Friends who share their next event share its card, and a card names every friend going, even one whose next event is an earlier one. It uses the profile's rule for going (see "Events together" under "Profiles and invite links"), only for events from today on that have a date, and shows nothing when there are none. The rule is `nextEventsTogether` (`src/lib/shared-events.ts`). `listNextEventsTogether` (`src/lib/shared-events-server.ts`) reads all the friends at once, starting from the events the person is going to, and leaves out anyone either side blocked. Never read it one friend at a time, and never send a friend's other events to the page. The filters don't change it.
- With no posts and no birthday soon, the tab shows everyone's lists instead of an empty feed, with no filters. The website keeps the filter in the address (`?show=lists`).
- On a wide screen, the people search, follow requests, "Coming up together" and "Birthdays coming up" are in a column at the right. On a phone, "Coming up together" is one row above the filters that scrolls sideways, and the Find button in the row of faces opens the search.

## Profiles and invite links

- The website's page and the phone app's screen (`mobile/src/app/u/[profile].tsx`) load a profile with the same loader, `loadProfilePage` (`src/lib/profile-page.ts`). It decides who sees which lists and which parts of the gift profile, so anything new on a profile goes through it, and the app's screen needs it too.
- The link to share so people can follow someone is their profile's own (`/u/<name>-<id>`). It opens whatever their search settings are, signed in or out, and Follow there still waits for their approval. Don't make a second kind of link for it. "Share your profile" copies it on the website's Friends tab (`profilePath` from `loadFollowingTab`) and own profile, and opens the share sheet in the app.
- The people search shows nothing under its box until someone searches. After a search by name it says that people can be hidden from search, and to enter their email or ask for their profile link. The website and the app use the same words. Don't call such an account "private": every follow needs approval, and showing up in search is a separate choice.
- A profile (`PublicProfile`, `src/components/public-profile.tsx`) has a band in a color and pattern from `src/lib/list-headers.ts`. The person picks it with the Header button on their own profile (`setProfileHeader`), saved in `profiles.profile_header` (`20261212054712_profile_header.sql`). Until then they get a color made from their profile's id (`profileHeader`). On someone else's profile, a see-through "…" at its top right has Report and Block (see [reports.md](reports.md)).
- A person's photo shows next to their name in people search, followers and following, the Friends tab and "Invite people you follow", on the website and in the app. Read it with `profilePhotoUrl` (`src/lib/profile-photos.ts`) on the server and send the page `photoUrl`, never `avatar_url`: that column can hold any address. Someone the account blocked shows as initials.
- Someone without a photo is asked for one in three moments, each when another person is about to see who they are: after they follow someone, let someone follow them, or invite someone (to follow them, or to help with a list or an event, by email or link). Nothing else asks: no card on Home, no email, no step at sign-up.
  - The server decides. `photoAskFor` (`src/lib/photo-ask-server.ts`) adds `photoAsk` to the action's result when the account has no photo and never said "Not now". A new action that shows the person's face to someone adds it too.
  - The page passes the result to `offerPhotoAsk(spot, result, name)` (`src/lib/photo-ask.ts`, shared with the app) and puts `<PhotoAskLine spot="…">` where the person just tapped. One shows at a time. `useFollow` does both and returns the line as `photoAsk`. If the button or its row goes away after the action, put the line outside it, as Home and the Friends tab do, each with its own spot: the app keeps both tabs mounted.
  - "Not now", and taking a photo off, set `profiles.photo_ask_closed_at` (`20261213071823_photo_ask_closed.sql`), which stops it for good on every device.
  - A photo can also be added from the website's account menu (only while there is none) and by tapping the picture on the app's Account screen. The app opens the front camera and a square crop for it (`pickPhoto({ face: true })`, through `useChangeProfilePhoto`).
- Under the name, one line says what's next: the birthday, when the viewer may see it, or the soonest date of a list they can see, up to 90 days ahead (`nextUp` in `src/lib/profile-next-up.ts`).
- "Friends with Glinda and Oz", under the name, has the people who are friends with both the viewer and this person, each opening their profile. It tells people who follows whom, so keep it narrow: only a friend of the person sees it, and it names only people who are friends with both. Never show a count or a hint of anyone else, such as how many friends someone has or that a name was left out. Anyone blocked by or blocking either of the two is left out. The rule is `friendsInCommon` (`src/lib/friends-in-common.ts`), and `loadFriendsInCommon` (`src/lib/friends-in-common-server.ts`) reads it and shows nobody when a choice or a block can't be read. `loadProfilePage` calls it only for a friend, and both the website's page and the app's screen draw it (`friends-in-common.tsx` in each).
  - "Show friends in common" in the account settings turns it off (`profiles.show_friends_in_common`, `20261214023336_friends_in_common.sql`). That hides it on the person's own profile and stops them being named on anyone else's. Null means they never chose, and `SHOW_BY_DEFAULT` says what that means. Any new place that names someone as another person's friend must check both people's choice with `showsFriendsInCommon`.
- "Events together", under the lists, has the events the viewer and this person both went to or are going to: coming up, then past. A line under the name counts them and jumps there. Going means hosting or having said yes (`sharedEventIds` in `src/lib/shared-events.ts`). An invitation, a maybe or a no doesn't count, since only the hosts see those, and a cancelled event never shows. Only the signed-in viewer sees it. It's left out on their own profile and for someone who blocked the person. Never show someone an event they weren't at themselves, or how many events another person has been to.
- "Gifts between you" has the last gifts the viewer and this person gave each other, from the viewer's own gift history. Only the viewer sees it, and it's left out on their own profile. See [gift-history.md](gift-history.md).
- Each list is a card in its own look (`ProfileListCard`). A list that isn't for everyone has a badge with who it shows to: Friends, Followers or Your group (`listedFor` in `src/lib/registry-listing.ts`). The Following page and the app's Friends tab use the same badge.
- `LISTED_REGISTRY_COLUMNS` takes only a list's look out of its settings (`header:settings->header` and `design:settings->design`). Never add `settings` itself: it holds the owner's address and payment handles.
- The pages behind invite links (co-manage, co-host, follow, make a list) all use `InviteCard` (`src/components/invite-card.tsx`): the event or list in its own look, with the face of whoever asked. A link that opens nothing shows `DeadLink`, and so do the not-found pages for `/r`, `/e`, `/u`, `/group-gift` and the whole site. A not-found page says the same for a typo, something deleted and something hidden from the viewer.
- A follow invite lets the reader check who's asking, since anyone can sign up with any name. The email has the sender's confirmed address (`inviterEmail` in `followInviteHtml`), and the page links to their profile before the reader answers, signed in or out. The sender is told that the invite shows their address, next to Send invite. The page itself never shows it, and neither does the email about a follow request: that can go to someone the sender found by name, whose address they don't have.
- The home page and the occasion pages show a list and an invitation drawn from the real pages' parts (`src/components/product-shots.tsx`), not image files.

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
