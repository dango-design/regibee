---
paths:
  - "src/app/r/**"
  - "src/app/*/dashboard/registry/**"
  - "src/app/*/dashboard/*/lists/**"
  - "src/lib/list-*"
  - "src/lib/link-names*"
  - "src/lib/open-guest-page*"
  - "src/components/link-code-in-address*"
  - "src/utils/supabase/middleware.ts"
  - "src/lib/occasions*"
  - "src/lib/item-placements*"
  - "src/components/who-its-for-row*"
  - "src/lib/list-items*"
  - "src/lib/split-shared-items*"
  - "src/lib/account-deletion.ts"
  - "src/lib/item-share*"
  - "src/lib/event-list-preview*"
  - "src/lib/guest-linked-lists*"
  - "src/lib/manual-order*"
  - "src/lib/registry-*"
  - "src/lib/public-list-page*"
  - "src/lib/saved-items*"
  - "src/lib/dashboard-page*"
  - "src/lib/actions/registry.ts"
  - "src/lib/actions/list-order.ts"
  - "src/lib/actions/item-order.ts"
  - "src/lib/actions/saved.ts"
  - "src/lib/actions/tax.ts"
  - "src/components/list-*"
  - "src/components/registry-*"
  - "src/components/owner-list-top*"
  - "src/components/home-lists*"
  - "src/components/dashboard-registry-card*"
  - "src/components/wish-list-hero*"
  - "src/lib/title-font-choices.ts"
  - "src/components/share-*"
  - "src/components/item-card*"
  - "src/components/add-item-dialog*"
  - "src/components/edit-item-dialog*"
  - "src/components/tax-zip-prompt*"
  - "src/components/drag-sort*"
  - "src/components/public-registry-*"
  - "src/components/designed-list*"
  - "src/components/guest-list-layout*"
  - "src/components/preview-window*"
  - "src/components/page-backdrop*"
  - "src/components/profile-header-picker*"
  - "mobile/src/app/registry/**"
  - "mobile/src/app/r/**"
  - "mobile/src/components/designed-list*"
  - "mobile/src/app/item/**"
  - "mobile/src/app/place-items*"
  - "mobile/src/components/list-*"
  - "mobile/src/components/item-*"
  - "mobile/src/components/band-pattern*"
  - "mobile/src/components/public-list/**"
  - "mobile/src/lib/data.ts"
  - "mobile/src/lib/settings-data.ts"
  - "e2e/list-*"
  - "e2e/renamed-links*"
  - "e2e/edit-links*"
  - "e2e/item-order*"
  - "e2e/private-lists*"
  - "e2e/owner-registry*"
---

# Lists

## List occasions

- There are two kinds of list: registries (baby and wedding) and wishlists. A wishlist can be made for an occasion, such as Christmas or a birthday. The occasion only sets how the list starts: its title and its header (`startingHeader` in `src/lib/list-headers.ts`, saved by `insertRegistry`). After that it's a wishlist like any other, and its managers change its look with Design.
- So don't show a list's occasion, or change how a list works by it. `registries.event_type` still holds it. Read it only to tell a wedding registry apart, in `isRegistry` (`src/lib/occasions.ts`), which decides who sees gifts and counts a home list as a registry, and in `pickBirthdayList` (`src/lib/gift-profile.ts`), which picks the list a birthday links to. Settings has no occasion field, so someone whose list was made for the wrong occasion never has to fix it.
- Every wishlist uses the same field names (`copyFor`). Only the title suggested while it's being made follows the occasion.
- A wishlist's icon follows its header's pattern (`listIcon` in `src/lib/list-look.ts`): trees give a tree, dots give a gift. An icon picked in its design takes its place on its cards. Baby and wedding registries keep their own icons.
- Only a baby registry works differently: it has the checklist, starting categories and store registries. A wedding registry is a wishlist with its own names and icon. Baby, wedding and home lists share one more difference: they start out showing what's been reserved, and no event hides it (see "Hiding gifts from a list's owner" in [gifts.md](gifts.md)).
- The Saved tab puts someone's own wishlists first (`isOwnWishlist` in `src/lib/gifts.ts`), in their order from the Gift lists tab, and saves new things to the first one (`orderSavedLists`).

