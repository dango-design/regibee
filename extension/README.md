# Regibee browser extension

A Chrome extension that brings the items on an owner's store registries into Regibee, with each item's registry link, so gifts bought through Regibee still count toward the store registry. It also works in Edge, Brave and Arc.

## What it does

- **Reads store registry pages.** When the owner opens their registry on Amazon, Target, Walmart or Pottery Barn Kids, the extension reads the items on that page: name, price, picture, how many are wanted, and the registry link guests should use.
- **Skips what's already on Regibee.** It matches items on the store's product ID inside each link, so an item already on Regibee with a plain link counts as the same item.
- **Marks what's been bought on Amazon.** It reads how many of each item have been bought from the owner's Amazon baby registry, so Regibee's guests see those as taken. See "What's been bought on Amazon" below.
- **Ask first, or automatic.** By default, the toolbar button shows how many new items a registry page has, and the popup lists them with checkboxes. In automatic mode it adds new items on its own and shows a notice with Undo. Automatic mode never re-adds an item the owner already saw, left out, removed or undid.
- **Says when it's signed out.** On a store registry page, a signed-out extension shows a "Regibee isn't connected" notice with a Connect button (`showConnectNotice` in `src/toast.ts`), since nothing else there would say why no items or registry links were saved. Closing it keeps it away until Chrome closes. Once the extension is connected, the page is read again by itself.
- **Brings in an Elfster wishlist.** On a wishlist on elfster.com, the toolbar button lists its items, with the ones that aren't on Regibee yet ticked. Each comes with its name, price, picture, how many are wanted, the owner's note, "most wanted", and the link to the shop's own page, never Elfster's tracking link. An item with no link is still added, and matches on its name. Items the owner marked as received on Elfster are left out. It always asks first: automatic mode is only for store registries, since the page could be someone else's wishlist. See "Elfster" below.
- **Brings in a Babylist registry.** On a registry on babylist.com, the toolbar button lists its items the same way, with the same screen. Each comes with its name, price, picture, how many are wanted, the owner's note, "most wanted", and its link. Gift cards, cash funds, favors, links to other registries and items hidden from guests are left out. It can't be kept in sync, and it never reads what's been bought. See "Babylist" below.
- **Adds one item from any product page.** On a product page at any shop, the popup opens an "Add to Regibee" form filled in from the page: name, price, pictures to choose from, quantity, registry, category, most wanted, open to used with a minimum condition, and a note. "+ New category" makes a category on the registry and picks it, as the site's add-item dialog does (`POST /api/extension/categories`, which shares `src/lib/list-categories.ts` with the site). A name the registry already has picks that category instead of making a second one, and a name typed but not yet added is made when the owner adds the item. "Mark as bought early" ("Mark as already bought" on lists other than baby registries) saves the item as one the owner bought, so guests can cover its cost. On a list with a zip code it adds estimated sales tax to the price, as the site's dialog does (`POST /api/extension/tax`; the zip code stays on the server). It keeps the page's address exactly, so a product opened from a store registry keeps its registry link, and it says so. On a page that doesn't look like a product, the home screen offers "Add this page to Regibee".
- **Saves a gift idea for someone else.** The product form's "Add to" picker lists the owner's registries, then Gift ideas, like one more list. Picking Gift ideas saves the product as a private gift idea instead: who it's for (optional, with the names already used one click away), the name, price, picture and a note. Only the owner can see gift ideas (`POST /api/extension/ideas`). The popup remembers the last choice. Someone with no registry gets the form with only Gift ideas.
- **Reads a pasted store link for the site.** Amazon blocks the server's fetch of its product pages, so pasting an Amazon link into the add or edit item dialog on regibee.com used to fail. Now, at the stores the extension reads (Amazon, Target, Walmart and Pottery Barn Kids, short links like a.co included), the dialog asks the extension first. The extension opens the link in a background tab next to the owner's, reads the product with the same reader as the popup, closes the tab and sends back the name, price, pictures and the page's address. The site saves that address in place of a short link, so the item matches the same product on the owner's store registry. Versions before 0.6.1 don't send it. Only regibee.com pages can ask, through the content script that runs there (`src/content/connect.ts`), and it opens only those stores' links, never a store registry page. A store page opened this way doesn't count as a visit, so automatic mode doesn't import from it. When the extension isn't installed, is older than 0.2.0 or can't read the page, the server fetches the link as before. The site side is `src/lib/fetch-product.ts`.
- **Three ways to open it.** The toolbar button, the **Add to Regibee** item in the right-click menu on any web page, or the shortcut Alt+Shift+R (owners can change it at `chrome://extensions/shortcuts`). Right-clicking a picture shows that picture first in the form. From the right-click menu the form opens even on a page that doesn't look like a product. The menu item opens the toolbar popup with `chrome.action.openPopup`; where that fails (Chrome before 127, some other Chromium browsers) it opens the popup in a small window instead.
- **Add now, registry link later.** A store registry link needs the item to be on the store registry first: Target's `itemLineNum` and Amazon's `coliid` name the item's place on it. So on a plain link at a store where the owner has a registry, the form says to add it to Regibee now, then add it to the store registry on the same page. The next time the owner opens that store registry, the extension matches items on the store's product ID and swaps the registry link in for the plain one. It does this in both modes without asking, since it only makes gifts count, and shows a notice on the page. The list's page on Regibee then shows which links changed, and the owner can put an old one back. The extension leaves that item alone from then on (`src/lib/link-swaps.ts`). It never replaces a registry link that's already there. An item saved with the link to the store's whole registry page has no product ID, so it's matched by name instead, and only when one item on the store registry fits it (`planRegistryPageSwaps` in `src/lib/retailers.ts`). Opening a product from the store registry and clicking the button does the same for that one item ("Use this registry link").
- **Reminds the owner.** The home screen and the registry's dashboard say how many items still have plain links at stores where the owner has a registry. The dashboard notice has "Don't remind me", saved per item in `settings.hidden_plain_link_items`.

