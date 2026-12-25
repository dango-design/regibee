# Regibee for iPhone and Android

The Regibee app, built with Expo (SDK 58) and React Native. It does what an account can do on the website. Guests don't need it: they keep using the registry and event links on the website.

## What it does

- **Share to Regibee from any app.** In the Amazon, Target or Walmart app, in Safari, Chrome or Instagram, tap Share and pick Regibee. The add form opens with the product's name, price and pictures filled in. It picks the registry you used last. Its "Add to" row lists your registries, then Gift ideas, which opens the gift idea form with the link instead. Someone with no registry can save it as a gift idea. A reel, a TikTok or another post is saved to Inspiration right away instead, with a note if you like.
- **Reads products on the phone.** A page shared from Safari arrives already read: the share extension runs the Chrome extension's reader (`extension/src/product-reader.ts`) inside the page. A link shared from another app, or pasted, is opened in a hidden web view on the phone, and the same reader reads it. The page loads over the owner's own connection, so stores that block Regibee's server, Amazon above all, still work.
- **Paste a link.** On iPhone it's Apple's own Paste button, so there's no "Allow Paste" prompt.
- **Store registries.** An item whose link counts toward the owner's Amazon, Target or other store registry says so: "Amazon registry" in the list, and the same notices as the website in the editor, including a warning for a plain store link where the owner has a registry. The linked stores come from the registry's settings. An Open button by the link opens the page.
- **Catches duplicates.** A link already on the registry, matched on the store's product ID the same way as the website and extension, gets a warning first.
- **Tabs.** Home, Gift lists, Saved, Events and Friends, as on the website. There's no Account tab: the round avatar at the top right of Home opens the Account screen, and a red dot on it means follow requests are waiting.
- **Home.** Sections in order of urgency, each shown only when it has something: an event today or tomorrow in a large card, Needs you (invitations to answer, follow requests to approve or decline, lists with new prices or items to review, and the prompt to put a list on your profile), Coming up, On your lists (gifts, items a co-manager added, suggestions and RSVPs lately), From people you follow (items they added and birthdays coming up), and the first few of your lists. The website's Home loader (`src/lib/dashboard-page.ts`) sends it all, and the sentences come from `src/lib/home-feed.ts`, shared with the website. An older server sends none of the new sections, so Home then shows only Coming up and your lists.
- **Gift lists.** Every registry you own or help manage, in your own order, with Reorder to change it. On a list: items (including ones placed from your other lists), gift funds, gift activity, the Suggestions Inbox, the baby checklist, Store perks, linked events and the plain store links notice. Add, edit and remove items, with a photo you take or choose, and estimated sales tax. Long-press an item on iPhone for quick actions.
- **List settings.** Photo, details, who can open it and a new link, "Hide what's been reserved from me", a child's gift profile, sharing with groups, categories, location, payment methods, shipping address, store registries, managers and invite links, and deleting the list.
- **Saved.** Every item on your lists in one place, which lists each is on, and putting items on more lists or taking them off. Inspiration, the videos, links and notes you keep to come back to, and gift ideas for other people, which only you can see. A product shared from another app can go to a gift idea instead of a list.
- **Events.** Start something new (a list, an event, or both), the event form with the invitation color, and an event's page: invitation picture, gifts, guests and RSVPs, invitations and reminders, gift exchanges, sign-up sheets, messages to guests and co-hosts, and the hosts' Planning tab (places, the theme, to-dos, supplies and rental quotes, activities, the schedule with its map and day-of sheet, costs, and the ready-made plan for a shower or a birthday; see "The phone app" in [.claude/rules/event-planning.md](../.claude/rules/event-planning.md)). "Add to my calendar" opens the event's calendar file, and "Directions" opens the address in Apple Maps on iPhone and the maps app on Android. Groups of guests, with their yearly gift exchange. On the guest list and a group's page, **Add from contacts** opens the phone's contact picker and puts the person's name and email in the form, with a choice when they have more than one email.
- **Friends.** Find people by name or email, invite them, answer follow requests, and see what's new with the people who approved your follow: items they added, lists they started, birthdays coming up, and all their lists. "Got a Regibee link?" opens a pasted link to a list, profile or invitation inside the app.
- **Gift history.** The Friends tab's Gifts view: a page for each person or couple, with what they gave you and what you gave them. Write a gift down in one line, or fill in all of Christmas or a party at once and then say thanks. "Text" opens Messages with a thank-you to send. Only you see any of it. See "The phone app" in [.claude/rules/gift-history.md](../.claude/rules/gift-history.md).
- **Account.** Opens from the avatar at the top right of Home. Your profile, its photo and which lists show on it, your gift profile, follow requests, followers, blocked people, birthday emails, your email address and password, and deleting the account (as Apple requires).
- **Camera.** Wherever you add a photo (an item, a list, an invitation, your profile), the app asks whether to take one or choose one from the library. The camera asks for permission the first time. The iPhone simulator has no camera, so there it says so instead of opening it.
- **Notifications.** A push when someone asks to follow you, replies to your event's invitation or comments on it, gives a gift on your list (marks it bought, sends the money for it, or chips in to a gift fund), suggests an item for it, or asks for your address. As a guest, you get one for an invitation, a save the date, a reminder, a host's message, a new date, time or place, a cancelled event, the name you drew in a Secret Santa, its reminder, a wishlist from the person you drew, and being taken off the sign-up sheet. You also get one when someone replies to your comment on an invitation, or thanks you for a gift. An RSVP's push shows the message the guest left with it. A plain reservation doesn't notify the owner, the same as the emails, so a hold that runs out never spoils a surprise, and an owner who hides what's been reserved gets no gift pushes. Tapping one opens that list, event, your invitation or the Follows screen. The app asks for permission once after sign-in. **Account › Notifications on this phone** turns them off. See "Push notifications" below.
- **Fast.** What you last saw is cached on the phone (SQLite), so the app opens straight onto it and refreshes in the background. Most list changes show at once and roll back if they fail.
- **What's new.** After an app update adds lines to the website's What's new box (`src/lib/whats-new.ts`), Home opens a What's new screen once, with the same words. Updates the app can't do are left out. See "What's new" in the root [CLAUDE.md](../CLAUDE.md).
- **Sign in with Google or Apple.** The sign-in and sign-up screens show "Continue with Apple" and "Continue with Google" once each is turned on in Supabase. Apple uses the system's own sheet on an iPhone or iPad; Google, and Apple on Android, open the system's browser sheet (`src/lib/social-sign-in.ts`). Setting it up is in "Signing in with Google or Apple" in [.claude/rules/sign-in.md](../.claude/rules/sign-in.md).
- **Look around first.** The sign-in screen opens a demo with sample data in every tab. Its baby registry is kept in memory, so changes to it last until the app closes. Saved shows that registry's items, with sample gift ideas and gifts given. Events and Friends show the website demo's sample events and people (no gift history), read from the website (`src/lib/demo-app-loaders.ts` there). Home shows the registry's recent gifts and suggestions, and from the website the coming events, two follow requests, recent RSVPs, friends' new items and a birthday. Their changes aren't saved: each one says so. Invitations, other people's lists and profiles open the website's demo pages (`/demo/...`) in the web view (`demoSitePath` in `src/lib/web.ts`).
- Light and dark mode, Regibee's colors and fonts, SF Symbols on iPhone and Material Symbols on Android, native tabs and sheets, and haptics.
- **Tablets.** On an iPad or an Android tablet, each page keeps to a column in the middle of the screen, and the cards for lists, events and items sit side by side when there's room. On a wide screen Home puts Coming up in a column beside the updates. The iPad app turns with the iPad and works in Split View and Stage Manager. Phones stay upright.

