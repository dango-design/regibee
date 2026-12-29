---
paths:
  - "src/lib/guest-gifts*"
  - "src/app/r/**"
  - "mobile/src/app/*tabs*/saved/**"
  - "src/app/api/cron/gift-*/**"
  - "src/app/*/dashboard/*/saved/given/**"
  - "src/lib/gifts*"
  - "src/lib/store-purchase*"
  - "src/lib/address-requests*"
  - "src/lib/actions/address-requests.ts"
  - "src/app/address-request/**"
  - "src/components/address-*"
  - "src/components/saved-address-form*"
  - "mobile/src/app/account/address.tsx"
  - "e2e/address-requests*"
  - "src/lib/gift-checkin*"
  - "src/lib/gift-digest*"
  - "src/lib/gift-emails*"
  - "src/lib/gift-reservations*"
  - "src/lib/gift-reveals*"
  - "src/lib/gift-note-*"
  - "src/lib/gift-thanks*"
  - "src/lib/gift-shown-server.ts"
  - "src/lib/gift-sight*"
  - "src/lib/actions/gift-thanks.ts"
  - "src/components/gift-thanks*"
  - "src/lib/event-holds-server.ts"
  - "src/lib/group-gift*"
  - "src/lib/payment-*"
  - "src/components/payment-*"
  - "src/lib/registry-copy*"
  - "src/lib/reveal*"
  - "src/lib/account-prompt*"
  - "src/lib/public-list-page*"
  - "src/lib/list-page*"
  - "src/lib/email.ts"
  - "src/lib/my-gifts-cookie*"
  - "src/lib/actions/registry.ts"
  - "src/lib/actions/gift-visibility.ts"
  - "src/lib/actions/gift-check-in.ts"
  - "src/lib/actions/group-gifts.ts"
  - "src/components/gift-check-in-*"
  - "src/components/gift-detail-*"
  - "src/components/gift-emails-*"
  - "src/components/gift-hold-*"
  - "src/components/gift-sight-*"
  - "src/components/gifts-given*"
  - "src/components/group-gift-*"
  - "src/components/mark-gifted-*"
  - "src/components/reserv*"
  - "src/components/cover-item-*"
  - "src/components/contribute-fund-*"
  - "src/components/start-group-gift-*"
  - "src/components/account-prompt*"
  - "src/components/item-card*"
  - "src/components/edit-item-dialog*"
  - "src/components/item-gifts*"
  - "src/components/list-progress-bar*"
  - "src/components/rsvp-form*"
  - "mobile/src/app/r/**"
  - "mobile/src/app/registry/**"
  - "mobile/src/app/item/**"
  - "mobile/src/components/public-list/**"
  - "mobile/src/components/account-prompt*"
  - "mobile/src/components/gift-check-in-*"
  - "mobile/src/components/item-gifts*"
  - "mobile/src/components/list-progress*"
  - "mobile/src/lib/account-return.ts"
  - "mobile/src/lib/my-gifts.ts"
  - "e2e/bought-items*"
  - "e2e/gift-counts*"
  - "e2e/gift-funds*"
  - "e2e/guest-reserve*"
  - "e2e/hide-reservations*"
  - "e2e/mark-gifted*"
  - "e2e/gift-edits*"
  - "e2e/gift-reveals*"
  - "e2e/deleted-item-gifts*"
  - "e2e/account-prompt*"
  - "e2e/group-gifts*"
  - "e2e/gift-thanks*"
  - "mobile/src/components/gift-thanks*"
  - "mobile/src/app/registry/*/say-thanks.tsx"
---

# Gifts and reservations

## Saying thanks