## List links

- A list is private, link-only or public (`src/lib/list-access.ts`). The database keeps this as `is_private` and `is_public`; both can't be set. New lists start link-only.
- Managers change it, and who sees the list on the profile, on the list's Settings page (`updateRegistry`) or in the Share panel on the list's page (`updateListSharing`). Both save through `sharingColumns`, so a new place that saves these must use it too. The panel warns before a list goes private or public (`accessChangeWarning`) and waits for a confirm.
- A private list opens only for its owner and co-managers. `src/app/r/[slug]/page.tsx` shows everyone else the not-found page. The database takes a list off its events, groups and Secret Santa wishlists when it becomes private, refuses to add it back, and refuses guests' gifts on it (`20261115084541_private_lists.sql`). Any new place that shows a list to people who don't manage it must skip private lists.
- Anyone with a link-only or public list's link (`/r/<slug>`) can open it. The 12 random characters at the end of the slug are what keep a list to the people it was sent to. Make new slugs with `generateRegistrySlug` (`src/lib/registry-create.ts`), or `new_registry_slug` in the database, never with `Math.random`.
- A list's link can change: its managers can get a new one on its Settings page (`replaceRegistryLink`). Store a list's id, not its link, and build `/r/<slug>` when you show it. Only the server can change a slug; the database refuses a change from a signed-in session.
- A list's managers see a "Guest view" line with an Edit list link at the top of its public page (`GuestViewBar`, `src/components/guest-view-bar.tsx`), since their own profile links there. The app's list screen has the same line. Guests never see it (`viewerManages` from `loadPublicList`).
- Renaming a list changes the readable part of its link and keeps the random code (`renameListLink` in `src/lib/list-links.ts`; the shape is in `src/lib/link-names.ts`). Call it wherever a list's title is saved. Links from before the rename redirect to the new one for anyone who can open the list.
- "Get a new link" makes a new code, so every earlier link stops working, the ones from before a rename too. `registry_old_links` keeps them all. An old link redirects only while its code matches the list's current one (`sameLinkCode`). After that it's only for guests' gift emails (`listForOldLink`): don't use it to send anyone else to the new link.
- Find a list from a link with `findListBySlug` or `getPublicRegistry`, not by its slug alone, or links from before a rename don't work there. Both can return a private list, so check that too.
- The address of a list's edit, settings and checklist pages holds its link code, `/dashboard/registry/<id>?link=<code>` (`LinkCodeInAddress`, `src/components/link-code-in-address.tsx`), so a manager can send that address to anyone. Someone who doesn't manage the list goes to its guest page (`guestPathFromEditLink` in `src/lib/list-links.ts`): from the middleware when they're signed out, from the page (`openGuestPage`) when they're signed in. A private list, a missing code or one from before "Get a new link" gives the sign-in page or not found.
- Never lead someone to a list's guest page from its id alone. Guests can have a list's id without its link: an uploaded photo's address holds the id of the list it was added to, on every list the item is on.
- Don't put the code in the links in managers' emails. Those open the sign-in page for a signed-out manager, and the guest page would show them gifts the list hides from them.
- One item can be shared with its own link, `/r/<slug>?item=<id>` (`src/lib/item-share.ts`, which the phone app shares). It's the list's link with the item named, so it opens for exactly the people the list's link opens for. The guest page shows that item first, under "Shared with you", and its link preview shows the item's name and photo. Managers share it from the item's "…" menu, or its long-press card in the app, and guests from the share button on each item. A private list offers neither (`canShareItems`).

## List order

