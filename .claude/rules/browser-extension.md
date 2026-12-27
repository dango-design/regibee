---
paths:
  - "extension/**"
  - "src/app/api/extension/**"
  - "src/app/extension/**"
  - "src/lib/extension*"
  - "src/lib/elfster-*"
  - "src/lib/actions/elfster-*"
  - "src/lib/wishlist-import*"
  - "src/lib/retailers*"
  - "src/lib/public-list-page*"
  - "src/components/extension-connect*"
  - "src/components/elfster-sync*"
  - "src/lib/store-purchase*"
  - "src/components/store-purchase-sync*"
  - ".github/workflows/extension-publish.yml"
---

# Browser extension

## Browser extension

- The Chrome extension lives in `extension/`. [extension/README.md](../../extension/README.md) covers building, loading and what it reads.
- It signs in with its own Supabase session, which `/extension/connect` creates. Its API is `src/app/api/extension/*`, and it runs as the signed-in user under the same access rules as the website.
- Store link rules and the pages it reads are in `src/lib/retailers.ts`, which the site and the extension share. Change a store there, not in the extension.
- A short link (a.co, amzn.to) never counts toward a store registry (`registryStoreFor`), since it may open a plain product page. The extension can't match one to a store registry either, so the site saves the full address once the extension has read the link. See "Filling in details later" in [products.md](products.md).
- It also brings in an Elfster wishlist, when the owner clicks its button on one. It reads Elfster's own API from the page (`extension/src/elfster-reader.ts`) and adds the picked items through `/api/extension/import`. Don't add elfster.com, or any new site, to the manifest's `host_permissions`: Chrome turns the extension off for everyone until they accept a new site. A site the extension needs for one feature goes in `optional_host_permissions`, asked for with `chrome.permissions.request` when someone turns that feature on, as Elfster is. See "Elfster" in [extension/README.md](../../extension/README.md).
- A list can be kept in sync with the owner's Elfster wishlist, so gifts bought or received on Elfster show as taken to Regibee's guests. Each time the owner opens the extension on the wishlist, it sends what's been given there to `/api/extension/import/sync`, which saves it in `elfster_wishes` (`src/lib/elfster-sync-server.ts`). The sync also adds wishes the list hasn't seen before as items, and remembers every wish it has seen in `elfster_seen_wishes`, so a wish the owner left out or deleted never comes back. A wish taken off Elfster stays on Regibee, since deleting its item would delete guests' gifts. Elfster never shows owners what's been bought for them, so neither does Regibee: only the guest list page (`src/lib/public-list-page.ts`, through `withElfsterGifts`), the list preview on an event's invitation (`getEventRegistries` with `managedByViewer`, for the lists the viewer doesn't manage) and `reserve_registry_item` use it. Never show it to a list's managers, in the popup or in an API answer. Any new place that shows guests what's left on a list should count it too.
- It brings in a Babylist registry the same way, when the owner clicks its button on one (`extension/src/babylist-reader.ts`), through Babylist's own API from the page. It reads no purchase counts, and a Babylist registry can't be kept in sync. The extension has no access to babylist.com in its manifest: the popup reads it under `activeTab`. See "Babylist" in [extension/README.md](../../extension/README.md).
- The list's manage page shows its managers when the list last synced (`elfsterSyncStatus`), with a Stop syncing button that asks first. The phone app's list screen shows the same line and button (`ElfsterSyncRow`, `mobile/src/components/elfster-sync-row.tsx`), with the words from `src/lib/elfster-sync-words.ts`, but never syncs: that needs the extension. Stopping stops every Elfster wishlist the list is synced with. Opening that dialog holds off the page's own background sync.
- A stop wins over a sync that's already running, in another tab or for another manager (`syncWishlist` and `stopWishlistSync` in `src/lib/elfster-sync-server.ts`). Only a sync someone asked for, with the popup's "Keep in sync", may make the `elfster_wishlists` row. Every other sync sends `background: true`, gets a 409 once the row is gone, and takes back what it saved in `elfster_wishes`, since a count left there would keep the item taken for guests with nothing to clear it. `e2e/elfster-sync.spec.ts` covers the overlaps.
- If the owner also allows the extension to read Elfster (an optional permission, asked from the popup), the list's manage page has it sync in the background, at most once an hour (`ElfsterSync`, `src/components/elfster-sync.tsx`). The extension opens a page on Elfster in a background tab, reads the wishlist and sends it with `background: true`. The page only learns whether it synced. See "Syncing in the background" in [extension/README.md](../../extension/README.md).
- It reads how many of each item have been bought from the owner's Amazon baby registry, when they open it on Amazon or open the list on Regibee, at most once an hour. `/api/extension/purchases` saves the counts in `store_bought_counts`, which only `src/lib/store-purchases-server.ts` reads. See "Bought at a store" in [gifts.md](gifts.md) for who sees them. The popup, the list's page and the API's answers say only whether it worked, never what was bought. See "What's been bought on Amazon" in [extension/README.md](../../extension/README.md).
- The extension only works against a site that has its API routes deployed.
- People install it from the Chrome Web Store, which updates it for them. When a merge to main changes the extension, `.github/workflows/extension-publish.yml` sends a new version for review. It reaches people days after the website changes, and some keep an older version longer. So `/api/extension/*` and the Connect page must keep working with the version already out: add fields instead of renaming or removing them. See "Publishing" in [extension/README.md](../../extension/README.md).
- `npm run test:extension` runs the built extension in Playwright's Chromium on saved copies of real store pages, with Regibee's API stubbed. The pages hold the owner's real registries, so they stay outside the repo, in `~/.regibee/extension-test-pages`. Never commit them. GitHub Actions doesn't run these tests, since it has no pages.