- A list's manager can thank whoever gave a gift: a heart, with words if they like (`src/lib/gift-thanks.ts`, which the app shares). The button is on each gift in Gift Activity, in the item's dialog and in a gift fund's window, and the dialog shows the email beside the form (`SayThanksDialog`, `src/components/gift-thanks.tsx`). The app's is `mobile/src/app/registry/[id]/say-thanks.tsx`.
- `sendGiftThanks` (`src/lib/actions/gift-thanks.ts`) saves it in `gift_thanks` (`20261217084404_replies_to_notes_and_comments.sql`), which only the server reads, then emails the giver. Each gift gets one, whichever manager sends it. If the email can't go, nothing is saved. It can't be changed or taken back, since the email has gone.
- The email comes in the manager's name and a reply goes to their address. The giver's address was typed in, by the giver or by a manager marking the gift, so it counts against the manager's daily emails (`reserveEmails`, kind `gift_thanks`). A giver with an account and the app also gets a push, which opens Saved → Given.
- `canThankGift` decides which gifts: one that was given, with an email. Not a reservation or a Secret Santa's gift. A gift a manager marked counts when they typed the giver's email (see "Gifts a manager marks"). Its email says the manager added the gift, and leaves out the gift's note, which the manager wrote. It sends no push, since Saved → Given doesn't show marked gifts.
- The server checks that the manager can see the gift (`giftToThank`, with `giftShownToManager` in `src/lib/gift-shown-server.ts`, which `updateGift` uses too). It gives one answer for every gift that can't be thanked, so an owner who hides gifts learns nothing.
- The giver sees it, and their own message, under the gift on Saved → Given. A group gift's email goes to its organizer, who holds the reservation, and everyone who chipped in sees the thank-you on Given.
- Only the giver and the list's managers see a thank-you. Never show one to other guests: it says who gave what.

## Gift holds

- A guest's reservation holds an item while they buy it. Each list's managers choose how long on its Settings page, in the website and the app: 12 hours, 24 hours, 2 days, 3 days or a week (`GIFT_HOLD_CHOICES` in `src/lib/gifts.ts`, which the app shares). It's saved in `registries.settings.gift_hold_hours`, and a list with nothing saved holds for 24 hours (`giftHoldHours`). `setGiftHold` saves it.
- The gift dialog sends the id of the list the guest is on, and `giftHoldHoursFor` (`src/lib/gift-reservations-server.ts`) uses that list's choice when the item is on it, or the item's home list's otherwise. `reserve_registry_item` takes it as `p_hold_hours` (`20261201233703_gift_hold_hours.sql`). Reservations already made keep the end time they were given.
- A pg_cron job in Supabase calls `/api/cron/gift-holds` every hour, to release reservations that ran out and send each one's reminder. The same call sends hosts' emails to guests that are due (`processDueSends`, see "Sending to guests" in [event-messages-and-sends.md](event-messages-and-sends.md)). It reads `site_url` and `cron_secret` from Vault, like the auth email job (see "Account emails" in [emails.md](emails.md)). The daily `/api/cron/gift-reservations` still runs the same work once a day, in case the hourly job isn't set up. Running both is safe: each release and reminder is claimed before its email goes.
- The one reminder goes out a third of the way from the end of the hold, and at most a day before it ends (`reminderDue`).
- The guest's dialog and the reservation banner show the end time with the hour, through `ReservedUntil` (`src/components/reserved-until.tsx`). The server draws pages in UTC and React keeps the server's text, so `ReservedUntil` shows only the day until the page runs in the browser, then adds the hour. Tags and activity lines show only the day (`formatReservedUntil(…, "short")`). Never show the hour in text the server draws.

## The list a gift was given through

- An item can be on several of its owner's lists, each with its own title, link, address and store registries. The reserve, cover and group gift actions save the list the guest was on as `purchases.given_on_list` (`20261212200408_gift_given_on_list.sql`). The address shown after reserving and every email to the guest use that list.
- Read it through `giftListId` (`src/lib/gift-reservations-server.ts`), never on its own: the list may have been deleted, made private or lost the item since. Then it's the item's home list, or if that's private, the next list guests can open. A guest must never get a private list's name or link.
- A new dialog that gives an item sends `listId`, on the website and in the app.

## Hiding gifts from a list's owner

