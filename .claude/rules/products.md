---
paths:
  - "src/lib/checklist-*"
  - "src/lib/gift-art*"
  - "src/lib/gtin*"
  - "src/lib/item-match*"
  - "src/lib/clean-link*"
  - "src/lib/item-source*"
  - "src/lib/product-page*"
  - "src/lib/item-categories*"
  - "src/lib/item-details*"
  - "src/lib/link-swaps*"
  - "src/lib/new-item-categories-server.ts"
  - "src/lib/list-categories*"
  - "src/lib/store-item-name*"
  - "src/lib/fetch-product.ts"
  - "src/lib/retailers*"
  - "src/lib/actions/categories.ts"
  - "src/lib/actions/item-details.ts"
  - "src/lib/actions/saved.ts"
  - "src/lib/actions/same-item.ts"
  - "src/lib/actions/scrape.ts"
  - "src/lib/actions/registry.ts"
  - "src/components/checklist-*"
  - "src/components/item-image*"
  - "src/components/gift-art-*"
  - "src/components/missing-details-*"
  - "src/components/detail-review*"
  - "src/components/link-review*"
  - "src/components/price-check*"
  - "src/components/add-item-dialog*"
  - "src/components/edit-item-dialog*"
  - "src/components/category-*"
  - "src/components/sort-into-categories-*"
  - "src/app/*/dashboard/registry/*/checklist/**"
  - "src/app/api/extension/product/**"
  - "src/app/api/extension/items/**"
  - "extension/src/product-reader.ts"
  - "extension/src/background.ts"
  - "mobile/src/app/registry/*/checklist*"
  - "mobile/src/app/item/**"
  - "mobile/src/components/item-*"
  - "mobile/src/components/gift-art-*"
  - "mobile/src/components/product-reader*"
  - "e2e/fill-in-details*"
  - "e2e/add-items*"
---

# Items and product details

## Baby checklist

- A baby registry has a checklist of what most new parents need (`src/lib/checklist-data.ts`). The website's page is `src/components/checklist-manager.tsx`, loaded by `src/lib/checklist-page.ts`. The phone app's screen is `mobile/src/app/registry/[id]/checklist.tsx`.
- Each item or gift fund counts for at most one entry. `checklist_entry` on `registry_items` and `cash_funds` saves the owner's choice: an entry's key, `none`, or null to match by its name. The rules and their tests are in `src/lib/checklist-matching.ts`, which the app shares.
- Never change an entry's `key`: saved choices point at it. To rename an entry, change its `name` and add the old one to `formerNames`. Add the words stores use for it to `aliases`.
- Adding from the checklist asks whether the owner has a specific one in mind. Yes opens the add item dialog with a link field. No adds the entry with no product, and guests choose one. Neither marks it Most wanted.
- Entries where people compare brands, such as car seats and strollers, have picks instead of that question: a few points on what to think about, and two or three popular products (`src/lib/checklist-picks.ts`). Adding a pick opens the add item dialog with its link, which reads the page as if the owner had pasted it. The website's dialog is `src/components/checklist-picks-dialog.tsx`, and the app's screen is `mobile/src/app/registry/[id]/checklist-picks.tsx`.
- Products change, sell out and get recalled. Check every pick's link, price and recalls (CPSC, and NHTSA for car seats) again when `PICKS_CHECKED` is more than three months old. A weekly job looks in between (see "Checking the picks"). Pick links carry no query string: no affiliate tags until that's decided, with a privacy policy change.

## Checking the picks

- The **Checklist picks** workflow (`.github/workflows/checklist-picks.yml`) runs `scripts/checklist-picks/check.mts` on Monday mornings. It opens each pick's link, and compares the picks with CPSC's and NHTSA's recalls since the month in `PICKS_CHECKED`. It never changes a pick.
- What it finds goes in one GitHub issue labelled "checklist picks", which it updates each week and closes when nothing is left. Someone then changes the pick, or decides it's fine.
- Closing the issue by hand means its recalls have been looked at, so they don't come back. A dead link comes back after 30 days if it's still dead.
- Some stores ask a script to prove it's a person. The issue lists those picks as not read, and someone opens them by hand. A store that blocks one week's check doesn't clear what an earlier week found.
- To run it here without touching GitHub: `node scripts/checklist-picks/check.mts`. It prints what it would report. The rules and their tests are in `scripts/checklist-picks/report.mts`.
- After checking the picks by hand, change `PICKS_CHECKED`. The job then looks only at recalls from that month on.

## Pictures for items without a photo