Other people's lists, event invitations, profiles and group gifts have their own screens in the app, in light and dark mode, signed in or not. On someone else's list you search, filter by store or price, and sort. You reserve an item or mark it bought, and later say you bought it or release it, chip in to a gift fund, give the money for an item the owners bought (and undo it), suggest an item, or start a group gift. The app keeps your gifts on the phone so it knows they're yours. Starting a group gift takes an account, as on the website. On an invitation you RSVP. On a profile you see the person's lists, sizes and likes, the events you share and the gifts between you, and follow them. Your own profile has the Header button, which changes its color and pattern. On a group gift you chip in, change your share or take it back, with or without an account. If you started it, you also tick people off as they pay, and mark it bought or call it off. Links that invite you to manage a list, co-host an event, let someone follow you or make a list for an event have screens too, and so does a guest's request for your address. Any other page for guests is the website's own, shown inside the app and signed in as you (`src/app/web.tsx`). A link on such a page to a list or event you manage opens the app's own screen. A link to a store opens in the browser. A link such as `regibee://r/<slug>` opens the page in the app (`src/app/+native-intent.ts`). A link to one of those pages on `www.regibee.com`, from a text message, an email or another app, opens it in the app too, signed in or not. On iPhone this needs a build made after Universal Links were added in December 2026. Older ones open the browser.

### How links open the app

**The paths.** Android reads them from `APP_LINK_PATHS` in `app.config.ts`, so a new path needs a new Android build. iPhones read them from `public/.well-known/apple-app-site-association` on the website, so there a new path is a website change. Add it to both. `tests/app-links.test.ts` fails when they differ.

**Back from a linked page.** When a link starts the app, Home is under the page it opens, and signed out it's sign-in, so back never closes the app from there. Signing in or up from the page shows it again, over Home. `anchor` in `src/app/_layout.tsx` and `src/lib/first-screen.ts` do this, and `tests/launch.test.tsx` checks it. To try it on a device, use a release build: a development build shows its own start screen first.

**Android (App Links).** `intentFilters` in `app.config.ts` claim the paths on `www.regibee.com`. Android checks the claim against the website's `public/.well-known/assetlinks.json`, which names the app and the SHA-256 fingerprints of the keys it is signed with. That file also lets password managers match the app's logins to the website's. It needs two fingerprints:

- The upload key EAS signs builds with. It's there already. It covers preview and development builds installed straight from EAS.
- Google Play's app signing key. Play re-signs the copies testers install with it, so links from Play installs open the browser until it's added. Find it in Play Console › Test and release › App integrity › Play app signing, "App signing key certificate", SHA-256. Add it to the list. It's a website change only: no new app build.

An event's calendar file (`/e/<slug>/calendar`) opens the app too, since `APP_LINK_PATHS` can't leave out part of `/e/`. The app hands it to the browser, which downloads it for a calendar app to open (`openCalendarFile` in `src/lib/web.ts`).

To check what a phone decided, run `adb shell pm get-app-links com.regibee.app`. `verified` means links open the app.

**iPhone (Universal Links).** `associatedDomains` in `app.config.ts` names `www.regibee.com`. The website's `apple-app-site-association` names the app, as its Apple team id and bundle id, and lists the paths. `next.config.ts` serves it as JSON.

- **It's a native change.** Changing `associatedDomains` needs a new build. Changing the website's file doesn't.
- **Deploy the website's file before anyone installs a build that needs it.** The iPhone asks for it when the app is installed or updated. It gets it from Apple's servers, which keep a copy, so a change to the file can take a day or so to reach phones.
- **It needs the Associated Domains capability,** which was turned on for `com.regibee.app` on 18 Dec 2026. "A new Apple capability" under "iPhone testers" says how.
- **An event's calendar file (`/e/<slug>/calendar`) is left out,** so it opens in Safari, which offers to add it to the calendar. Event emails link to it.
- A link on a regibee.com page in Safari stays in Safari, and so does an address typed into it. To test, tap a link in Messages or Notes. Touching and holding the link shows whether it opens in Regibee.

To see what Apple's servers have: `curl https://app-site-association.cdn-apple.com/a/v1/www.regibee.com`.

## How it fits together