- A list's owner picks how much they see of what's been reserved (`gift_visibility` in `registries.settings`, rules in `src/lib/gifts.ts`): Hidden, What's been gifted (what's taken, not who gave it or when), or Everything. Guests always see everything. Co-managers do too, except while an event holds the list (below). `hide_reservations` stays in step for older app builds, and decides for lists saved before the levels. Read it with `giftVisibility`. `hidesReservations` means who gave what is hidden (Hidden or What's been gifted); `hidesGiftStatus` means what's taken is hidden too (Hidden). Pick the one that fits: a count or an item's status uses `hidesGiftStatus`, a giver's name or a gift's date uses `hidesReservations`. `itemsHiddenFromOwner` takes `"details"` or `"status"` the same way.
- The owner picks the level from a dropdown on the list's Settings page. Choosing to see more, or turning on "I manage this list for someone else" (`for_child`), asks first, since gifts can't be unseen (`showsMore`, `showMoreWarning` in `src/lib/gifts.ts`). During an event hold, the event's own warning asks instead (see below).
- At What's been gifted, the owner's gift emails and pushes say "Someone" and leave out the message (`anonymous` on `getRegistryManagerEmails` in `src/lib/email.ts`). At Hidden they get none.
- A new wishlist starts at Hidden, since its gifts are meant as a surprise. A new registry starts at Everything (`settingsForNewList`, called by `insertRegistry`): its owner is stocking up, and needs to know what's covered and who to thank. A registry here is a baby, wedding or home list (`isRegistry` in `src/lib/occasions.ts`), though a home list is still called a wishlist. Use `isRegistry` for any other rule about who sees gifts.
- No event holds a registry (`canBeHeldByEvent`). Whether to be surprised is the owner's choice, not the host's: they can pick Hidden in the list's Settings, and the gifts are still revealed the day after its event. Lists kept for a child (`for_child`) always show everything, and no event holds them either.
- Wedding and home lists made before 2026-12-17 started at Hidden, and events held them. They keep what their owner saw, since a gift can't be unseen. A hold that was already on one runs until its event is over (`eventCanHide`).
- Each event has "Hide gifts from the people they're for" (`events.hide_gifts`, on by default, on the event's Gifts tab and the event form's Gifts section, on the website and in the app). The form and the event's Gifts tab leave it out when every list on the event is a registry and guests don't give each other gifts, since it would do nothing (`offersHidingGifts`). While a wishlist is on such an event, isn't cancelled, and its day after hasn't come (or it has no date yet), the event holds the list at Hidden, whatever the owner chose (`settingsWithEventHold`, `src/lib/event-holds-server.ts`). It only holds a list its owner put there: they linked it, they host the event, it was made for the event's list request, or it's their own wishlist on their RSVP. The hold is saved as `event_hold` with the owner's earlier choice, and the events it covers.
- While an event holds a list, its co-managers don't see its gifts either, the same as the owner, and get no gift emails or pushes (`heldFromManagers` in `src/lib/gifts.ts`, `held_from_managers` in `20261220222500_co_managers_held_gifts.sql`). A shared wishlist is often a couple's, and both are at the event. Not if the owner chose to see gifts during the hold. `reservationsHiddenFrom` and `giftStatusHiddenFrom` take `manages`: pass it only when the caller knows the viewer manages the list, never for a guest. Co-managers get no "gifts are revealed" email and no gift check-in: once the hold ends they see everything again.
- The hold ends at the last event's day after, and the owner's earlier choice comes back. A list taken off its events some other way (unlinked, the event deleted or cancelled, the switch turned off) waits a day first, in case it was a mistake (`RELEASE_WAIT_MS`). The hourly gift job (`processEventHolds`) holds and releases lists; event saves and RSVPs hold at once.
- The same job sends the "your gifts are revealed" email, at about 12:05 UTC the day after the event (`revealGiftsAfterEvents` in `src/lib/gift-reveals-server.ts`). It logs the reveal in `gift_reveals` and sends the email before it ends the hold. Keep that order: a list that goes back to Everything no longer hides gifts, so a later reveal would skip it. If a reveal can't be saved, the hold stays and the next run tries again. The daily gift job calls `processEventHolds` too, in case the hourly one isn't set up. Running both at once is safe: only the run that logs a reveal sends its email.
- An owner gets one email per list each time gifts are revealed, however many of the list's events are revealed together. It names the last event, and the list's reveals are saved in one step, so two runs can't each send one. A list whose events change during a run, such as one moved to a past day, keeps its hold and waits for the next run. A cancelled event reveals nothing: it logs no reveal and sends no email, as in `gifts_revealed_through`.
- A list that goes back to Everything when its hold ends (`showsEverythingAfterHold`) gets one email for the whole hold, after the last event that held it, even if an event that doesn't hide gifts is still coming. The email counts only gifts reserved since the hold started, since the owner could see the earlier ones. An owner who chose Everything during the event gets no email.
- During a hold, the owner's Settings page says which events and through when (`eventHoldText`). Picking another level shows a warning first, and confirming emails the events' other hosts (`setGiftVisibility` in `src/lib/actions/gift-visibility.ts`, `giftsShownHostHtml`). That choice stands until an event the hold hasn't covered comes along. Older app builds call `updateReservationPrivacy`, which can't turn hiding off during a hold.
- The owner sees gifts once they're revealed (`isGiftRevealed` in `src/lib/gifts.ts`, `gift_hidden_from_owner` and `gifts_revealed_through` in `20261211075739_gift_check_ins.sql`, and `item_gift_hidden_from_owner` in `20261212103718_hide_gifts_on_shared_items.sql`; change them together). A gift reserved through an event's invitation (`purchases.event_guest_id`) shows the day after that event. A gift from the list's own link waits for the day after the last event the list is on, since nothing says which event it was for. A gift the owner recorded themselves always shows. Once shown, a gift stays shown: `processEventHolds` logs each reveal in `gift_reveals`. It waits until no other event the list is on is still coming, unless the list is about to show everything (above).
- The list cards on Home and the Gift lists tab, on the website and in the app, follow the same rule (`cardGiftCounts` in `src/lib/gifts.ts`). At Hidden, a card says what's been reserved is hidden until something is revealed. Then it counts only the revealed gifts ("2 of 8 gifted · New gifts hidden", `revealedGifts` on each card).
- So do the Saved tab, where an item is "Still wanted" until its gifts are revealed, the owner's own guest view of the list, and the count of what's left on an event's invitation. They read the gifts with `revealedGiftsOnItems` and `revealedGiftsOnFunds` (`src/lib/events-server.ts`). A gift that any of the item's lists reveals counts there (`revealedThroughAcrossLists` in `src/lib/reveal.ts`, the same as `item_gift_hidden_from_owner`). The guest view shows what's taken, never who gave it. A new page that shows an owner their items uses these too, with `itemAsRevealed`.
- When an item is also on another list that hides gifts, a gift from a list's own link waits while that other list has an event coming (`revealedThroughForItem` in `src/lib/reveal.ts`). Another list with no event coming holds nothing back, and an event made after the gift was revealed doesn't hide it again. The list's page, the cards and the count in the "gifts are revealed" email all follow this, and so does the database's access rule for gifts on items (`item_gift_hidden_from_owner`). The server still has to filter them, since it reads many gifts with the service-role client. On a "What's been gifted" list, an item that's also on a Hidden list shows only its revealed gifts. Its card picks those items with `itemsHiddenOnCard`, since `itemsHiddenFromOwner` at `"details"` also holds the items the list hides itself.
- On a list at Everything, an item that's also on a list that hides gifts shows only its revealed gifts, with who gave them (`loadItemReveals` in `src/lib/events-server.ts`). The list's page, its card and the check before an edit or a thank-you (`giftShownToManager`) all use it. The item keeps `giftsHidden`, since newer gifts may still be hidden: it has no "Mark as gifted", and an edit can't change a gift's count or day.
- The gift check-in (`src/lib/gift-checkin.ts`, which the phone app shares). Every 6 months after hiding started, the last reveal or the owner's last answer, the owner is asked "See what's been reserved?" on Home and on the list's page (`GiftCheckInCard` on the website and in the app). It's never asked while an event the list is on hasn't revealed its gifts, or from a month before the owner's birthday to a month after it (their gift profile's birthday): they may have a party then, and a question right after a birthday would point at gifts that may not have come. "Show gifts" (`showHiddenGifts`) saves a row in `gift_reveals` with no event, then the card lists the items still open, each with Gifted, Bought and Remove. "Not now" (`dismissGiftCheckIn`) asks again in 6 months. Both save `gift_check_in_at` in the list's settings. The tidy-up says how many gifts were reserved only when there were some.

- A host sees a guest's gifts in the guest's details on the Guests tab only by these rules too: see "The guest list" in [event-guest-list.md](event-guest-list.md) (`src/lib/guest-gifts.ts`).

## Bought at a store

- `store_bought_counts` holds how many of an item the owner's Amazon registry says were bought (`20261227092127_store_bought_counts.sql`). Nobody knows who bought them, so they're not in `purchases`, and nobody is emailed or thanked.
- A guest who reserves here and buys through the registry link is counted by both. So what's taken is the higher of the two counts, never the sum (`takenQuantity` in `src/lib/gifts.ts`, and `reserve_registry_item`).
- Guests always see them as taken (`withStoreBought`). A list's managers see "Bought on Amazon" on the item, and in the list's counts, unless its gifts are hidden from them. The counts have no date, so a reveal doesn't show them. `itemAsRevealed` takes them off, so a new page that shows an owner their items gets this right by using it.
- On a manager's own page the count is in `store_bought`, apart from `quantity_fulfilled`, since saving an item sends `quantity_fulfilled` back. A manager can still mark the item as gifted, to say who gave it.

## Gift emails

- Each account chooses how it hears about gifts on lists it manages: each gift, once a day, or off (`profiles.gift_emails`, on the Account page and in the app). Phone pushes don't change. The rules are in `src/lib/gift-emails.ts`.
- An item can be on several lists, and its gifts show on all of them. So the managers of every one of those lists hear about a gift, each once, with the name and link of a list they manage (`getRegistryManagerEmails` in `src/lib/email.ts`). The list the guest was on comes first. Store perks and the thank-you reminder count placed items too. The reminder leaves out, for the owner, a gift that another of their lists hides.
- A gift for a manager who chose "once a day" goes into `gift_email_digest` instead of an email (`managersToEmailNow` in `src/lib/email.ts`). The daily gift cron sends one summary per manager and deletes the rows (`src/lib/gift-digest-server.ts`). A new kind of gift email to managers should go through `managersToEmailNow` too.
- Three days after a list's date, its managers get a thank-you reminder with who gave what, once per date (`registries.thanks_reminded_for`). Lists that hide what's been reserved get the gifts revealed email instead.
- The giver's own emails and the gift dialogs, on the website and in the app, say what the owner sees of the gift (`giftSightText` in `src/lib/gift-sight.ts`; `src/lib/gift-sight-server.ts` loads what it needs, and the list's loader sends it as `giftSight` and `itemSights`). Never write "they'll see it's from you" without checking: the list, another list the item is on, or an event may hide it, and a Secret Santa's name never shows. It names the event only for a gift given through that event's invitation, since a guest from the list's own link may not be invited. A gift of money (a gift fund, or covering a bought item) isn't called a surprise: the owner sees the payment.
- On a list that hides gifts, "Did you buy it?" also says the owner won't be notified or see the guest's message until after the event (`giftNoticeText`), and the message field on the gift, cover and gift fund forms says when they read it (`messageSightText`). Both say nothing when the owner sees everything now.