- Home and the Gift lists tab show one "Your lists" section: the lists someone owns and the ones they help manage, together. Home shows the first few; Gift lists shows all of them. A list with other managers shows their faces on its card (`managers` on each card, from `loadDashboard`).
- Each person orders their lists twice, with the Reorder button: once for themselves, on the Gift lists tab, and once for their profile, on the Account page. Both are lists of registry ids on their profile, `profiles.list_order` and `profiles.profile_list_order` (`20261128085244_list_order.sql`). Each co-manager keeps their own `list_order`.
- The rules and their tests are in `src/lib/list-order.ts`, which the phone app shares. A list missing from an order, like a new one, goes first. A profile with no saved order shows the soonest date first, as before.
- `setListOrder` and `setProfileListOrder` (`src/lib/actions/list-order.ts`) save them with the service-role client, since signed-in sessions can't write those columns.
- `DashboardData.lists` holds the ordered lists. `owned` and `shared` stay for older app builds. The Gift lists tab calls `loadDashboard({ feed: false })`, which skips Home's sections.
- On the website, the list cards on the Gift lists tab can also be dragged straight into place (`DragSort`, `src/components/drag-sort.tsx`): press and move with a mouse, or hold first on a touch screen. Reorder stays, for the keyboard and screen readers.

## Item order

- A list's managers drag its items into order on the list's page, like issues in Linear. Dropping an item in another category's section moves it to that category. The order is the list's, not each manager's: guests see it too.
- It's saved as `registries.item_order`, a list of item ids that includes items placed from other lists (`20261130100430_item_order.sql`). `moveListItem` (`src/lib/actions/item-order.ts`) saves a move. It takes where the item landed (before or after another item) and works out the new order from the list as it is now, so a page that's out of date still moves only that item.
- `loadItemsForLists` (`src/lib/list-items.ts`) applies the order, so every page and the phone app get items in it. Items missing from it, like new ones, go after the rest, oldest first. The rules and their tests are in `src/lib/manual-order.ts`, which has no imports so the phone app can share it.
- In the phone app, a long press doesn't drag. Items are moved in Reorder mode, from the list's "…" menu (`mobile/src/components/item-reorder-list.tsx`), and the Gift lists tab's and profile screen's Reorder buttons drag the same way. A long press on an item opens its quick-actions card instead (`mobile/src/components/item-quick-actions.tsx`).
- On the guest page and in the app's copy of it, items nobody can give any more go last in their section (`takenLast` and `takenByOthers` in `src/lib/gifts.ts`). The guest's own gift stays where it was. The saved order doesn't change, and managers' pages don't do this.
- Each item has one button on the guest page. A group gift starts from the gift dialog ("Start a group gift"), on the website and in the app.
- Every item on the guest page opens something. One with nothing left to give opens its details in a window like the gift dialog: its photo, price, notes and "See it at Target" (`TakenItemDialog`, and `TakenSheet` in the app). Guests look back at what they bought, or look around for something like it. The card itself shows no link, since one looked out of place there. A guest's "Your gift", and the dialog for an item the owners bought, have the store link too (`src/components/see-at-store-link.tsx`). It never asks "Did you buy it?", as the gift dialog's Shop button does.
- A sort or grouping shows another order only while it's chosen: the guest page's price and Most wanted sorts (on the website and in the app), and the category sections, which show their items in the saved order. Back on Default order, the saved order shows again. A new sort should work the same way: sort a copy and keep ties in the loader's order.
- The guest page's search, its store and price filters, its sorts and their words are in `src/lib/list-filters.ts`, which the phone app shares. The store filter shows only when the items come from two known stores or more. The app shows them on a list with more than 8 items, and the website always does.

## List headers