- It signs in to the same Supabase project as the website, with email and password, and only has the public anon key. The access rules (RLS) apply exactly as on the website. See "Keys and access rules" in the root [CLAUDE.md](../CLAUDE.md).
- Most screens run the website's own code on the website's server, through `src/lib/api.ts`: `loadPage("listPage", id)` gets what the website's list page loads, and `runAction("registry.updateRegistry", …)` runs the website's server action. The app sends its access token, and the server acts as that user. So the app follows the website's rules, sends the website's emails and counts against the same email limits. See [.claude/rules/mobile-app.md](../.claude/rules/mobile-app.md) for how the routes work. This needs the website (`EXPO_PUBLIC_SITE_URL`, regibee.com by default) to have the `/api/app` routes deployed.
- Reads and changes are in `src/lib/*-data.ts`, one file per area. A few things still go straight to the database as the user: "Most wanted", gift ideas, and photo uploads to storage.
- An event's invitation (`src/app/e/[slug].tsx`), someone else's list (`src/app/r/[slug].tsx`), a profile (`src/app/u/[profile].tsx`), a group gift (`src/app/group-gift/[token].tsx`) and the invite links (`src/app/invite`, `host-invite`, `follow-invite`, `list-request` and `address-request`) are native screens. A gift link on an invitation (`/e/<event>/gifts?g=<token>&to=<list>`) opens the list's screen with the event and token, so a gift is matched to the guest's RSVP. The gifts given from the list screen (purchase ids, and amounts given to gift funds) are kept on the phone, per account (`src/lib/my-gifts.ts`), in place of the website's `regibee_my_gifts` cookie. Signed in, the two share item gifts both ways: opening the web view hands the phone's gifts to the website, and gifts given on a page in the web view come back to the phone (see [.claude/rules/mobile-app.md](../.claude/rules/mobile-app.md)).
- They work signed out too, and the first two in the demo, because people reach them from links on the website's address and shared links before they sign in. The website lets the app call a short list of guest loaders and actions without an account (`src/lib/app-guest-calls.ts` on the website, shared with the app): those pages with no token at all, and, with a guest session, RSVPing, reserving, confirming or releasing a gift, chipping in to a gift fund, giving the money for an item the owners bought, suggesting an item, and chipping in to a group gift. The token of a pledge to a group gift is kept on the phone like a gift (`src/lib/my-pledges.ts`). That's an anonymous Supabase session the app makes from the phone the first time a signed-out person does one of those, like the one the website's gift dialog gives a guest. It's saved under its own key (`guestSupabase` in `src/lib/supabase.ts`), so the app never treats it as signed in. `src/lib/api.ts` picks the token. A signed-out guest's gifts are kept under the phone's own keys, and move to the account when someone signs in on the phone, as the website's cookie stays with the browser. Signed out, they aren't shared with the web view, which needs an account to sign in. A Regibee wishlist on an invitation takes an account, so signed out that step offers sign-up and sign-in, and so does starting a group gift. A page with no screen of its own opens in the web view (`src/app/web.tsx`). `nativeRoute` in `src/lib/web.ts` decides which. How the pages moved, one at a time, is in [docs/native-guest-screens.md](docs/native-guest-screens.md).
- The web view signs in through the website's `/api/app/open`, which saves the app's access token as the website's session cookie and goes on to the page. The web view sends the `x-regibee-app` header, and the route ignores requests without it, so a link from another site can't sign anyone in or out. It never gets the refresh token, so the page stays signed in for an hour at most, and the app sends a fresh token each time it opens one (`src/lib/web.ts`). The pages it may show are listed in `src/lib/in-app.ts` on the website.
- Deleting the account needs the service-role key, so `src/lib/account.ts` calls the website's `/api/account` with the session's access token. The confirmation's wording comes from `src/lib/account-deletion-summary.ts`, shared with the website.
- Rules and wording the website keeps in `src/lib/` (store links, gift holds, events, sign-ups, the checklist, the loaders' types and more) come straight from the website, through the `@shared/*` path. `metro.config.js` lets Metro read that folder. A shared file may only import other shared files, with relative paths.
- The product reader is built from the extension's source into `src/generated/product-reader.json` by `npm run product-reader`. Run it after changing `extension/src/product-reader.ts`. `npm run check` fails when it's out of date.
- Tablet layouts come from `src/lib/layout.tsx`. A screen's scroll view passes its content style through `pageContent()`, which keeps it to a column no wider than `PAGE_WIDTH` (or `WIDE_PAGE_WIDTH` for pages of cards). Cards go in a `Grid`, which picks how many columns fit. Both go by the width the content really gets, so a screen opened as a sheet on an iPad, which is narrower than the screen, gets fewer columns or the phone layout. A colored band at the top of a page stays full width, with `column()` on what's under it, as on a list's screen.
- Why phones stay upright and tablets don't: `orientation: "portrait"` in `app.config.ts` locks iPhones. Because `supportsTablet` is on, Expo also lists all four orientations for iPad and leaves `UIRequiresFullScreen` off, so iPads rotate and multitask, and from iOS 27 a resizable window ignores orientation anyway. On Android, apps that target SDK 36 (Expo 58 does) can't lock orientation on screens 600dp or wider from Android 16 on, so tablets rotate there. Older Android tablets stay upright. So every screen has to work at any width.
- A screen with a text field scrolls with `KeyboardScrollView` (`src/components/keyboard.tsx`), not `ScrollView`, so the field being typed in stays above the keyboard. A Save button under the form goes in `KeyboardFooter`, which rides on top of the keyboard. They come from [`react-native-keyboard-controller`](https://github.com/kirillzyusko/react-native-keyboard-controller), which Expo's [keyboard handling guide](https://docs.expo.dev/guides/keyboard-handling/) recommends. React Native's own `KeyboardAvoidingView` does nothing on Android, since the app draws edge to edge and Android no longer shrinks the screen for the keyboard.
- Sharing uses [`expo-share-intent`](https://github.com/achorein/expo-share-intent). On iPhone its share extension opens the app (the extension has no screen of its own), and `src/app/+native-intent.ts` sends that link to the share screen. On Android, shared text goes to a small activity with no screen, `ShareReceiverActivity` (`plugins/with-android-share-receiver.js`). It passes the share to the app in Regibee's own task. Some apps, Amazon among them, open the app they share to inside their own task, and if that were the app itself, a second copy of it would take over Expo Router's router and break navigation until a restart. The app comes to the front on whatever screen it was on. `ShareRouter` in `src/app/_layout.tsx` then opens the share screen, once for each share. A share without text, such as a file, can't be added. The library reports most of those as an error, which `ShareRouter` shows instead of doing nothing. `plugins/with-share-extension-label.js` keeps the iPhone share sheet label "Regibee".
- On Android, `modules/autofill-save` is a small native module of the app's own. After a sign-in or sign-up goes through, it tells Android the form was accepted, so the phone's password manager offers to save the login. Without it, Android waits for the app to close, since the app has one activity that stays open. On iPhone it does nothing: the system offers by itself.

## Analytics

- The app sends screen views and app opens to PostHog with `posthog-react-native` (`src/lib/analytics.ts`). What people create and give is counted on the website's server instead. See [.claude/rules/analytics.md](../.claude/rules/analytics.md) for what may and may not be sent.
- It reads `EXPO_PUBLIC_POSTHOG_KEY` from the build's EAS environment. Set it with `npx eas-cli@latest env:create`: the PostHog project's token in `production` and, while testers are the app's only users, in `preview` (preview and testing builds) too, and nothing in `development`. PostHog's free plan has one project, so once the app is in the stores testers' use would mix with real users': take the key off `preview` then. Without it, the app sends nothing.
- `posthog-react-native` brought native modules (`expo-localization`, `expo-file-system`), so it reaches phones in a new build, not an over-the-air update.

## Push notifications

- The app saves each phone's Expo push token in `push_tokens` (`supabase/migrations/20261125083353_push_tokens.sql`) through `register_push_token`, after sign-in and each time it starts signed in (`src/lib/notifications.ts`). Signing out deletes the row, and so does turning the switch off, which also remembers the choice on the phone.
- The website's server sends them with `sendPush` (`src/lib/push-server.ts`), through Expo's push service, next to the matching email: `notifyFollowRequest`, `notifyItemGiven`, `notifyItemCovered`, `notifyCashFundContribution`, `notifyNewSuggestion` and `notifyAddressRequest` in `src/lib/email.ts`, and the RSVP action in `src/lib/actions/events.ts`. A guest's comment (`src/lib/actions/event-comments.ts`) sends a push and no email. A reply to a comment pushes whoever wrote it (`src/lib/comment-replies-server.ts`), and thanks for a gift push its giver (`src/lib/actions/gift-thanks.ts`). Guests of an event get theirs from `pushToGuests` (`src/lib/guest-push-server.ts`), after their emails go. Each push carries an app path (`/events/<id>`, `/registry/<id>`, `/account/follows`), and `useOpenTappedNotification` opens it. `opens` can name a tab (`/events/<id>?tab=comments`) a page of the website (`/address-request/<id>`) or the guest's own invitation (`/e/<slug>?mine=1`) to open instead. The last one has no RSVP token in it: the website finds the signed-in account's own. Builds from before it open the plain path. A push to a token Expo says is gone deletes its row. Pushes don't count against the email limits.
- Each push leaves a row in `push_sends`: the account, the kind of push, how many phones, and what Expo answered, never the push's text (`src/lib/push-log.ts`, `supabase/migrations/20261207081433_push_sends.sql`). Every 15 minutes a pg_cron job calls `/api/cron/push-receipts`, which asks Expo whether each push reached Apple or Google and fills in `delivered` and `failed`. Rows go after 30 days. To see whether notifications go out, run the query in the migration's header in the Supabase SQL Editor. Sending a push takes a kind (`PushKind`), and a new kind goes in `PUSH_KINDS` and in a new migration that replaces the check, as `20261218225743_push_exchange_and_signups.sql` does.
- Gift pushes go to the people `getRegistryManagerEmails` picks, so an owner who hides what's been reserved gets none. Never put a gift idea in a push.
- An RSVP push goes to the event's owner even when "Email me when someone RSVPs" is off. That setting is only about the email.
- **iPhone** needs an Apple push key in EAS. `npx eas-cli@latest credentials --platform ios` shows whether there is one and sets it up. Without it, pushes to iPhones fail. The iOS simulator can get one with Xcode 14 or later.
- **Android** gets notifications through Firebase Cloud Messaging (FCM), Google's push service. It needs two things from the `regibee` Firebase project, which is the `regibee` Google Cloud project:
  - `google-services.json`, Firebase's config for the app `com.regibee.app`. It isn't in the repo. EAS keeps it as the `GOOGLE_SERVICES_JSON` file variable in all three environments, and `scripts/copy-google-services.mjs` copies it into this folder before each EAS build. For a local build, download it from the Firebase console (Project settings → General → Your apps) into this folder; `.gitignore` keeps it out of commits. To replace it on EAS, run `npx eas-cli@latest env:set --name GOOGLE_SERVICES_JSON --type file --value <path> --visibility secret --environment development --environment preview --environment production`, then make a new build by hand, since the file doesn't change the fingerprint.
  - An FCM V1 service account key, which lets Expo send to Android phones. Make it in the Firebase console under Project settings → Service accounts → Generate new private key, and upload it on expo.dev under Credentials → Android → `com.regibee.app` → FCM V1 service account key (https://docs.expo.dev/push-notifications/fcm-credentials/). Never commit it.

  A build without `google-services.json` gets no token, and the app carries on without notifications.
- If "enhanced push security" is turned on for the Expo project, set `EXPO_ACCESS_TOKEN` in Vercel.

## Setup

You need Node 22 or later. In this folder:

```bash
npm install
cp .env.local.example .env.local
```

Fill in `EXPO_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`. It's the website's `NEXT_PUBLIC_SUPABASE_ANON_KEY` (from `vercel env pull`). Like the website, the app uses the production database, so anything you do while signed in changes real data. Use the demo to try things.

To try it against a local copy instead, point `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` at local Supabase (`supabase status`), run the website locally against the same database, and set `EXPO_PUBLIC_SITE_URL` to it, such as `http://localhost:3000`. The iPhone simulator reaches your Mac at localhost. The Android emulator does too after `adb reverse tcp:3000 tcp:3000` and `adb reverse tcp:54321 tcp:54321` (use your ports), so the same `.env.local` works for both. Use that rather than `10.0.2.2`: the website's pages in the app's web view also call Supabase at the address the website was given. Delete `.env.local` when you're done, so a later run doesn't point at a database that's stopped.

## Run it

Sharing and the product reader need native code, so the app doesn't run in Expo Go. Build a development app once, then reload JavaScript changes instantly:

- **iPhone simulator:** install Xcode from the App Store, then `npm run ios`.
- **Android emulator:** install Android Studio, then `npm run android`.
- **A real phone, without Xcode:** build in Expo's cloud. See below.

`npm run web` opens a browser preview of the screens. It can't read other sites' pages or share, so use it for layout only.

### On a real phone

EAS builds the app in Expo's cloud and gives you a link to install it. The Expo project belongs to the account named as `owner` in `app.config.ts`, so your Expo account needs to be in that team. Run every `eas` command in this folder. From the repo root it can't find the project and offers to set up a new one.

The anon key is already in EAS for the development, preview and production builds. To change it, use `npx eas-cli@latest env:set --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <key> --visibility plaintext --environment development --environment preview --environment production`.

- **Android:** `npx eas-cli@latest build --profile development --platform android`. Open the link on the phone and allow your browser to install apps.
- **iPhone:** to only try the app, install it from TestFlight (see "iPhone testers"). A development build needs someone who can sign in to the Apple Developer account. Register each phone once with `npx eas-cli@latest device:create`: open its link on the phone and install the profile. Then run `npx eas-cli@latest build --profile development --platform ios` and let EAS manage the certificates. After installing, turn on Developer Mode in Settings → Privacy & Security and restart the phone.

Then run `npx expo start` with the phone on the same Wi-Fi as your computer, and open Regibee: it lists your computer's server, or scan the QR code. A development build loads its JavaScript from your computer, so it reads your `.env.local`. Rebuild after adding native code or changing `app.config.ts`, which includes the Safari share reader.

## Updates

A preview build has the code built in, so it runs without a computer:

```bash
npx eas-cli@latest build --profile preview --platform android
```

Preview builds get changes over the air. When a merge to main changes the app, the **App update** workflow (`.github/workflows/mobile-update.yml`) publishes an update to the `preview` channel. The app checks each time it opens, and again when it comes back to the front (at most every 10 minutes, `src/lib/ota-update.ts`). It opens straight away on the version it has and downloads an update in the background. Once one has downloaded, Home shows "A new version of Regibee is ready" with **Restart**, which restarts into it. Otherwise the app uses it from the next start. The banner doesn't show in the demo, or while Google Play's banner for a newer build shows.

The workflow runs when a merge changes `mobile/` or one of the website files the app imports through `@shared/*`, directly or through another shared file. Its `paths` name each of those files. `scripts/check-update-paths.mjs` fails when the list is missing one, or names a file the app no longer imports, and prints the lines to add or remove. `npm run check` runs it, and so does the **App update paths** check on pull requests. So when the app starts importing a new website file, add that file to the workflow's `paths` in the same pull request.

**Account › This version** says which code the app is running: the newest pull request in it, the commit, and whether it's running an update or the version it was built with. **Check for updates** checks straight away, downloads a newer update, and offers **Restart now**. The section shows in builds on the `preview` channel (preview builds and the testing builds below) and while developing, not in the public store version. `scripts/build-info.js` reads the commit and pull request from git when a build or update is made.

An update can't change native code. Adding a package with native code, upgrading Expo, or changing a config plugin needs a new build. The runtime version is a fingerprint of the native code, so an update only reaches builds that match it, and an older build keeps what it has. "You have the latest update for this build" means there's no newer update for that build. A newer build may still be waiting on Google Play: see "Newer builds on Google Play" below. For testers, the Testing builds workflow makes that new build (see "Testing builds"). `fingerprint.config.js` leaves out the commit and pull request, the product reader the iPhone share extension runs, and whether `google-services.json` is in this folder, so they don't count as a native change. An iPhone build keeps the reader it was built with for pages shared from Safari until the next native change; everywhere else the app uses its own copy, which updates over the air. To see whether a change needs a new build, compare this before and after:

```bash
npx expo-updates fingerprint:generate --platform android
```

To publish an update by hand, from this folder (it reads `EXPO_PUBLIC_SUPABASE_URL` from `.env.local`, since `eas.json`'s settings are for builds):

```bash
npx eas-cli@latest update --channel preview --environment preview --message "What changed"
```

**Once, to turn it on:**

- Add an Expo access token that can publish to the project as the repo secret `EXPO_TOKEN`. Until then the workflow publishes nothing and says why.
- Make a new preview build. Builds from before updates were set up can't get them.

## Testing builds

Testers install Regibee from Google Play's internal testing track or from TestFlight, which update it like any other app. The `testing` build profile puts these builds on the `preview` channel, so they also get each merge to main over the air once `EXPO_TOKEN` is set (see "Updates"), and show **Account › This version**.

**New builds start by themselves.** When a merge to main changes native code, the **Testing builds** workflow (`.github/workflows/mobile-build.yml`) starts a new testing build for each platform it changed. EAS builds it in Expo's cloud and uploads it (`submit.testing` in `eas.json`): Android to the internal testing track, iPhone to TestFlight. The workflow runs `scripts/testing-build.mjs`, which compares each platform's fingerprint with the testing builds on EAS and builds only when none has it, so most merges start nothing. A build that failed doesn't count, so the next merge that touches `mobile/` tries again. Changes that aren't native need no new build: they arrive over the air.

To check or start them by hand, from this folder:

```bash
node scripts/testing-build.mjs --dry-run
```

```bash
node scripts/testing-build.mjs
```

The first says whether builds are needed. The second starts the ones that are. Add `--platform ios` or `--platform android` for one platform. To build regardless, use `npx eas-cli@latest build --platform <ios or android> --profile testing --auto-submit --non-interactive`. Each build counts toward EAS's monthly build limit.

If testers' phones say "You have the latest update for this build" but don't have a recent change, either a newer build is waiting on Play or TestFlight, or no build has the new native code's fingerprint: check that workflow's runs.

The build number goes up by itself (`autoIncrement`, stored on EAS). Change `version` in `app.config.ts` when testers should see a new version number.

Don't release a testing build to the public: it would keep taking every merge to main. The public release needs a build from the `production` profile, on the `production` channel.

## iPhone testers

**Once (done 12 Dec 2026):** the first build was run by hand, signed in to the Apple Developer account. That registered `com.regibee.app` and its share extension, made the app in App Store Connect, and gave EAS the certificate, the provisioning profiles and an App Store Connect API key. `ascAppId` in `eas.json` is the app's id in App Store Connect. With those, the workflow builds and uploads without an Apple login.

**A new Apple capability has to be turned on first.** When a change gives the app a capability it didn't have, such as Associated Domains, the workflow's iPhone build fails with "Provisioning profile … doesn't include the … capability". EAS doesn't turn on a new capability for the main app in a build that can't ask questions. To fix it:

1. The Apple Developer account's holder opens Certificates, Identifiers & Profiles › Identifiers › `com.regibee.app` on https://developer.apple.com/account, ticks the capability and saves. The membership is an individual one, so nobody else can. Apple then marks the old provisioning profile as invalid.
2. Anyone on the Expo project starts the build from this folder. EAS makes a new profile with the App Store Connect key it holds, so there's no Apple login. The next merge that touches `mobile/` does the same.

```bash
npx eas-cli@latest build --platform ios --profile testing --auto-submit --non-interactive
```

Without `--non-interactive`, the command stops to ask for an Apple login.

**An expired certificate needs an Apple login.** EAS can't renew the distribution certificate in a build that can't ask questions. It lasts a year, and this one expires on 13 Dec 2027. The account's holder runs the command above without `--non-interactive` and signs in to Apple when it asks.

**TestFlight builds stop opening after 90 days.** The script treats an iPhone build older than 75 days as out of date, so the next merge that touches `mobile/` starts a new one. If nothing has merged for that long, run the script by hand.

To see what's on TestFlight: `npx eas-cli@latest submit:status --platform ios --profile testing`.

**Adding testers:** in App Store Connect, open Regibee › TestFlight.

- **Internal testers** get each build as soon as Apple has processed it, with no review. Each person first needs a place under Users and Access. Up to 100.
- **External testers** need only an email invitation or the group's public link. Apple reviews the first build of each version first. Tell the reviewer that "Look around first" on the sign-in screen opens a demo without an account. Up to 10,000.

Testers install Apple's TestFlight app, then Regibee from inside it.

## Android testers

**Once:**

1. Your Expo account needs to be in the team that owns the project (see "On a real phone").
2. In Play Console, create the app: Regibee, App, Free. A free app can't become paid later.
3. Make a Google service account key, so EAS can upload to Play: https://expo.fyi/creating-google-service-account. Give it to EAS with `npx eas-cli@latest credentials --platform android`, or when `eas submit` asks for it. EAS keeps it on Expo's servers. Never commit the key file.

### Newer builds on Google Play

Play installs a new build by itself, but only when the phone is idle, often overnight. Until then the phone keeps the old build, and updates made after the new build don't reach it. So on Android the app asks Play whether it has a newer build, when it opens and when it comes back to the front (at most every 10 minutes). It uses Play's in-app updates API, through `expo-in-app-updates` (`src/lib/play-update.ts`).

- When Play has one, Home shows "A new version of Regibee is ready" with **Update** and **Not now**. Update opens Play's own update screen, which downloads the build, installs it and restarts the app. If that screen won't open, the app opens its Play Store page instead. Not now hides the banner until Play has a build newer than that one.
- **Account › This version** shows the build number, whether Play has a newer build, and a button to update or check again.
- This works in every build installed from Play, the public one included. A copy installed some other way, like a preview build from an EAS link, can't ask Play: the Account screen says so, and the banner never shows.
- Play can take a while after an upload before it offers the new build, so the banner may show some minutes after the build reaches the testing track.
- This check is only in builds made after it was added. An older build can't show it, so testers on one still need to update from the Play Store by hand once.
- iPhone has no such check. TestFlight and the App Store update the app there.

- The first build offers to make an Android keystore. Say yes. EAS keeps it, and Google signs the copy people install with its own key (Play App Signing).
- Play keeps the app as a draft until the store listing and setup tasks in Play Console are done. Only a public release needs those.

**Adding testers:** in Play Console, open Testing › Internal testing › Testers, make an email list of each tester's Google account, and copy the join link. A tester opens the link on their Android phone, taps "Become a tester", then installs Regibee from Play. Internal testing takes up to 100 testers, with no review by Google.

## Checks

```bash
npm run typecheck
npm run lint
npm run check   # App update paths, product reader up to date, types, and a full iOS and Android bundle
npm test        # Which screen the app opens on (see Tests below)
npx expo-doctor
```

### Tests

`npm test` starts the whole app in Node, once as an iPhone and once as Android, and checks which screen it opens on: signed out, signed in, in the demo, and from each kind of guest link, and where back goes from there (`tests/launch.test.tsx`). No other check opens the app. The **App tests** check runs it on pull requests that change `mobile/`, `src/lib/` or `public/.well-known/`.

- The tests use the real root layout and the real screens, through Expo Router's testing library. The stand-ins for native modules are in `tests/setup.tsx`, and each test file answers the app's requests itself, so nothing reaches Supabase or the website.
- When you add a package with native code, the tests may fail with "Cannot find native module" or "doesn't seem to be linked". Add a stand-in for it to `tests/setup.tsx`. Many packages ship one.
- When you add a screen for a guest link, add the link to the list in `tests/launch.test.tsx`.
- `tests/event-designer.test.tsx` checks that "Edit design" opens the invitation designer with no form behind it, and that Done saves and the X doesn't.
- `tests/gifts.test.tsx` checks the Gifts view, adding a gift from one line, and that nothing is sent for a gift with no name.
- `tests/planning-switch.test.tsx` checks what the "Planning tab" switch says when the tab is hidden, with a plan and without one.
- `tests/agree-to-terms.test.tsx` checks where the app asks people to agree to the terms of use, when they make an account and on the forms signed-out guests post with, and that its links open them.
- `tests/field-names.test.tsx` checks that text fields have a name for screen readers. `Field` takes it from `label`; a field without one needs an `accessibilityLabel`. A box that isn't a `Field` uses `TextInput` from `src/components/ui.tsx`, not React Native's, or Android's TalkBack doesn't say the name.
- `tests/choice-sheet.test.tsx` checks that a sheet such as Category stays open while someone types a new choice in it, and closes once it's made.
- `tests/dialogs.test.tsx` checks that screen readers can reach everything in the dialogs that ask first, and that a tap outside one closes it. Put a dialog's backdrop beside its card, never around it: VoiceOver can't reach anything inside a `Pressable`.
- `tests/planning-scroll.test.tsx` checks that using a ready-made plan goes to the top of the Planning tab, and that saving it leaves the page where it is.
- `tests/app-links.test.ts` checks that iPhones and Android open the same website links in the app, and that the app has a page for each (see "How links open the app").
- Keep tests out of `src/app/`: Expo Router makes a screen of every file there.
- `fingerprint.config.js` leaves the `test` script out of the native fingerprint (see "Updates"). Any other change to the npm scripts counts as a native change, so installed builds stop getting updates.
- They don't draw anything or run native code, so they can't catch a crash in a native module or a layout problem. Check those in a simulator or on a phone.

The root `tsconfig.json` leaves out `mobile/`, so the website's checks don't read the app.

## Before the stores

The privacy policy URL for both store listings is https://www.regibee.com/privacy. Its "The Regibee app" section says what the app reads and keeps on the phone, so update it when that changes. Apple's privacy questions and Google Play's data safety form should match it.

- **Store accounts.** The Google Play and Apple developer accounts are set up, and a build has been uploaded to each, so the id `com.regibee.app` (`app.config.ts`) can't change.
- **Public release on Play.** A personal Play developer account needs a closed test, with at least 12 testers opted in for 14 days in a row, before Google allows a public release. Internal testing doesn't count. An organization account skips this.
- **Real phones.** On an Android phone, sharing from the Amazon and Target apps opens the add form, and a Target product filled in from the hidden web view (checked 19 Nov 2026 on the testing build, version code 3). Someone else's list and its gift sheet were checked on the Android 14 emulator against local Supabase on 26 Nov 2026: light and dark mode, the back button, the keyboard, reserving, the store and back, the reservation banner, releasing, and an invitation gift link opened from outside the app. Not yet tried on a phone: sharing from Walmart and Safari, whether an Amazon product fills in, and anything on an iPhone, which has had a TestFlight build since 12 Dec 2026. That includes links opening the app (see "How links open the app").
- **Notifications.** Android gets them: on 7 Dec 2026 the testing build (version code 12) saved a push token, and an RSVP notification reached the phone. Not yet tried on an iPhone (see "Push notifications").
- **Sign in with Apple.** The App Store requires it alongside Google sign-in. The app has it (`expo-apple-authentication`, with `usesAppleSignIn` in `app.config.ts`), and the first iPhone build turned it on for `com.regibee.app` in the Apple Developer account. It still needs the bundle id listed in Supabase's Apple provider. Not yet tried on a phone.
- **App group.** The iPhone share extension shares data with the app through `group.com.regibee.app`. EAS sets it up when it manages your credentials.