## Back from the store

- When a guest comes back from an Amazon link, "Did you buy it?" also offers "Open it again" (`storeToReopen` in `src/lib/retailers.ts`, which the app shares). Amazon sometimes stops a browser it hasn't seen before with a "Continue shopping" page, and its button goes to Amazon's home page, not the item. The same link opens the item the second time. A shorter or cleaner link doesn't avoid it (checked 2026-12-27), so don't change item links to try.

## Items a manager bought

- A list's manager can mark an item as bought by them (`is_parent_purchased`). That isn't a gift: nobody gave it to them. Guests can't reserve it.
- The manager then chooses, and can change at any time: guests can cover it by sending its price (`guests_can_cover`, on by default), or guests can't. `setBoughtItemChoice` saves it on the website and in the phone app. The manager can also mark it as gifted and say who paid them back (see "Gifts a manager marks"). Unmarking the item as bought puts both back (`20261127093601_bought_item_choices.sql`).
- A baby registry's words for it are "Bought early": "Bought early for baby" on the guest page, and a gift dialog that says the parents already ordered it, so guests cover the cost instead of buying it at a store. Other lists say "Already bought". The words are in `src/lib/registry-copy.ts`, which the phone app shares.
- An item a manager bought counts as gifted only once guests cover every one, counting gifts a manager marked. Until then it counts as "bought by you". `quantity_fulfilled` still equals `quantity_needed` for it, since nothing is left for guests to reserve, so never count gifts from `quantity_fulfilled` alone. Use `listProgress` and `itemProgress` in `src/lib/gifts.ts`, as the managers' progress bar, the dashboard cards and the guest page's count do.

