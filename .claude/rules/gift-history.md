---
paths:
  - "src/lib/gift-history*"
  - "src/lib/gift-roundup*"
  - "src/lib/gifts-given-server.ts"
  - "src/lib/actions/gift-history.ts"
  - "src/components/gift-history/**"
  - "src/components/view-switch.tsx"
  - "src/app/*/dashboard/*/following/**"
  - "src/stories/sample-gift-history.ts"
  - "supabase/migrations/*gift_history*"
  - "e2e/gift-history*"
  - "mobile/src/app/gifts/**"
  - "mobile/src/app/*/following/**"
  - "mobile/src/components/gift-history/**"
  - "mobile/src/lib/gift-history-data.ts"
---

# Gift history

## Gift history

- Gift history is what people gave the viewer and what the viewer gave them, kept over the years. It's the Gifts view of the Friends tab (`/dashboard/following/gifts`), with a page for each person or couple under it. A friend's profile has "Gifts between you", which links to that page.
- A gift is one of two kinds. The viewer wrote it down (`noted`, in `gift_history_gifts`), or it was bought through a Regibee list (`regibee`). The second kind is never copied to the tables: `loadGiftHistory` (`src/lib/gift-history-server.ts`) works it out from `purchases` on each load, so a gift that's cancelled or hidden later goes from the history too.
- The rules and the words are in `src/lib/gift-history.ts` and `src/lib/gift-roundup.ts`, with their tests. They import only shared files, and the phone app uses them too (see "The phone app" below).
- Show no totals, prices or counts of who gave more. It's for remembering and saying thanks, not for keeping score.

## Who sees it

- Only the account that owns it, ever. The people in it aren't told, and neither is the partner. Never show it, or that someone is in it, to anyone else: not on their profile, in the Friends feed, in an email or a push, to a co-manager or to a co-host.
- The tables have access rules turned on and no rules in them, so the anon key can't read them, not even for the owner. Only the server reads them, with the service-role client and always filtered by the signed-in owner's id. Both database functions take the owner's id and check every row against it.
- "Gifts between you" is in the profile loader's answer for the signed-in viewer only (`giftsBetween` in `src/lib/profile-page.ts`), and so is the round-up card on Home. Never cache either with a page other people get. `e2e/gift-history.spec.ts` checks that the friend and a visitor get no sign of it.
- A gift bought from a list that hides what's been reserved stays out until the list reveals it (`withoutHidden`). A gift whose giver is hidden (`hide_giver`, as in a Secret Santa) stays out for good. A gift that's only reserved isn't given yet, so it's out too.
- A partner's lists count as the viewer's only when the viewer helps manage them. A list the viewer helps manage for anyone else doesn't.
- A person's profile link and photo show only when the viewer follows them, with the follow approved. Their account id never goes to the browser: the page gets `publicId`.
- The support pages don't show it. Their copy of someone's Home has no round-up card, since `loadDashboard` works one out only on the person's own visit.
- Nothing about it goes to PostHog but one event with no properties, `gift_written_down`. The pages are in `isUntrackedPath`, so they aren't recorded or counted. Their content, their dialogs, "Gifts between you" and the Home card carry `ph-no-capture`. A new place that shows any of it needs that too. The phone app isn't recorded, and `isUntrackedPath` covers its screens, which are all under `/gifts`.

## People and couples

- Each person has their own row in `gift_history_people`, and people with the same `household_id` show as one entry, "Glinda & Fiyero". Gifts link to people, not to the entry, so a gift stays right when someone joins or leaves a couple.
- A typed name is matched to someone already there, then to someone the viewer follows (`matchName`), and only when it can mean just one person. Names from Regibee gifts are matched by account, then by whole name.
- "Same person as…" puts two entries' gifts together (`merge_gift_history_people`). The other name is kept in `also_names`, so it finds the same person next time.
- Someone known only from Regibee gifts has no row until the viewer writes something down for them. Their page's address then changes, and the old one still opens it (`findEntry`).
- The viewer's partner is one row with `is_partner`. With one, the words are "They gave us" and "We gave them", and each gift says whose it was (`ours`): both, or one of the two. Without one, they are "They gave me" and "I gave them".
- Two partners' histories aren't shared. Each account keeps its own.

## Adding a gift

- One line fills in the form: "Dutch oven from Glinda & Fiyero for Christmas" (`readGiftSentence`). Something set by hand in the rows below wins over the line. After a save, the next line starts with the same occasion and date, unless it names its own.
- A gift has a year, and a month when it's known. An occasion with a fixed month, such as Christmas, saves none.
- Enter saves and keeps the box ready for the next gift.

## The round-up

- After Christmas, or a party of the viewer's own, "Who gave you what?" lists the people likely to have given something, with one field each. A gift already in the history is filled in. Christmas asks both ways, and a party only what the viewer got.
- An event gets one when the viewer hosts it, it links a list of theirs, and it's over. It lists the guests who said yes, a family in one row. A shower someone else hosts gets none, since its guest list is the host's.
- Christmas opens on December 15 in the Gifts view. Home asks from the 26th, once the gifts are opened. The dates are `openChristmas`, `homeAsksAboutChristmas` and `eventRoundupIsOpen`.
- Home shows one card at a time, and none once it's done. "Not now" hides it from Home for good, and the Gifts view still offers it.
- The answers with no gift ("Nothing"), who's been thanked, and whether it's done are in `gift_history_roundups`.
- A row keeps its place while it's being filled in, though its key changes with the first gift (`placeRows`).
- Done goes on to the thanks. A gift from a list, whose giver left an email, gets "Email thanks", which is the same thank-you as on the list (see "Saying thanks" in [gifts.md](gifts.md)). For anyone else, a phone offers "Text", which opens a message to send from the phone. Regibee sends nothing for those.

## The phone app

- The app does what the website does, with the same loaders, actions and words. The Friends tab switches between What's new and Gifts (`mobile/src/app/(tabs)/following/index.tsx`). The other screens are in `mobile/src/app/gifts`, and their parts in `mobile/src/components/gift-history`.
- The loaders are `giftsPage`, `giftEntry` and `giftRoundup` in `src/lib/app-loaders.ts`. Their types are in `src/lib/gift-history-page-types.ts`, which both share. Neither they nor the `giftHistory` actions are guest calls. Never add one to `src/lib/app-guest-calls.ts`.
- Reads and changes are in `mobile/src/lib/gift-history-data.ts`. A form that opens over another screen uses the history that screen loaded (`useGiftHistory`), so it opens at once.
- A link to a gift history page opens the app's screen when it's tapped inside the app (`openSite` in `mobile/src/lib/web.ts`, with `readGiftsPath`). Its pages aren't in the app links, so a link from outside opens the website.
- A button in a header or a footer doesn't take the focus from a text field on a phone. So a form asks the people field for a name that's still in it (`finish` on `PeoplePicker`), and Done on the round-up saves every row first. Leaving the round-up saves a half-typed gift too.
- "Text" on the thanks opens Messages with the words filled in. The website shows it only on a phone or tablet.
- The demo has no gift history, so its Friends tab shows only What's new.