- A list can have a whole design instead (see "List designs"). The header below is what a list with no design draws, on its page, its cards and its link preview. Older app builds always draw it.
- The band at the top of a list's page has a color and a pattern. Older app builds have a Header screen that picks them; now Design does, as part of a design. The choice is saved in `registries.settings.header` as `{ color, pattern, font, photo }`. A list with nothing saved keeps the light teal with dots. A new wishlist or wedding registry made for an occasion is saved with that occasion's header.
- `font` is the title's font, from the same fonts as an invitation's name (`src/lib/title-font-choices.ts`). `photo` says where the list's own photo goes: `circle`, or `cover` for across the whole band, with the words in white on a dark wash. Older app builds send neither, so `mergeHeaderChoice` keeps the saved ones. The website draws the band with `ListHeroBand` (`src/components/list-hero-band.tsx`), and the app with `ListBandFill` (`mobile/src/components/list-band.tsx`).
- Put a new color after the first six in `HEADER_COLORS`: those are the ones profiles get by default, and moving them would change people's profiles.
- The colors, the patterns and which kinds of list each pattern suits are in `src/lib/list-headers.ts`, which the phone app shares. The icon patterns are Lucide drawings, tiled as SVG. A see-through shape in a tile needs its color and its opacity on the shape itself, not on a group, or link previews draw it solid. On the website, `listHeaderVars` and `HEADER_BAND` (`src/lib/list-header-style.ts`) draw the band in both light and dark mode.
- `setListHeader` saves it from older app builds, so keep it working, and any manager can change it. The owner's page, the guest page (`WishListHero`) and the phone app's list screens draw the band on a list with no design. A baby registry's guest page keeps its illustrated header (`PublicRegistryHero`) until a manager picks a header or a design. The demo's baby registry has one picked, to match its picture on the home page (`src/components/product-shots.tsx`). Change both together.
- The phone app draws the band with `BandPattern` (`mobile/src/components/band-pattern.tsx`): it lays the same SVG tiles out in rows of expo-image images, since React Native has no repeating background.

## List designs