## Paying the owners

- Wherever a guest is told to send money, show `PaymentOptions` (`src/components/payment-methods-display.tsx`, and `payment-options.tsx` in the app): a card per handle with Copy, and a Pay button that fills in the amount. It's in the cover dialog, the gift fund form and its thank-you, and a group gift's "Your share". The gift fund receipt email has a pay link instead.
- In the gift fund form, the Pay button gets the typed amount only when the fund can take it (`fundPayAmount`). Someone who sent more than what's left of the goal couldn't save the gift. Once a guest has used the card in the form, the thank-you says "If you haven't sent it yet", so nobody pays twice.
- A group gift's payback note is free text. `groupGiftPayback` (`src/lib/payment-links.ts`, which the app shares) makes a card from it only when the note is just a handle, for someone who chipped in and isn't marked paid. Otherwise the note shows as written.

## Gifts a manager marks

- A list's manager can mark any item as gifted, bought or not, while some of it is left to give (`leftToMarkGifted` in `src/lib/gifts.ts`). A form asks who gave it, and takes their email, a note and how many. `recordGift` saves it on the website and in the phone app.
- It's saved in `purchases` like a guest's gift, with `recorded_by` set to the manager (`20261201082102_record_gifts.sql`). So it counts in the progress bar, Gift Activity and the thank-you reminder, and guests see the item as gifted. On an item a manager bought, it covers the item instead, like a guest's cover.
- Nobody is emailed when a recorded gift is saved, removed, or deleted with its item, since the giver never gave Regibee their address. The one exception is a thank-you a manager chooses to send (see "Saying thanks"), and the email field's hint says so. `giftsOnItems` leaves these gifts out. Any other new email to gift givers must leave out gifts with `recorded_by` set.
- Loaders send `recorded: true` instead of the manager's id. A manager fixes or removes one like any other gift (see "Fixing a gift").
- It isn't offered on an item whose gifts are hidden from the viewer (`giftsHidden`): the owner can't tell how many are left. The gift check-in's tidy-up is the exception, since its gifts were just revealed (see "Hiding gifts from a list's owner").
- `marked_gifted`, the older one-tap "Mark as gifted" for bought items, is no longer set. Items that have it still offer "Mark as not gifted".