The product form reads the page only after the owner clicks the toolbar button, uses the right-click menu item or presses the shortcut, using Chrome's `activeTab`, `scripting` and `contextMenus` permissions. None of them adds an install warning, and the extension still can't see other pages. Reading a pasted store link needs no new permission: the extension could already read those stores' pages to import registries. The reader is `src/product-reader.ts`. It uses the page's structured product data where there is some, and reads Amazon's, Target's and Walmart's product blocks for the price and pictures they leave out. On real pages it read the name, price and every product picture from an Amazon page opened from a registry (keeping `colid` and `coliid`), a Target page and a Walmart page.

Amazon has a second product page layout at `/clp/<ASIN>`, where Google Shopping links. It has no `#productTitle`, and its first heading is the Alexa panel's "Chat history", so the reader reads its `#scans-hero-faceout` block instead. It saves that page as the product's `/dp/<ASIN>` link, the only time it changes the address: a `/clp/` link is never a registry link, and its query string is Google's tracking. Picking another size there changes the product ID in the address, and the reader takes the chosen one.

## How it signs in

The extension never sees a password. Its first run opens `/extension/connect` on regibee.com. When the owner clicks Connect there, the server creates a separate Supabase session just for the extension, and the page hands it to the extension's content script. Requests then carry that session's access token and run under the same access rules (RLS) as the website. Disconnecting ends only the extension's session, not the website's.

The server side is in `src/app/api/extension/*`, `src/lib/extension-server.ts` and `src/app/extension/connect`. `PATCH /api/extension/items` swaps registry links in for plain ones. Code shared with the extension is in `src/lib/extension.ts` and `src/lib/retailers.ts`.

## Build and load it

People install the extension from the Chrome Web Store, which keeps it up to date for them (see "Publishing"). Building and loading it yourself is for working on it.