- The Design button on a list's own page opens the invitation's designer (`InvitationStudio` and `InvitationDesigner`, with its `list` option) on the list's guest page: scenes, ready-made cards, a background, the cover's color, pattern, shape, frame and icon, the photo's place, fonts, and an accent for the buttons and the progress bar. `ListDesigner` (`src/components/list-designer.tsx`) holds it. Done saves with `setListDesign`, and uploads a new photo first. Any manager can change it.
- The choice is `registries.settings.design`, read with `listDesign` or `readListDesign` (`src/lib/list-design.ts`), which skip values they don't know. It has the invitation's keys (`events.design` in [event-invitation-design.md](event-invitation-design.md)) plus `color`, `pattern` and `font`. A list's defaults differ: the cover goes across the whole page (the `band` shape, which invitations don't have) and the photo sits in a circle.
- A list with no design looks as it did before designs. Don't save one for it or convert it.
- The list's cards, swatches and link preview show the design too. `listLook` (`src/lib/list-look.ts`) puts a small part of it in `cover`: the scene, or the cover's color and pattern. `drawnCover` reads it, and is null for a list with no design, which draws its header. Cards are filled by `listFill` (`src/components/list-cover-fill.tsx`) on the website and `useListFill` (`mobile/src/components/list-cover-fill.tsx`) in the app. The list's photo comes first when it has one. A scene shows only when the list has no card, as on the managers' page. A query that reads a list's look takes `header:settings->header` and `design:settings->design`, never `settings`, when it's for anyone but a manager.
- Saving a design also saves the closest header (`headerFromDesign`), so older app builds show something like it. A header changed in an older app build changes only that part of the design (`designWithHeader`), so a scene stays.
- `GuestListLayout` (`src/components/guest-list-layout.tsx`) draws the guest page under the top bar, with or without a design. The share page, the demo and the designer's preview all use it, so a change to the page goes there. The managers' page shows only the band in the design (`DesignedBand` in `src/components/designed-list.tsx`).
- A scene with no card stands at the top of the page (`SceneStage`, `listTopScene`), not behind the whole window as on an invitation. The website and the app both do this. Every scene keeps its animals, cakes and houses near the bottom of the picture, and the gifts used to cover them. So the picture's bottom edge sits just behind the summary card, the sky is cut off instead, and the page goes on in the picture's ground color (`ground` in `src/lib/event-scenes.ts`). A scene whose main thing is high in the sky, like the stork, says where to cut with `stands`. White words get more of the sky's color behind them, since they can land on snow or a sun. With a card, the scene still fills the window. A phone gets the tall picture: the wide one loses its sides there, with half its animals. The stork (`print-stork`) and the moon (`painted-moon`) are the exceptions, since a title covers the sky they're in. On a phone, their wide picture is drawn at a set height with its right side showing, so the stork or the moon is always in the gap between the words and the summary card, and the sky's color goes on above the picture behind the words (`phone` in `event-scenes.ts`). If you change the space under the words, check both scenes on a phone. In the app, the sky's color shows above the picture when someone pulls the page down (`SceneEnds`).
- On a scene or a photo, the gifts sit on one sheet at least 95% solid (`LIST_PICTURE_OPACITY`). A list has far more small text than an invitation.
- A list's designer has two tabs: Design, as on an invitation, and Fonts, since its words are changed in its settings. Boxes is called Gifts. Lists have no Animation tab, countdown or openings. Guests come back to a list many times, and nobody replies to it. A scene's own snow or petals still fall.
- Each ready-made design has its own accent (`STYLE_ACCENTS` in `src/lib/event-design.ts`). A new scene or card needs one there, and a test fails without it. With none picked, `accent` is saved as nothing and drawn as the design's own: the scene's, or that of the card in the cover's color (`defaultAccent`, `listAccent`). So it changes with the scene, and picking another design or scene in the designer clears a color a manager picked, as on an invitation. The designer's Default button shows it. Read a list's accent with `listAccent`, not `accentColor`. A cover color no card has keeps Regibee's teal. The accent works by setting the variables behind Tailwind's brand classes (`ACCENT` in `designed-list.tsx`), so a new button on the page takes it by itself. Dialogs open outside the page and keep Regibee's teal.
- Which designs come first follows a baby or wedding registry's kind. A wishlist's occasion isn't used (see "List occasions"), so it follows the pattern the list has now (`designOccasion`).
- The preview draws in an iframe of its own (`PreviewWindow`, `src/components/preview-window.tsx`), since Tailwind's breakpoints follow the window. So Computer shows a computer's layout on a phone too. The website's and the app's previews show the list's first items and say nothing about gifts (`listPreview`): an owner whose gifts are hidden sees none gifted.
- The phone app draws and picks the same designs. Design in the "…" menu on a list's managers' screen opens `ListDesigner` (`mobile/src/components/list-designer.tsx`), a full-screen Modal made of the app's `InvitationStudio` and `InvitationDesigner` with the same `list` option, tabs and words. Change both together. Its preview scrolls on its own (`ownWindow`), so a photo behind it all, or a scene with a card, stays put behind the list as it does for guests. A scene at the top scrolls with the list.
- `mobile/src/components/designed-list.tsx` draws the guests' list screen in the design: the picture behind it (`ListPictureBehind`), the top (`DesignedListHero`), which holds a scene with no card, and the sheet under the gifts (`DesignedListGifts`). The managers' screen draws only the band (`useDesignedBand`), as on the website. Over a scene or a photo, the app's own header bar stays plain above it.
- In the app, the accent reaches everything inside `ListAccentColors` through `useTheme()` (`accentThemes` in `mobile/src/lib/theme.ts`): main buttons and progress bars take `theme.solid`, and links and icons take `theme.tint`, a darker shade that reads on the page. So a new button on the list screen takes it by itself. Sheets open outside it and keep Regibee's teal.

## Items on several lists