## Fixing a gift

- An item's Edit item dialog shows its gifts under the photo: who gave each one, their email, when, how many and their message (`GiftDetails`, `src/components/item-gifts.tsx`). The "Gifts for …" window, opened from the item's tag, shows the same, with cancelled gifts too. The app shows them on the item's screen (`mobile/src/components/item-gifts.tsx`).
- A guest can ask a manager to fix a mistake, so each gift's "…" menu has "Edit gift details" and "Remove gift". Gift activity in the app offers both too. Both are slow on purpose. Editing shows what will change, before and after, and saves from there. Removing a gift that was given asks for a typed sentence (`deletePhrase("gift")`); cancelling an open reservation only asks.
- `updateGift` saves an edit through `update_registry_gift` (`20261212045038_edit_gifts.sql`), which changes the item's count in the same step when the number changes. Removing is still `cancelReservation`: the gift stays in Gift Activity as cancelled. The rules and their tests are in `src/lib/gifts.ts` (`checkGiftEdit`, `giftEditChanges`, `removeGiftText`), which the app shares.
- An edit emails nobody. Removing emails the guest only about an open reservation. Once an email address is changed, later emails about that gift go to the new one, and it shows in the Given tab of the account with that address.
- A Secret Santa's gift can be removed but not edited, since the managers don't know who gave it. Gifts to a gift fund can't be edited or removed here.
- An owner who hides who gave what, on this list or another one the item is on, can fix only a gift that's been revealed to them. Its count and its day can't change then: the count could tell them about gifts still hidden, and a later day could hide it again (`detailsOnly`). The server checks this, not only the page.
- An open reservation's day can't change, since its reminder is worked out from when it started.

