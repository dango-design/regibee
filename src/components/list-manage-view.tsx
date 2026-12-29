// A list's manage page: what its owner and co-managers see at
// /dashboard/registry/[registryId]. The support team's page for a list
// (/support/lists/[registryId]) shows the same thing with `readOnly`, so
// support sees what the managers see. See "Support view" in CLAUDE.md.
//
// With `readOnly`, everything that changes the list is still shown but can't
// be clicked (src/components/read-only.tsx). Everything that only opens or
// shows something works: the tabs, Share, each item's store page and who gave
// it, and links to the list's other pages, which open their support copies.
// The parts that ask the browser extension to read store pages are left out,
// since they'd run with the support account's extension.

import Link from "next/link";
import { ListChecks, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { AddItemDialog } from "@/components/add-item-dialog";
import { ItemCard } from "@/components/item-card";
import { canShareItems, itemSharePath } from "@/lib/item-share";
import { PlainLinksNotice } from "@/components/plain-links-notice";
import { MissingDetailsNotice } from "@/components/missing-details-notice";
import { PriceCheck } from "@/components/price-check";
import { StorePurchaseSync } from "@/components/store-purchase-sync";
import { ElfsterSync } from "@/components/elfster-sync";
import { SortIntoCategoriesButton } from "@/components/sort-into-categories-button";
import { DetailReview } from "@/components/detail-review";
import { LinkReview } from "@/components/link-review";
import { ListSetupCard } from "@/components/list-setup-card";
import { GiftCheckInCard } from "@/components/gift-check-in-card";
import { setListSetup } from "@/lib/actions/registry";
import { RegistryTabs } from "@/components/registry-tabs";
import { StorePerksCard } from "@/components/store-perks-card";
import { GiftThanksRow } from "@/components/gift-thanks";
import { SuggestionInbox } from "@/app/(protected)/dashboard/registry/[registryId]/suggestion-inbox";
import { ListItemSections, type ItemSection } from "@/components/list-item-sections";
import { CategoryNav, type CategoryNavItem } from "@/components/category-nav";
import { getCategorySectionId } from "@/lib/category-section-id";
import { ScrollToTop } from "@/components/scroll-to-top";
import { ArriveAtTop } from "@/components/arrive-at-top";
import { ListItemsToolbar } from "@/components/list-items-toolbar";
import { CashFundCard } from "@/components/cash-fund-card";
import { FundsPositionMenu } from "@/components/funds-position-menu";
import { coveredQuantity, fundsPosition, listProgress } from "@/lib/gifts";
import type { PaymentMethods } from "@/lib/types";
import { PandaMark } from "@/components/panda-mark";
import { listKindLabel } from "@/lib/occasions";
import { copyForRegistry } from "@/lib/registry-copy";
import { formatPrice } from "@/lib/money";
import { timeAgo } from "@/lib/home-feed";
import { formatGiftDate, giftActivityFor, giftActivityTag } from "@/lib/gifts";
import { ReservationsHiddenNotice } from "@/components/reservations-hidden-notice";
import { OwnerListTop } from "@/components/owner-list-top";
import { planEventHref } from "@/lib/plan-event-link";
import { ListDesigner } from "@/components/list-designer";
import { headerChoice, headerOccasion, listHeader } from "@/lib/list-headers";
import { listDesign } from "@/lib/list-design";
import { listPreview } from "@/lib/list-preview";
import { listVisibility, profileAudience } from "@/lib/list-access";
import { type ListPageData, type ListPageItem } from "@/lib/list-page-types";
import { registrySettingsHref, supportSettingsHref } from "@/lib/registry-settings-sections";
import { ReadOnly } from "@/components/read-only";
import type { SharedLink } from "@/lib/shared-link";

export function ListManageView({
  data,
  highlight,
  tab,
  sharedLink,
  readOnly = false,
}: {
  data: ListPageData;
  /** An item or fund to highlight, from the page's ?highlight= param. */
  highlight?: string;
  /** The tab to open on, from the page's ?tab= param. */
  tab?: string;
  /** A product shared from a phone (/share), to open the add item dialog on. */
  sharedLink?: SharedLink | null;
  /** The support team's copy: shown as it is, but nothing can be changed. */
  readOnly?: boolean;
}) {
  const registryId = data.registry.id;
  const {
    registry,
    hideReservations,
    turnedOnByExchange,
    turnedOnByEvent = false,
    revealInfo,
    linkedEvents,
    checklistProgress,
    showChecklist,
    linkedRegistries,
    plainLinkGroups,
    perkRows,
    zipCode,
    askForZip = false,
    setup = null,
    canPlanEvents,
    eventPromptDismissed,
    pendingSuggestionCount,
    missingDetails = [],
    priceChecks = [],
    detailReview = [],
    linkReview = [],
    elfsterSyncs = [],
    elfsterSync = null,
    storeReads = [],
  } = data;
  const registryLinkStores = data.storesWithRegistryLinks;
  const allSuggestions = data.suggestions;
  const allPurchases = data.purchases;
  const allFunds = data.funds;
  const allCategories = data.categories;
  const allItems = data.items;
  const otherListsByItem = new Map(allItems.map((item) => [item.id, item.otherLists.length > 0 ? item.otherLists : undefined]));
  // Under hidden reservations, "Change this in settings" goes to that setting.
  // The support team's links go to its own copies of the list's pages.
  const listHref = readOnly ? `/support/lists/${registryId}` : `/dashboard/registry/${registryId}`;
  const sectionHref = readOnly ? supportSettingsHref : registrySettingsHref;
  const settingsHref = sectionHref(registryId, "reservations");
  const copy = copyForRegistry(registry);

  // Build purchase lookup maps for item/fund cards
  const purchasesByItemId = new Map<string, typeof allPurchases>();
  const purchasesByFundId = new Map<string, typeof allPurchases>();
  for (const p of allPurchases) {
    if (p.registry_item_id) {
      if (!purchasesByItemId.has(p.registry_item_id)) purchasesByItemId.set(p.registry_item_id, []);
      purchasesByItemId.get(p.registry_item_id)!.push(p);
    }
    if (p.cash_fund_id) {
      if (!purchasesByFundId.has(p.cash_fund_id)) purchasesByFundId.set(p.cash_fund_id, []);
      purchasesByFundId.get(p.cash_fund_id)!.push(p);
    }
  }

  const totalItems = allItems.length;
  // An item a manager bought counts as gifted only once guests cover it or
  // they mark it as gifted (src/lib/gifts.ts).
  const progress = listProgress(allItems, (i) => coveredQuantity(purchasesByItemId.get(i.id)));

  // Group items by category
  const itemsByCategory = new Map<string | null, ListPageItem[]>();
  for (const item of allItems) {
    const key = item.category_id;
    if (!itemsByCategory.has(key)) {
      itemsByCategory.set(key, []);
    }
    itemsByCategory.get(key)!.push(item);
  }

  // Build navigation items for category sidebar
  const navItems: CategoryNavItem[] = [];
  for (const category of allCategories) {
    const categoryItems = itemsByCategory.get(category.id) || [];
    if (categoryItems.length > 0) {
      navItems.push({
        id: getCategorySectionId(category.id),
        name: category.name,
        count: categoryItems.length,
      });
    }
  }
  const uncategorizedItems = itemsByCategory.get(null) || [];
  if (uncategorizedItems.length > 0) {
    navItems.push({
      id: getCategorySectionId(null),
      name: "Other",
      count: uncategorizedItems.length,
    });
  }
  // Gift funds go above the items or after them, as the list's managers chose.
  const fundsAt = fundsPosition(registry.settings);
  if (allFunds.length > 0) {
    const fundsNav = { id: "gift-funds", name: "Gift Funds", count: allFunds.length };
    if (fundsAt === "top") navItems.unshift(fundsNav);
    else navItems.push(fundsNav);
  }
  const paymentMethods = (registry.settings?.payment_methods as PaymentMethods | undefined) ?? null;

  const fundsSection =
    allFunds.length > 0 ? (
      <div id="gift-funds" className="scroll-mt-20">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="font-display text-lg font-semibold flex items-center gap-2">
            Gift Funds
            <Badge variant="secondary">{allFunds.length}</Badge>
          </h3>
          <ReadOnly on={readOnly}>
            <FundsPositionMenu registryId={registryId} position={fundsAt} />
          </ReadOnly>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {allFunds.map((fund) => (
            <CashFundCard key={fund.id} fund={fund} registryId={registryId} highlightId={highlight} purchases={purchasesByFundId.get(fund.id)} readOnly={readOnly} />
          ))}
        </div>
      </div>
    ) : null;

  // Items get their own links only while the list's link opens for others
  // (src/lib/item-share.ts).
  const itemsShareable = canShareItems(listVisibility({ is_public: Boolean(registry.is_public), is_private: registry.is_private as boolean | null }));

  // Each category's items, then Other. Managers drag items to reorder them
  // and to move them between categories (src/components/list-item-sections.tsx).
  const itemCard = (item: ListPageItem) => ({
    id: item.id,
    label: item.title,
    node: (
      <ItemCard
        key={item.id}
        item={item}
        registryId={registryId}
        isOwner
        categories={allCategories}
        zipCode={zipCode}
        askForZip={askForZip}
        highlightId={highlight}
        purchases={purchasesByItemId.get(item.id)}
        giftsHiddenFromOwner={hideReservations || item.giftsHidden}
        selfPurchaseButtonLabel={copy.selfPurchaseButton}
        registryType={registry.registry_type}
        eventType={registry.event_type}
        linkedRegistries={linkedRegistries}
        storesWithRegistryLinks={registryLinkStores}
        otherLists={otherListsByItem.get(item.id)}
        otherListIds={item.otherListIds}
        ownerLists={data.ownerLists}
        share={itemsShareable ? { path: itemSharePath(registry.slug, item.id), listTitle: registry.title } : undefined}
        readOnly={readOnly}
      />
    ),
  });
  const itemSections: ItemSection[] = allCategories
    .filter((category) => (itemsByCategory.get(category.id) || []).length > 0)
    .map((category) => {
      const categoryItems = itemsByCategory.get(category.id)!;
      return {
        categoryId: category.id,
        anchorId: getCategorySectionId(category.id),
        header: (
          <h3 className="font-display text-lg font-semibold mb-3 flex items-center gap-2">
            {category.name}
            <Badge variant="secondary">{categoryItems.length}</Badge>
          </h3>
        ),
        items: categoryItems.map(itemCard),
      };
    });
  if (uncategorizedItems.length > 0) {
    itemSections.push({
      categoryId: null,
      anchorId: getCategorySectionId(null),
      header: (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg font-semibold">Other</h3>
          <ReadOnly on={readOnly}>
            <SortIntoCategoriesButton registryId={registryId} count={uncategorizedItems.length} />
          </ReadOnly>
        </div>
      ),
      items: uncategorizedItems.map(itemCard),
    });
  }

  const registryUrl = `/r/${registry.slug}`;
  const accessColumns = {
    is_public: Boolean(registry.is_public),
    is_private: registry.is_private as boolean | null,
    listed_on_profile: registry.listed_on_profile as boolean | null,
    profile_audience: registry.profile_audience as string | null,
  };
  const visibility = listVisibility(accessColumns);
  const audience = profileAudience(accessColumns);

  return (
    <>
      {/* The top looks like the page guests see. Notices that used to stack
          here each take one part of the card under the title. */}
      <OwnerListTop
        readOnly={readOnly}
        registryId={registryId}
        title={registry.title}
        photoUrl={registry.photo_url}
        occasion={listKindLabel(registry.registry_type, registry.event_type)}
        itemCount={totalItems}
        dateLabel={
          registry.event_date
            ? `${copy.eventDateLabel}: ${new Date(registry.event_date + "T00:00:00").toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
              })}`
            : null
        }
        // canPlanEvents is false only for a guest account, which has no profile.
        access={{ visibility, audience, href: sectionHref(registryId, "sharing"), noProfile: !canPlanEvents }}
        sharePath={registryUrl}
        // Copying the link from Share ticks the setup card's Share step too.
        linkCopiedAction={
          !readOnly && setup?.steps.some((step) => step.id === "share" && !step.done)
            ? setListSetup.bind(null, registryId, { shared: true })
            : undefined
        }
        links={{
          // A private list opens only for its managers, so the support team
          // would get the not-found page.
          preview: readOnly && visibility === "private" ? null : registryUrl,
          settings: `${listHref}/settings`,
          // Once the card's "Planning a party?" is dismissed, or the list has
          // an event, planning one is still in the ⋯ menu.
          plan:
            !readOnly && canPlanEvents && (eventPromptDismissed || linkedEvents.length > 0)
              ? planEventHref(registryId)
              : null,
        }}
        manager={!data.isOwner}
        boughtLabel={copy.selfPurchasedProgress}
        header={listHeader(headerChoice(registry.settings))}
        design={listDesign(registry.settings)}
        customize={
          <ListDesigner
            registryId={registryId}
            design={listDesign(registry.settings)}
            header={headerChoice(registry.settings)}
            photoUrl={registry.photo_url ?? null}
            occasion={headerOccasion(registry.registry_type, registry.event_type)}
            list={listPreview({
              title: registry.title,
              kind: listKindLabel(registry.registry_type, registry.event_type),
              isBaby: registry.registry_type === "baby",
              eventDate: registry.event_date,
              description: registry.description,
              ownerName: data.noteFrom,
              names: registry.honoree_names || registry.parent_names,
              items: allItems,
              categories: allCategories,
              // The count gives away what's hidden from the owner, so it stays at none.
              fulfilledItems: hideReservations ? 0 : progress.gifted,
            })}
          />
        }
        progress={hideReservations && data.giftVisibility !== "gifted" ? null : progress}
        hidden={
          hideReservations
            ? {
                revealed: revealInfo?.revealedCount ?? 0,
                href: `${listHref}?tab=purchases`,
                settingsHref,
                next: revealInfo?.next,
                turnedOnByExchange,
                turnedOnByEvent,
                level: data.giftVisibility,
              }
            : null
        }
        events={linkedEvents}
        planPrompt={canPlanEvents && !eventPromptDismissed}
        checklist={
          showChecklist
            ? { ...checklistProgress, essentials: data.checklistEssentials, href: `${listHref}/checklist` }
            : null
        }
        // What guests see at the top of the list, so managers see it too.
        note={{ text: registry.description ?? null, from: data.noteFrom }}
        giftProfile={
          data.giftProfile ? { profile: data.giftProfile, name: data.giftProfileName ?? "this list's owner" } : null
        }
      />

    <div className="container mx-auto px-4 py-8">

      <RegistryTabs
        totalItems={totalItems}
        purchaseCount={allPurchases.length}
        suggestionCount={pendingSuggestionCount}
        itemsContent={
          <>
            <ReadOnly on={readOnly}>
            <ListItemsToolbar
              heading="Items"
              fund={{ registryId, paymentMethods }}
              addItem={
                <AddItemDialog registryId={registryId} categories={allCategories} zipCode={zipCode} askForZip={askForZip} registryType={registry.registry_type} eventType={registry.event_type} linkedRegistries={linkedRegistries} storesWithRegistryLinks={registryLinkStores} openWithLink={sharedLink ?? undefined} />
              }
            />

            {setup && (
              <ListSetupCard
                registryId={registryId}
                steps={setup.steps}
                boughtItemId={setup.boughtItemId}
                paymentsHref={registrySettingsHref(registryId, "payment-methods")}
                sharePath={registryUrl}
                className="mb-6"
              />
            )}

            {/* The gift check-in (src/lib/gift-checkin.ts). Only the owner is
                asked, and the support team's copy leaves it out. */}
            {hideReservations && data.isOwner && !readOnly && (
              <GiftCheckInCard
                registryId={registryId}
                due={data.giftCheckInDue === true}
                items={allItems}
                revealedCount={revealInfo?.revealedCount ?? 0}
                giftsHref={`/dashboard/registry/${registryId}?tab=purchases`}
                className="mb-6"
              />
            )}

            <DetailReview registryId={registryId} reviews={detailReview} className="mb-6" />

            <LinkReview registryId={registryId} reviews={linkReview} className="mb-6" />

            {/* These ask the browser's extension to read store pages,
                so the support team's copy leaves them out. */}
            {!readOnly && (
              <>
                {/* Always there, so it keeps reading while the page refreshes after each item. */}
                <MissingDetailsNotice registryId={registryId} items={missingDetails} className="mb-6" />

                {/* Always there too, so a page refresh after a new price doesn't start it again. */}
                <PriceCheck registryId={registryId} items={priceChecks} className="mb-6" />

                {/* The same for what's been bought from the owner's Amazon registry. */}
                <StorePurchaseSync registryId={registryId} storeRegistryIds={storeReads} className="mb-6" />
              </>
            )}

            {/* Also always there. It asks the extension to sync the wishlists
                that are due. The support team's copy has none, so it only
                shows when the list last synced. */}
            <ElfsterSync
              registryId={registryId}
              wishlistIds={readOnly ? [] : elfsterSyncs}
              status={elfsterSync ? { ...elfsterSync, ago: timeAgo(elfsterSync.syncedAt, new Date()) } : null}
              className="mb-6"
            />

            {plainLinkGroups.length > 0 && (
              <div className="mb-6">
                <PlainLinksNotice registryId={registryId} groups={plainLinkGroups} />
              </div>
            )}
            </ReadOnly>

            {totalItems === 0 && allFunds.length === 0 ? (
              <ReadOnly on={readOnly}>
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <PandaMark className="mb-4 h-20 w-auto" />
                  {/* A baby registry starts from the checklist: what most
                      new parents need, a tap each to add. */}
                  <p className="text-tertiary">
                    {showChecklist ? "No items yet. Start with the essentials on the checklist." : "No items yet."}
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {showChecklist ? (
                      <>
                        <Button asChild>
                          <Link href={`/dashboard/registry/${registryId}/checklist`}>
                            <span className="inline-flex items-center gap-1.5">
                              <ListChecks className="h-4 w-4 shrink-0" />
                              Open the checklist
                            </span>
                          </Link>
                        </Button>
                        <AddItemDialog
                          registryId={registryId}
                          categories={allCategories}
                          zipCode={zipCode} askForZip={askForZip}
                          registryType={registry.registry_type}
                          eventType={registry.event_type}
                          linkedRegistries={linkedRegistries}
                          storesWithRegistryLinks={registryLinkStores}
                          trigger={
                            <Button variant="outline">
                              <span className="inline-flex items-center gap-1.5">
                                <Plus className="h-4 w-4 shrink-0" />
                                Add item
                              </span>
                            </Button>
                          }
                        />
                      </>
                    ) : (
                      <AddItemDialog registryId={registryId} categories={allCategories} zipCode={zipCode} askForZip={askForZip} registryType={registry.registry_type} eventType={registry.event_type} linkedRegistries={linkedRegistries} storesWithRegistryLinks={registryLinkStores} />
                    )}
                  </div>
                </CardContent>
              </Card>
              </ReadOnly>
            ) : (
              <div className="flex gap-8 items-start">
                {/* Shown from one section up, like the public page, so a
                    registry with a single category still gets the sidebar. */}
                {navItems.length >= 1 && <CategoryNav categories={navItems} />}
                <div className="flex-1 min-w-0 space-y-8">
                  {fundsAt === "top" && fundsSection}

                  <ListItemSections registryId={registryId} sections={itemSections} readOnly={readOnly} />

                  {fundsAt === "bottom" && fundsSection}
                </div>
              </div>
            )}
          </>
        }
        purchasesContent={
          <>
            <div className="mb-6">
              <h2 className="text-xl font-semibold">Gift Activity</h2>
            </div>

            {/* With reservations hidden, only revealed gifts are listed. */}
            {hideReservations && (
              <ReservationsHiddenNotice
                className={allPurchases.length > 0 ? "mb-4" : undefined}
                settingsHref={settingsHref}
                turnedOnByExchange={turnedOnByExchange}
                turnedOnByEvent={turnedOnByEvent}
                level={data.giftVisibility}
                reveal={revealInfo}
              />
            )}
            {allPurchases.length === 0 ? (
              hideReservations ? null : (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <p className="text-tertiary">
                    No gifts yet.
                  </p>
                </CardContent>
              </Card>
              )
            ) : (
              <div className="space-y-3">
                {allPurchases.map((purchase: any) => {
                  const isCancelled = purchase.status === "cancelled";
                  const isParentPurchased = purchase.registry_items?.is_parent_purchased ?? false;
                  // The app's Gifts tab words them the same way (src/lib/gifts.ts).
                  const tag = giftActivityTag(purchase, isParentPurchased);
                  const tagType = tag.kind;
                  const displayAmount = purchase.cash_fund_id
                    ? purchase.amount
                    : purchase.registry_items?.price;
                  return (
                    <Card
                      key={purchase.id}
                      className={`py-0 ${isCancelled ? "opacity-50" : ""}`}
                    >
                      <CardContent className="p-4">
                        <div className="flex flex-col gap-2">
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:flex-nowrap">
                            <span className="min-w-0 sm:flex-1 text-sm font-medium text-secondary">
                              {purchase.buyer_name}
                            </span>
                            <div className="min-w-0 sm:flex-1">
                              <span
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                                  tagType === "cancelled"
                                    ? "bg-error-primary/10 border-error-primary/20 text-error-primary"
                                    : tagType === "contribution"
                                      ? "bg-mint-500 border-mint-500 text-gray-900"
                                      : tagType === "covered"
                                        ? "bg-mint-200 dark:bg-mint-500/20 border-mint-200 dark:border-mint-800 text-primary"
                                        : tagType === "reserved"
                                          ? "bg-sunshine-50 dark:bg-sunshine-400/10 border-sunshine-200 dark:border-sunshine-900 text-primary"
                                          : "bg-sunshine-100 dark:bg-sunshine-400/15 border-sunshine-100 dark:border-sunshine-900 text-primary"
                                }`}
                              >
                                {tag.label}
                              </span>
                            </div>
                            <div className="min-w-0 sm:flex-1">
                              <span className="text-xs text-secondary">
                                {giftActivityFor(purchase, purchase.item_title)}
                              </span>
                            </div>
                            <div className="min-w-0 sm:flex-1">
                              <span className="text-sm font-semibold text-secondary">
                                {displayAmount != null
                                  ? formatPrice(Number(displayAmount))
                                  : ""}
                              </span>
                            </div>
                            <div className="min-w-0 sm:flex-1">
                              <span className="text-xs break-all text-secondary">
                                {purchase.buyer_email}
                              </span>
                            </div>
                            <div className="min-w-0 sm:flex-1 sm:text-right">
                              <span className="text-xs text-secondary">
                                {formatGiftDate(purchase.created_at)}
                              </span>
                            </div>
                          </div>
                          {purchase.message && (
                            <p className="text-sm text-secondary whitespace-pre-line">
                              {purchase.message}
                            </p>
                          )}
                          <GiftThanksRow gift={purchase} registryId={registryId} readOnly={readOnly} />
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </>
        }
        suggestionsContent={
          <SuggestionInbox suggestions={allSuggestions} registryId={registryId} readOnly={readOnly} />
        }
        perksContent={
          perkRows.length > 0 ? (
            <StorePerksCard
              registryId={registryId}
              rows={perkRows}
              emails={data.perkEmails}
              hasDueDate={!!registry.event_date}
              readOnly={readOnly}
            />
          ) : undefined
        }
        perksCount={data.readyPerkCount}
        defaultTab={tab}
      />

      <ScrollToTop />
      <ArriveAtTop />
    </div>
    </>
  );
}