- An item's home list is `registry_items.registry_id`. `registry_item_placements` puts it on more of the same owner's lists, each with its own category. Gifts belong to the item, so they show on every list it's on.
- Only the server reads placements. To list a list's items, use `src/lib/list-items.ts`, not `registry_items` filtered by `registry_id`, or placed items go missing.
- Taking an item off its home list moves it to the next list it's on. Only an item on no other list is deleted. A database trigger does this for direct deletes too, so the phone app and the extension follow the same rule.
- Deleting an item or a gift fund deletes guests' gifts on it, with their names, emails and messages. Database triggers do this on every path, a list's deletion included (`20261116012811_delete_gifts_with_items.sql`). A group gift's reservation stays until its group gift goes, since the group gift page reads its status from it. So never delete and re-add an item to move or change it: its gifts go with the delete.
- Deleting an account deletes several lists in one go, and the database can't move an item from one of them to another. So `deleteAccount` (`src/lib/account-deletion.ts`) first takes items off the lists that are going. An item that's also on a list handed to a co-manager moves there with its gifts. When two lists that share an item go to different people, each gets their own copy (`src/lib/split-shared-items.ts`), unless it has a gift: then it stays shared, so nobody buys it twice.
- An owner who hides what's been reserved on any list an item is on doesn't see that item's gifts on any of them (`itemsHiddenFromOwner`) until they're revealed (see "Hiding gifts from a list's owner" in [gifts.md](gifts.md)).

## Who a list is for

- A list's Settings → Details has the name of who it's for (`honoree_names`): "Who it's for" on a wishlist, "Parent names" on a baby registry and "Couple" on a wedding registry (`honoreeLabel` in `src/lib/registry-copy.ts`). Guests read it on the list and in their dialogs and emails, as in "Maya won't see your gift." With none, they read "The list's owner".
- A wishlist the owner keeps for themselves starts with the first word of the name on their account, "Maya" for "Maya Lin" (`namesItsOwner`, `ownersListName`). `insertRegistry` fills it in, and saving it empty puts it back (`honoreeToSave` in `src/lib/actions/registry.ts`). The owner can type their whole name instead. A baby or wedding registry, or a list managed for someone else, stays empty until someone types a name. Lists made before 2026-12-20 weren't filled in.
- It shows as a row that opens a dialog (`WhoItsForRow`, `src/components/who-its-for-row.tsx`), or a sheet in the app, since people rarely change it. When the owner types a word for themselves, such as "me" (`meansSelf`), the dialog says guests read this name and offers their first name, with Go back to keep typing (`SELF_NAME_WORDS`). Co-managers aren't asked: "me" would mean them.
- It's not the name of whoever invites a co-manager. The invite email and page use the sender's own account name (`inviteManagerByEmail`, `loadManagerInvite`), since a list kept for a child would otherwise say the child sent it.

## Setting up a list

- A list's page shows its managers a "Finish setting up" card above the items: add an item, mark something as bought, add how guests pay, share the link. The steps and their tests are in `src/lib/list-setup.ts`, which the phone app shares. The website's card is `src/components/list-setup-card.tsx`, and the app's is `mobile/src/components/list-setup-card.tsx`.
- Each step is worked out from the list by its loader (`setup` in `src/lib/list-page.ts`), so it ticks itself wherever the thing was done. Only Share needs saving: copying or sharing the link sets `settings.setup_shared`, and a gift the owner can see or a linked event counts too. A private list has no Share step.
- The X hides the card for every manager (`settings.setup_dismissed`, saved by `setListSetup`). It also goes once every step is done.
- The card has no step for the browser extension, because its store listing is still private to testers. Add one when it goes public.
- A list with no zip code asks for one in the add and edit item dialogs, and the app's item form, when an item is marked as bought (`TaxZipPrompt`, `askForZip` from the loader). A full zip code is saved to the list (`saveTaxZip`) and adds estimated sales tax to the price. A list that has a zip code with tax turned off isn't asked.
- Marking an item as bought in a dialog adds the tax to a price that's already filled in, and unmarking takes it off. The item card's "…" menu, and the item's long-press card in the app, add it too: they pass `addTax` to `toggleParentPurchased`, which adds the list's tax on the server and returns what it added. Unmarking there passes that back as `removeTax`, which puts the old price back if nobody changed it since. The page or the app remembers what was added only until it reloads. A list with no zip code isn't asked from the menu; the dialogs ask.