```bash
npm run extension:build
```

That builds `extension/dist` for https://www.regibee.com. To work against a local dev server (`npm run dev`) instead:

```bash
npm run extension:dev
```

This builds for http://localhost:3000 and rebuilds on changes. A local dev server uses the production database, so items you import locally are real.

To load it in Chrome: open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and choose `extension/dist`. After a rebuild, click the reload button on the extension's card.

The API routes and the Connect page have to be deployed before a build for regibee.com can connect.

## Tests

```bash
npm run test:extension
```

This builds `extension/dist`, and `extension/dist-granted`, a copy allowed to read Elfster from the start (`build.mjs --grant-elfster`, for the background sync's tests: Playwright can't answer Chrome's permission prompt). Never publish that copy. Then it runs the extension in Playwright's Chromium, headless, on saved copies of real store pages and one made-up product page. The first time, install that Chromium with `npx playwright install chromium`. The tests are in `extension/test/`.

- **Registry pages.** The reader finds every item the page links with a registry link, and each item's link, name, price, picture and quantity match what was recorded from that page. The toolbar button counts the items that aren't on Regibee yet.
- **Product pages.** The product reader reads the name, price and pictures, and sends the address exactly. The site takes known tracking off when it saves it (`src/lib/clean-link.ts`), but never touches a registry link, so a page opened from a store registry keeps its registry link. The popup's "Add to Regibee" form shows what it read.
- **Elfster.** `elfster.spec.ts` reads a made-up wishlist from made-up answers in the shape of Elfster's API, and adds the picked items from the popup. `elfster-background.spec.ts` syncs it in the background for a list's page: it checks that the published manifest asks for Elfster only as an optional permission, that without that access or without a sign-in to Elfster nothing is read or sent, and that the page only learns whether it synced. Both run on any computer.
- **What's been bought on Amazon.** `amazon-purchases.spec.ts` reads a made-up registry on the owner's visit and for a list's page, and checks that nothing is sent when Amazon answers with something else. It runs on any computer.
- **Babylist.** `babylist.spec.ts` reads a made-up registry from made-up answers in the shape of Babylist's API, checks that the published manifest has no access to babylist.com, and adds the picked items from the popup. It runs on any computer.
- **Gift ideas.** `gift-idea.spec.ts` saves a product as a gift idea from the popup, with and without a registry. It uses a small made-up product page, not a saved one, so it runs on any computer.
- **Bought by the owner.** `bought.spec.ts` marks a product as bought from the popup and checks the sales tax added to its price. It uses a made-up product page too.
- **Reading a link for the website.** `read-link.spec.ts` asks the extension to read a store link the way a Regibee page does. It checks that two Regibee tabs asking at once are both read, one after the other, and that a read whose tab closed while it waited opens nothing. It uses made-up pages too.

The tests never reach a store or Regibee. Each saved page is served at the address it was saved from, so the content scripts run on it as they do on the real site. No host name resolves, and every other request is refused. Calls to Regibee's API get made-up answers, so nothing touches the database.

### The saved pages

The pages hold the owner's real registries, so they stay on your computer, in `~/.regibee/extension-test-pages`, and never go in the repo. `REGIBEE_TEST_PAGES` points the tests at another folder. Without pages, the tests skip, which is why GitHub Actions doesn't run them. What the tests recorded from each page is in `expected/` in the same folder, and the files from failed tests are in `test-results/`. Both hold registry items too.

The first set, saved on November 8, 2026: the Amazon "Your registry" page (30 items) and a Walmart registry page (23 items), an Amazon and a Walmart product page opened from those registries, and a Target product page.

To save a page, or save it again after a store changes it:

1. Open it in Chrome, signed in if it needs that.
2. Open DevTools, paste all of [`test/save-page.js`](test/save-page.js) into the Console and press Enter. It downloads `<store>-<registry|product>.html`, named after the store and the kind of page.
3. Move the file to the pages folder, replacing the old one.
4. Run `npm run test:extension`. For a new page, the first run records what the extension reads from it in `expected/` and fails once, saying so. Check that file against the live page. For a page saved again, a failure shows what the extension now reads differently. When the differences are only the store's own changes, such as new prices or items, record them with `npm run test:extension -- --update-snapshots`.

## Stores

Everything store-specific is in `src/lib/retailers.ts`: link rules, product IDs, which pages list the owner's items (`registryPage`), and whether someone has checked that the extension can read them (`verified`). The manifest's site access comes from the same list, so a store added there is picked up on the next build.

| Store | Reads | Checked on a real registry |
| --- | --- | --- |
| Amazon | The owner's "Your registry" page | Yes: all 29 items, with links, names and pictures; prices for all but unavailable items |
| Walmart | The registry page | Yes: all 23 items; prices for all but out-of-stock items |
| Target | The owner's view, `gift-registry/my-registry` | Partly. On November 29, 2026 the reader found 23 of 24 items on a real owner view, with links, names, prices and pictures. The 24th was discontinued. Not yet checked through the installed extension. The guest view has no item links, so the popup asks for the owner's view |
| Pottery Barn Kids | The registry page, `registry/<id>/registry-list.html` | Yes: on November 30, 2026 the reader, run on a real 3-item registry page, read every item's link, name, price, picture and how many were asked for. Each item's link has its price on the end of its label, which the reader takes off. There's no saved copy of the page for the tests yet |
| Babylist | Not as a store | Read through its API instead. See "Babylist" below |

The reader (`src/reader.ts`) works the same way for every store: it finds the registry item links by the store's rules, then reads each item from the smallest part of the page around its links that holds no other item. It doesn't depend on a store's class names, but a redesign can still break it.

Target's owner view is the exception. It has no item links: each item is a card with the class `registryItem <item id>`, and a button that holds the plain product path. Target makes the registry link only when the owner opens an item. So the reader finds those cards by their class and builds the same link Target does, from the product path, the page's `registryId` and the item id as `itemLineNum` (`targetRegistryItemLink` in `src/lib/retailers.ts`). If Target renames that class, Target reading breaks. When it finds nothing, the popup says so and points to the copy-link steps.

## What's been bought on Amazon

Someone who buys straight from the owner's Amazon registry doesn't tell Regibee, so another guest could buy the same thing. Amazon's guest page (`/baby-reg/<id>`) shows "1 of 2 Purchased" on every item, to anyone with the link. The reader (`src/amazon-purchases-reader.ts`) asks for that page, takes the `gridViewParam` state from it, and asks `/baby-reg/visitor-view-load-more-items` for every item, a page at a time, the way Amazon's page does with its filters cleared. It reads each card's `itemid`, `asin` and count, and nothing about who bought it.

- It runs when the owner opens "Your registry" on Amazon, and when they open a list with items from that registry on Regibee (`StorePurchaseSync`, `src/components/store-purchase-sync.tsx`). For the list, the background worker opens Amazon's robots.txt in a background tab, runs the reader there and closes the tab. Either way it reads each registry at most once an hour. After a read that finds nothing, it waits a day.
- `POST /api/extension/purchases` saves the counts in `store_bought_counts` (`src/lib/store-purchases-server.ts`). An item matches only when its own link is from that registry, by `coliid`, then by product. An item that's gone from the Amazon registry keeps its last count.
- The popup, the notice on Amazon and the API's answers never say what's been bought: the owner may hide gifts from themselves.
- Only baby registries. Amazon's wedding registries and lists have the same kind of item links, but other pages.
- Checked on 2026-12-27 against two saved copies of one real registry's guest page, one with the items still needed and one with the purchased ones: every item had its count. Not checked yet: the requests for more items on the live site, and how the page looks to the registry's own owner. If either differs, the reader sends nothing, and Regibee works as it did before.

## Elfster

Elfster's wishlist page (`/profile/<user id>/wish-lists/<wishlist id>`) shows each wish's name, price and picture, but the page has no link to the shop. Elfster's own API has it, so the reader (`src/elfster-reader.ts`) asks the API the page uses, from the page, as whoever is signed in there:

- `GET /v1/wishlists/<id>` for the wishlist's name.
- `GET /v1/wishlists/<id>/wishes?limit=100&offset=0` for the wishes, a page at a time.

Checked on a real wishlist of 26 wishes on 2026-11-25. Each wish has `sourceUrl`, the shop's page, and `url`, Elfster's tracking link to it. The reader uses only `sourceUrl`. It also reads `wishId`, `title`, `description`, `imageUrl` (skipped when `imageUrlIsDefault`), `quantity`, `price.amount` (only when `price.currency` is USD or missing, since Regibee's prices are in dollars), `isMostWanted`, `quantityReceived` and `quantityPurchased`.

### Keeping a list in sync

Some people keep their Elfster wishlist because their family uses Elfster. A gift bought on one site doesn't show on the other, so two people can buy the same thing. A Regibee list can be kept in sync with the owner's Elfster wishlist:

- The import screen has "Keep in sync with Elfster", ticked. When everything is already on the list, it's a button instead. Either one calls `POST /api/extension/import/sync` with every wish, received ones included.
- From then on, each time the owner opens the extension on that wishlist, `POST /api/extension/import/check` says the list is synced (`synced: true`), and the popup syncs again. That sync sends `background: true`, so it doesn't start syncing again if someone stopped it on Regibee in the meantime. Only "Keep in sync with Elfster" starts a sync. Versions before December 2026 leave `background` out here, so with those a stop in the moment between the check and the sync can still be undone.
- It can also sync without the owner opening Elfster. See "Syncing in the background" below.
- The server matches each wish to an item, by the wish it matched before, then by link, then by name (`planWishlistSync` in `src/lib/wishlist-import.ts`). It saves how many of each have been bought or received on Elfster (`given`) in `elfster_wishes`. The guest list page and the list preview on an event's invitation count those as taken for people who don't manage the list, and `reserve_registry_item` refuses them (`20261128070237_elfster_sync.sql`).
- Each sync also adds the wishes the list hasn't seen before, as items (`planNewWishes` in `src/lib/wishlist-import.ts`, `syncWishlist` in `src/lib/elfster-sync-server.ts`). The server remembers every wish a list has seen in `elfster_seen_wishes` (`20261207044350_elfster_new_wishes.sql`), so it never adds a wish the owner left unticked at import, or one whose item they deleted or took off the list. The first sync of a list only records the wishes as seen, since the owner just picked from them, and so did the first sync of each list synced before this. It skips wishes marked as received on Elfster and wishes whose link or name is already on the list, and adds at most 200 at a time. The items are added with the manager's own session, with a guessed category, the same as an import. The popup says what was added. On the list's page, a background sync reloads the items, since the extension only tells the page whether it synced. This works with every extension version that syncs: they already send every wish.
- A wish taken off Elfster stays on Regibee: deleting its item would delete guests' gifts on it. The popup lists those items. A wish renamed or repriced on Elfster doesn't change its item either.
- Gifts given on Regibee don't go back to Elfster.
- Elfster never shows an owner what's been bought for them, so Regibee doesn't either. `given` goes only to the sync route, never to the check or import routes, and the sync answers only with the items it added and the items whose wish left the wishlist. The popup never shows it. The list's managers never see it on any page, and the tables have no access rules for any API role.
- "Stop syncing" on the popup calls `POST /api/extension/import/stop`, which forgets the wishes, so guests can choose those items again. It also forgets which wishes the list has seen, so syncing again starts from the owner's picks then.
- The list's manage page on Regibee says when it last synced, and any of its managers can stop it there too (`ElfsterSync`, `src/components/elfster-sync.tsx`). That stops every Elfster wishlist the list is synced with (`stopElfsterSync`, `src/lib/actions/elfster-sync.ts`). Syncing can only be turned on from the popup.
- Checked on a test wishlist on 2026-11-28: after a second account marked a wish as bought, Elfster's API sent `quantityPurchased: 1` for it to the owner's own session, while Elfster's page showed the owner nothing. So a sync from the owner's session carries over what family members bought.

The extension has no access to elfster.com in its manifest's `host_permissions`, on purpose: a new site there would make Chrome turn the extension off for everyone until they accept the new permission. The popup runs the reader with `activeTab`, the same way it reads a product page, so it works only after the owner clicks the button on that tab.

### Syncing in the background

Between the owner's visits to the wishlist, a gift bought on Elfster wouldn't reach Regibee, and a guest could buy the same thing. So the extension can also sync while the owner has the list open on Regibee, the way it checks prices (see "Checking prices" in [.claude/rules/products.md](../.claude/rules/products.md)):

- elfster.com is in the manifest's `optional_host_permissions` (`ELFSTER_ORIGINS` in `src/lib/wishlist-import.ts`). An optional site adds no install warning and doesn't turn the extension off on update. The extension can't read Elfster on its own until the owner allows it.
- On a synced wishlist, the popup shows "Sync in the background" until the owner allows it. The button calls `chrome.permissions.request`, and Chrome asks the owner. It's a button of its own, shown after the sync is set up, not part of the "Keep in sync" click, because Chrome's prompt can close the popup and cut short an import under way.
- The list's manage page loads the ids of the wishlists due for a sync (`elfsterSyncsDue` in `src/lib/elfster-sync-server.ts`): the ones the signed-in manager last synced from the popup, so their Elfster account can read them, and that haven't synced for an hour. Only ids, never what's been given. The support team's page never gets them.
- `ElfsterSync` (`src/components/elfster-sync.tsx`) waits 3 seconds, asks the extension whether it can sync (`can-sync-elfster`), and if so asks it to (`sync-elfster`), showing "Syncing with Elfster…" meanwhile. The messages go through the connect content script, like the product reads (`src/lib/elfster-sync-client.ts`).
- The background worker can sync when it's connected, allowed to read Elfster, and hasn't tried that list and wishlist in the last hour (`elfsterTries` in storage). It opens `ELFSTER_SYNC_PAGE`, Elfster's small robots.txt, in a background tab next to the list's tab, runs the reader there with the wishlist's id, and closes the tab. The reader asks Elfster's API from that page as whoever is signed in to Elfster, the same as on the wishlist's own page. It takes its turn with the product reads, so only one tab opens at a time.
- It sends every wish to `POST /api/extension/import/sync` with `background: true`. With that, the route syncs only a list that's already kept in sync with the wishlist, so a sync someone stopped stays stopped, even when they stop it while this one is running (`syncWishlist` in `src/lib/elfster-sync-server.ts`).
- It fails quietly: no access to Elfster, not signed in to Elfster, Elfster refusing or answering with no wishes, or Regibee refusing. The page learns only whether it synced, never what the wishlist holds. The owner's click on the wishlist still syncs as before.
- Not checked on the real Elfster yet: reading from robots.txt instead of the wishlist's page. Both are on www.elfster.com, so the browser sends the same cookies to the API. If Elfster's API turns out to need something only its own pages set up, the background sync fails quietly and the popup's sync still works.

The server side is `POST /api/extension/import/check`, `POST /api/extension/import`, and for syncing, `POST /api/extension/import/sync` and `/import/stop`. The checks are in `src/lib/wishlist-import.ts`. If Elfster changes its API, the popup says it couldn't read the wishlist, and the reader and its test need the new shape.

## Babylist

Babylist is a registry that holds things from any shop, so the extension brings it in the way it brings in an Elfster wishlist, not the way it reads a store registry. The popup's import screen, the server routes (`/api/extension/import/check` and `/api/extension/import`) and the checks in `src/lib/wishlist-import.ts` are the same.

A registry's page is `www.babylist.com/list/<slug>` for its owners and `my.babylist.com/<slug>` for guests (`babylistListSlug` in `src/lib/wishlist-import.ts`). The page's HTML has no items: it loads them from Babylist's own API after it opens. So the reader (`src/babylist-reader.ts`) asks the same API, from the page, as whoever is signed in there:

- `GET /api/v3/registries/<slug>` for the registry's id and name.
- `GET /api/v3/registries/<id>/reg_items?limit=50&offset=<n>` for its items, 50 at a time, up to 20 pages. The answer is `{ reg_items: { <item id>: {…} } }`.

Checked on a real registry on 2026-11-30, signed in as one of its owners: the reader read every product on it, each with a price and a picture, and left out the rest.

- It reads only items whose `item_type` is `product`, and skips items marked `private`. It reads `title`, `url`, `price`, `img_url`, `quantity`, `description` (the owner's note), `is_favorite` ("most wanted") and `id`.
- `url` is Babylist's own product page (`/gp/<slug>/<id>/<id>`) for things Babylist sells, and the shop's own page for things added from another site. The `offers` and `primary_offer_url` fields hold tracking links to other shops, which the reader never uses.
- A gift bought through a `/gp/` link may not be marked on the Babylist registry: Babylist marks a gift when a guest buys or reserves it from the registry's page, and its API gives no link that opens one item there. Not checked with a real purchase. If the owner links their Babylist registry on Regibee's settings, those items count toward Babylist on the Store perks tab.
- Babylist's page doesn't show owners what's been bought for them, but its API sends `quantity_purchased`. The reader never reads it, and imports how many the owner wants (`quantity`), not how many are left.

The extension has no access to babylist.com in its manifest, not even as an optional permission. The popup runs the reader with `activeTab`, like the Elfster reader and the product reader, so it works only after the owner clicks the button on that tab, and nothing reads Babylist in the background. A Babylist registry can't be kept in sync yet.

## Publishing

The extension has one listing on the Chrome Web Store. It's private while people test it, so only testers can install it, and it goes public later. Chrome updates every installed copy by itself. On a Mac or Windows PC, the store is the only way an extension updates itself. A copy loaded with Load unpacked never does.

### How a change reaches people

1. A merge to main that changes the extension runs `.github/workflows/extension-publish.yml`. It builds the extension for regibee.com, uploads it with `extension/publish.mjs` and sends it for review.
2. Google reviews every version, private ones too. Most reviews take a few days, and some take a few weeks. Reading store pages may make them slower.
3. When the review passes, the store publishes the new version, and Chrome installs it within a few hours. A tester who wants it sooner can open `chrome://extensions`, turn on Developer mode and click **Update**.

Only one version can wait for review. If a merge lands while an older version is still waiting, the workflow cancels the older one and sends the new one. The review starts over, so merges that keep landing before a review finishes keep putting the update off.

Versions the workflow sends publish as soon as they pass review. A version submitted by hand in the developer dashboard can be set to wait instead. After it passes review, the dashboard shows it as "Ready to publish", and the store refuses any new upload until someone clicks **Publish**. The workflow then fails and says so. Publish that version in the dashboard, then click **Run workflow** to send the newer one.

The listing's text and the Privacy answers are part of the same draft as the package. Edits saved in the dashboard with **Save draft** go in for review with the next version the workflow sends, in the same review. While a version waits for review, the dashboard locks those pages. So save listing changes as a draft before a merge that changes the extension, or wait until the review finishes. The listing's summary, the line under its name, is the manifest's `description` in `src/manifest.ts`, so it changes only with a new version.

Merges that change only `extension/test/`, `extension/store-listing/` or this README don't publish anything. A change to one of the site files the extension is built from does: `src/lib/extension.ts`, `clean-link.ts`, `gtin.ts`, `item-categories.ts`, `item-match.ts`, `retailers.ts`, `store-item-name.ts`, `store-purchases.ts` and `wishlist-import.ts`. When the extension starts importing another site file, add it to the workflow's `paths`.

### Versions

A build from main has four parts in its version: `EXTENSION_VERSION` from `src/manifest.ts`, then the workflow's run number, such as `0.2.0.57`. The popup's bottom bar and `chrome://extensions` show it with the pull request it came from, such as `0.2.0.57 (#212)`. Local builds show only `EXTENSION_VERSION`. Change `EXTENSION_VERSION` when the extension does something new.

The store only takes a higher version than the last one uploaded. To try a failed publish again, click **Run workflow** on the workflow's page in the Actions tab. **Re-run** keeps the same run number, so the store refuses it.

### The website changes first

The website goes live minutes after a merge. The extension reaches people days later, and some keep an older version longer. So:

- `/api/extension/*` and the Connect page must keep working with the version people have now. Add fields instead of renaming or removing them. Remove old behavior only once the store has had the new version for a while.
- When the site needs something only a newer extension can do, check the `features` the extension reports (`src/lib/extension.ts`), as `src/lib/fetch-product.ts` does, and fall back when it isn't there.

### Setting it up

This is done once, by a person, in Google's dashboards.

1. **Developer account.** Sign in to the [Chrome Web Store developer dashboard](https://chrome.google.com/webstore/devconsole) with the Google account that should own the extension. It needs 2-step verification and a one-time $5 registration fee.
2. **The listing.** Run `npm run extension:build`, zip what's inside `extension/dist` (not the folder itself) and upload it as a new item. The API can't create an item, so this first upload is by hand. Then fill in the Store listing, Privacy, Distribution and Test instructions tabs. [`store-listing/README.md`](store-listing/README.md) has the text for each field and the images to upload. The Privacy tab's answers must match the "The browser extension" section of the privacy policy, at https://www.regibee.com/privacy. When what the extension reads or keeps changes, update both.

   Then submit it for review.
3. **A service account, so GitHub can publish.** In the [Google Cloud console](https://console.cloud.google.com), make a project and turn on the Chrome Web Store API. Create a service account in it, with no roles, and make a JSON key for it. Add the service account's email in the developer dashboard's account settings. An account can have only one.
4. **GitHub secrets.** Under the repo's Settings › Secrets and variables › Actions, add:
   - `CWS_SERVICE_ACCOUNT_KEY`: the whole JSON key file. Delete the file afterwards, and never commit it.
   - `CWS_PUBLISHER_ID`: the publisher ID, under Publisher › Settings in the developer dashboard.
   - `CWS_ITEM_ID`: the extension's 32-letter ID, on the item's Package tab.

   Until all three are set, the workflow warns and publishes nothing. Add them once the first version has passed review. Otherwise the next merge that changes the extension cancels that review and starts a new one.

### Adding testers

A private listing can only be installed by Google accounts you name. Anyone else who opens its link gets a page saying it doesn't exist. Either:

- Add testers' emails as trusted testers in the developer dashboard's account settings. The list covers every item the account publishes.
- Or add a Google Group you manage on the listing's Distribution page, and add testers to the group.

Send testers the listing's link. They open it in Chrome signed in with that Google account and click **Add to Chrome**. Brave and Arc install from the store too. Edge first asks to allow extensions from other stores. Testers also need a Regibee account to connect.

### Going public

- Check the Target owner view and a Pottery Barn Kids registry page, then mark them `verified`.
- Change Distribution to **Public** in the developer dashboard and publish that change there. The API can't publish a new visibility until it has been published once by hand.
- From then on, each merge reaches everyone, testers included. If testers should get changes before everyone else, add a second, private listing for them and point the workflow at it. Google requires its name to end in "BETA" and its description to say it's for testing.

A Safari version needs an Apple developer account and an Xcode wrapper.