- An item with no photo shows a small drawing that fits it, such as a mug, a crib or a book, on the website and in the phone app. The drawings, their words and the rules are in `src/lib/gift-art.ts`, which the app shares, with tests in `src/lib/gift-art.test.ts`.
- The owner can pick a drawing: "Change" beside the picture in the add item dialog, "Choose a picture" in the edit dialog's photo menu, and a tap on the picture in the app's item editor. The pick is saved in `registry_items.gift_art` (`20261211095846_item_gift_art.sql`). Null means no pick.
- Without a pick, the drawing is guessed each time it's shown (`giftArtFor`): from the item's name first, then its category, then a present. A longer phrase beats a single word, as in category guessing, so "baby monitor" beats "monitor". To make a guess better, add words to a drawing's `words`.
- The website draws each picture in the page as SVG, with CSS variables for its colors, so dark mode changes them (`GiftArt` in `src/components/item-image.tsx`). The app gets the same SVG with real colors and shows it with expo-image (`mobile/src/components/item-image.tsx`).
- A drawing can be taken out of `gift-art.ts` without changing saved rows: a key it doesn't know is guessed again.
- Pages that pass `gift_art` through: the list's page, the guest page, Saved and the edit dialog, on the website and in the app. Group gifts, gifts given, gift ideas and Home guess from the name only.

## Barcode numbers

- Items and gift ideas have a `gtin` column: the product's barcode number (its UPC or EAN), saved as 14 digits. The same number at two stores means the same product, so adding one that's already on the list gives a warning (see "Already on the list").
- The product readers fill it in when the page has one: `src/lib/product-page.ts` on the server, and `extension/src/product-reader.ts` in the extension and the phone app. The rules and their tests are in `src/lib/gtin.ts`. The extension's reader can't import, so it has its own copy: change both.
- A barcode belongs to the link it was read from. The dialogs send it only with that link, and the server actions clear a saved one when the link changes without a new one (`gtinChange`). Swapping a store link for its registry link keeps it, since that's the same product.

## Tracking in links

- A link loses known tracking when it's saved: ad and newsletter names such as `utm_…`, `fbclid` and `gclid` on any store, and Amazon's search and page names such as `dib`, `qid` and `ref` on its product pages. The names and their tests are in `src/lib/clean-link.ts`, which the app and the extension share. The server does it wherever an item, a suggestion or a gift idea is saved (`linkToSave`, `cleanProductLink`), so older app builds and extensions get it too. A new place that saves a product link does the same.
- A store registry's link is never touched. Sizes, colors, sellers, affiliate tags and any name we don't know stay too. Add a name only when it's certain that it's tracking.
- Links saved before 2026-12-27 weren't changed, and editing something else on their item leaves them alone.
- `itemMatchKey` leaves the tracking out, so a link matches the same item saved with or without it. The extension's check routes also answer with the key older extensions work out (`withExactKeys`).

## Already on the list

- Adding a product that's already on the list says so and names the item it matches (`sameItemMessage`). It's only a warning. The owner can still add it.
- Two items match when their barcodes are the same, or when their links open the same product at the same store. Names are never compared, since two products can share one. The rules and their tests are in `src/lib/item-match.ts`, which the app and the extension share.
- The add item dialog asks the server (`src/lib/actions/same-item.ts`) once the link has been read, and again when another list is chosen. The app compares with the list it has already loaded. The extension asks `/api/extension/items/check`, which takes the product's `gtin`.
- It checks every item on the list, those placed from the owner's other lists too. It never says what's been given.
- Showing other stores' prices for the same barcode needs a price service or an affiliate account, so it isn't built.

## Guessing categories

- Adding an item guesses its category on the website, in the extension and in the phone app, from its name and the store's own category (the page's breadcrumbs). The rules and their tests are in `src/lib/item-categories.ts`.
- The guess prefers a category the list already has. When none fits, it names a broad one, such as "Food & Drink", which shows as chosen and marked new. It's added to the list only when the item is saved, so a closed dialog leaves no empty category.
- Adding or moving an item to another list (`addItemsToList` and `moveItemToList` in `src/lib/actions/saved.ts`, from the edit item dialog, the Saved tab and the app) puts it in a category there. A category with the same name as its old one comes first, then the guess (`categoryOnNewList`). A guessed new category is added to that list. If nothing fits, it goes under Other.
- A new category is typed where the others are listed, so people can see what they're adding to: in the field's own dropdown on the website (`CategoryField`), and in the Category sheet in the app (`add` on `ChoiceSheet`), which stays open until it's made.
- "Sort into categories", next to a list's Other heading on the website and in the app, does the same for the items that have none (`src/lib/actions/categories.ts`), with an Undo.
- The product readers fill in `storeCategory`: `src/lib/product-page.ts` on the server, and `extension/src/product-reader.ts` in the extension and the app. The extension's reader can't import, so it has its own copy of `storeCategoryPath`: change both. Nothing saves the store's category.