## Asking for an address

- On a list with no shipping address, a guest can ask its owner for it from the gift dialog (`AddressAskProvider`, `src/components/address-ask.tsx`; the app's gift sheet does the same). They give their name and email, signed in or not. `canAskForAddress` from `loadPublicList` says when it's offered: not to the list's managers, and the dialogs leave it out for a Secret Santa, whose name the request would give away.
- The address goes only to the email the guest typed. It never comes back to the page or the app, so a guest who types someone else's email learns nothing. `address_requests` (`20261212080203_address_requests.sql`) holds who asked, never the address.
- A request never names the gift, in the email, on Home or on the answer page. The owner may hide what's been reserved, and can't help learning who asked: they need it to decide.
- Only the list's owner gets the email and the push, and can answer, not the co-managers, since it's the owner's address. They answer at `/address-request/<id>`, signed in. The link alone shows nothing. Open requests also show in "Needs you" on Home.
- The guest gets the same answer whether the owner is emailed or not: when the owner turned them down before, when either blocked the other, or when they already asked in the last 3 days (`emailsOwner` in `src/lib/address-requests.ts`, which the app shares). Don't add a message that tells them which.
- The owner's email counts against the list's visitor allowance (`address_request`), and with none left the request fails instead of saving without an email. The answer counts against the owner's own daily emails (`address_reply`), since a stranger typed the address and the owner writes what goes to it.
- `profiles.shipping_address` is the account's saved address, on the Account page and in the app. It fills in the answer. Without one, the address on the owner's newest other list does (`addressFromOwnLists`), but not one from a list kept for someone else. It's separate from a list's own address (`settings.shipping_address`), which guests see once they reserve. Never show it to anyone but its owner and the support team.

## Offering guests an account

- A signed-out guest is offered a free account after they RSVP or give a gift (`AccountPrompt`, `src/components/account-prompt.tsx`). On the invitation it's a card under their answered RSVP (`offerAccount` on `RsvpForm`). On a list, it's in the thank-you step of the reserve, cover and gift fund dialogs, and a card under the reservation banner once the guest has a gift on that list. The list's page turns it on with `AccountOfferProvider`, for signed-out visitors only. The gift dialogs show the terms of use by the same signal (see "Agreeing to the terms" in [sign-in.md](sign-in.md)), so keep it on for every signed-out guest. To leave out only the offer, do what the dialogs do for a secret giver.
- It shows on every visit until the guest closes it. Closing saves `regibee_account_prompt_closed` in the browser's localStorage, and it doesn't show again in that browser. The thank-you steps have no X and stay hidden once it's closed. The server draws it hidden, so it never flashes for someone who closed it.
- After an RSVP it leads with something to make: their own invitation. After a gift it starts from that gift ("Keep track of this gift and start your own wishlist"), then what friends and family add to their lists, because a guest who just reserved something isn't thinking about their own wishlist yet. The title says "these gifts" when they have more than one on the list (`giftCount`). Say "keep track of", not "track", which can read as following a delivery. Signing up goes on to the New page (`startAt`), and logging in comes back to the page. An RSVP to a meal train or an event with no occasion, which may be a memorial, keeps those quieter words (`rsvpPromptContext`). So put a new solemn occasion in `QUIET_OCCASIONS`.
- The guest's RSVP, gift and gift fund confirmation emails end with the same offer (`accountOfferFor` in `src/lib/email.ts`), but not for someone who has an account, or where the quieter words apply.
- How often the card is on screen and tapped goes to PostHog, with which wording and nothing about the guest (`account_offer_seen`, `account_offer_clicked`; see "Analytics" in [analytics.md](analytics.md)). The website counts it once half of it has been on screen. The app counts it when it's drawn.
- Its words are in `src/lib/account-prompt.ts`. Each benefit it names must work for an account made with the email the guest gave: the event on the Events tab (matched by confirmed email, `listInvitedEventsForUser`), the gifts and reservations on Saved → Given (below), following people (what they add to their lists, on the Friends tab, and birthday reminders), and their own wishlist. Don't add a benefit that doesn't. The sign-up link fills in that email and the guest's name (`/signup?email=&name=`), so they only pick a password. A guest added without a name ("Maria's guest") gets no name filled in.
- A secret giver's gifts are saved without their email, so no account finds them: the dialogs and the list's card leave the offer out for them.
- The phone app shows the same card, signed out only, in the same places: under the answered RSVP on its invitation screen, under the reservation banners on its list screen, and in the thank-you step of its gift, cover and gift fund sheets (`AccountPrompt`, `mobile/src/components/account-prompt.tsx`). Closing it saves the same key on the phone. Its buttons open the app's sign-up and sign-in screens with the guest's email filled in, and their name too on sign-up, and save the page to open next (`mobile/src/lib/account-return.ts`). The root navigator opens that page again after the next sign-in, within a day. The sign-up's confirmation email opens that page on the website too.

## Gifts you've given

- Saved → Given (`/dashboard/saved/given`, `GiftsGiven` in `src/components/gifts-given.tsx`) lists the gifts an account has given, by list. `loadGiftsGiven` (`src/lib/gifts-given-server.ts`) loads them; the rules and their tests are in `src/lib/gifts-given.ts`.
- `purchases` has no account id, so a gift is the account's when its `buyer_email` matches the account's confirmed email, like invitations on the Events tab (see "Matching people by email" in [sign-in.md](sign-in.md)). It reads with the service-role client and keeps only those rows (`isGiftGivenBy`): never gifts a manager recorded (`recorded_by`), released gifts or reservations that ran out. The database narrows the rows first (`emailFilter`), which can match a little more than the email, so always check each row after.
- Group gifts show once each, as the group gift, for the account that started it (`organizer_id`) or chipped in (`group_gift_pledges.user_id`, or its email). The organizer's reservation that holds the item doesn't show on its own.
- An account that changes its email stops seeing gifts given with the old one, since `buyer_email` keeps the address the guest typed.
- A gift on a list that's private now shows without a link. Each other gift opens its item on the list (`itemSharePath`).
- The phone app's Saved tab has the same view, as its third segment (`GiftsGiven` in `mobile/src/app/(tabs)/saved/index.tsx`), from the same loader (`giftsGiven` in `src/lib/app-loaders.ts`).