## Filling in details later

- Some stores, Amazon above all, block Regibee's server. An item added without the extension, such as from an iPad, then keeps its link and a name guessed from it, with no photo or price.
- On a computer with the extension, the list's page offers to fill those in (`MissingDetailsNotice`). The extension reads each link in a background tab, and `saveReadDetails` (`src/lib/actions/item-details.ts`) saves what it found.
- The rules are in `src/lib/item-details.ts`: a read replaces the name and price when the store's are different, fills in a photo only when there's none, and never changes the price of an item the owner marked as bought.
- A read of a short link (a.co, amzn.to) also saves the product page it opened in its place (`fullLinkForShortLink` in `src/lib/retailers.ts`). So do the add and edit item dialogs and the gift idea dialog. The extension matches items to the owner's store registry by the product ID in the link, and a short link has none. It's the same product, so the review doesn't show it. The first read of a short link doesn't wait for the weekly price check, and short links that are due go before the other checks (`checkOrder`).
- Until then, the short link counts as a plain one: the plain link notice lists it (`plainLinksByStore`), and the item dialogs warn about it. The extension's own count leaves it out, since opening the store's registry can't swap it yet.
- `item_detail_reads` keeps each item's last read and the value before each change, so `DetailReview` can show the new and old values and switch back. Only the server reads it, with the service-role client. An item is offered again only when its link changes.

## Checking prices

- On a computer with the extension, a list's page checks a few prices each time a manager opens it (`PriceCheck`, `src/components/price-check.tsx`). A few seconds after the page opens, the extension reads up to 9 items' links (`PRICE_CHECKS_PER_VISIT`) in background tabs, one at a time. A line on the page says so while it reads, with a Stop button.
- Three failed reads in a row end the visit's checks (`PRICE_CHECK_FAILURES_IN_A_ROW`), since the store is probably showing a robot check. A failed read isn't saved on the server, so the item stays due. The browser remembers it for a week (`src/lib/failed-price-checks.ts`) and tries it after the others until then (`checksForVisit`), so links that never work can't use up every visit. The page gets every due item, since only the browser knows which failed.
- The rules and their tests are in `src/lib/item-details.ts` (`priceCheckDue`). An item is checked when its price hasn't been checked for 7 days: since its last read of the same link, or since it was added. The most important go first (`checkOrder`): short links, then by days since the last check times a weight. The weight goes from 1 for a cheap item to 3 at $200 or more, plus 1 when the last check found a new price. It stops at 4, so a cheap item still gets its turn. Items the owner bought, items every one of which has been given, items missing a photo or price (the fill-in notice handles those) and items waiting for review are skipped.
- A check changes only the price, never the name or photo (`savePriceCheck`). It also replaces a short link, as above. The new price shows to guests straight away, and `DetailReview` shows it with the old one, headed "New prices".
- If the owner switches back to their own price, checks go on. A later check that finds the price they turned down changes nothing (`turnedDownBefore`). One that finds a different price offers it.
- Each replaced price on the review has "Don't check this price again" (`setPriceChecks`), on the website and in the app. It saves the item's link in `item_detail_reads.price_checks_off_url`, and checks stay off while the item has that link.
- The item's edit dialog shows the same setting as "Check the store's price weekly", on the website and in the app, so checks can be turned back on or off later. It shows once the extension has read the item's current link, or while checks are off (`priceCheckSetting`, sent as `priceChecks` on each item), and not for a bought item or while the link is being changed.
- Names change only on the one fill-in read of each link, never on a price check. So the review has no such box for names.
- Each check saves its time in `item_detail_reads`, even when the price was the same.
- The phone app has no extension, so it doesn't check prices. It shows the review and the checkbox.

## Swapped store links

- When a manager opens their registry at a store, the extension swaps the plain links of items already on Regibee for their registry links, without asking (`PATCH /api/extension/items`). `item_link_swaps` keeps each item's last swap, with the link before and after (`20261214064705_item_link_swaps.sql`). Only the server reads it, with the service-role client. The rules and their tests are in `src/lib/link-swaps.ts`.
- The list's page shows the swaps nobody has reviewed (`LinkReview`), on the website and on the app's "Items to check" screen. "Switch back" puts the old link back, and "Looks good" hides the notice. Home doesn't mention them, since there's nothing to do.
- An old link that was put back stays. `/api/extension/items/check` leaves that item out of `plain` when the request comes from a store's registry page, so the extension doesn't swap it again. The plain link notice and the extension's count of plain links leave it out too.
- On the product's own page, the extension still offers "Use this registry link" for it, since the owner chooses it there. The server tells the two apart by the request: the product page sends one link and no names.
- A swap whose item has been given another link since doesn't show.
