"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Search, Store, Users } from "lucide-react";
import { TightSelect } from "@/components/ui/tight-select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Tag } from "@/components/ui/tag";
import { UsedConditionTag } from "@/components/ui/used-condition-tag";
import {
  ReserveItemDialog,
  type GiftActions as ReserveActions,
  type OpenGift,
} from "@/components/reserve-item-dialog";
import { ReservationBanner, type ReservationBannerEntry } from "@/components/reservation-banner";
import { AccountPrompt, useAccountOffer } from "@/components/account-prompt";
import { useGuestPrefill } from "@/components/guest-prefill-context";
import { guestItemStatus, takenByOthers, takenLast, type FundsPosition, type GiftHold, type MyItemGift } from "@/lib/gifts";
import { CoverItemDialog, type CoverActions } from "@/components/cover-item-dialog";
import { ContributeFundDialog } from "@/components/contribute-fund-dialog";
import { StartGroupGiftDialog, type StartGroupGiftDialogProps } from "@/components/start-group-gift-dialog";
import { buttonVariants } from "@/components/ui/button";
import { groupGiftPath } from "@/lib/group-gifts";
import { CategoryNav, type CategoryNavItem } from "@/components/category-nav";
import { ItemImage } from "@/components/item-image";
import { getCategorySectionId } from "@/lib/category-section-id";
import type { PaymentMethods } from "@/lib/types";
import { classifyStoreLink, detectStore, registryStoreFor, STORES, type StoreId } from "@/lib/retailers";
import { formatDollars, formatPrice } from "@/lib/money";
import { cn } from "@/lib/utils";
import { ShareItemButton } from "@/components/share-item-button";
import { findSharedItem, itemSharePath, SHARED_ITEM_HEADING, SHARED_ITEM_MISSING } from "@/lib/item-share";

interface RegistryItem {
  id: string;
  title: string;
  external_url: string | null;
  image_url: string | null;
  price: number | null;
  quantity_needed: number;
  quantity_fulfilled: number;
  is_essential: boolean;
  is_parent_purchased: boolean;
  is_open_to_used: boolean;
  minimum_condition: string | null;
  notes: string | null;
  category_id: string | null;
  /** The picture its owner picked for when it has no photo (src/lib/gift-art.ts). */
  gift_art?: string | null;
}

interface Category {
  id: string;
  name: string;
  sort_order: number;
}

interface CashFund {
  id: string;
  title: string;
  description: string | null;
  goal_amount: number | null;
  current_amount: number;
}

interface Props {
  items: RegistryItem[];
  categories: Category[];
  cashFunds: CashFund[];
  /** Whether the funds go above the items or after them. */
  fundsPosition?: FundsPosition;
  parentName: string;
  paymentMethods?: PaymentMethods;
  shippingAddress?: string;
  /** True when the list has a shipping address on file, even before this visitor unlocks it. */
  hasShippingAddress?: boolean;
  /** The list and how long it holds a reserved gift. */
  giftHold?: GiftHold;
  myGifts: { items?: Record<string, string>; funds?: Record<string, number> };
  /** This visitor's own gifts, by item id. */
  myItemGifts?: Record<string, MyItemGift>;
  /** How many of each item other guests have reserved but not bought yet. */
  reservedCounts?: Record<string, number>;
  /**
   * For a guest of an everyone-gives-everyone event: by item id, the names of
   * the other guests who reserved it, so nobody doubles up. Never set on the
   * viewer's own list.
   */
  claims?: Record<string, string[]>;
  /** Opens one item's gift dialog on load, from a link in a guest's email. */
  openGift?: OpenGift;
  coverCounts: Record<string, number>;
  suggestButton: ReactNode;
  selfPurchasedLabel?: string;
  coverFlavor?: string;
  coverAction?: string;
  /** Stores where the owner has their own registry. Ids only: guests never
   *  get the owner's store registry links. */
  linkedStores?: StoreId[];
  /** Tell guests when a gift is on the owner's store registry. Baby
   *  registries only. */
  showStoreRegistries?: boolean;
  /** Stand-ins for the gift dialogs' server actions. The demo passes them. */
  actions?: GiftActions;
  /** The demo registry: the cover dialog's pay buttons don't open anything. */
  demo?: boolean;
  /** Group gifts (src/lib/group-gifts.ts). Left out for the list's own managers. */
  groupGifts?: GroupGiftOptions;
  /**
   * Lets each item be shared with its own link (src/lib/item-share.ts). Left
   * out for a private list, whose link opens for nobody else, and the demo.
   */
  itemShare?: { slug: string; listTitle: string };
  /** The `?item=` from the link: that item shows first, under "Shared with you". */
  sharedItemId?: string | null;
}

/** What the list's page needs for group gifts. */
export interface GroupGiftOptions {
  /** The list this page shows. */
  registryId: string;
  /** Starting one needs an account. Signed-out visitors are asked to sign in. */
  signedIn: boolean;
  /** Where signing in comes back to. */
  returnTo: string;
  /** The viewer's own group gifts, by item id. */
  mine: Record<string, { token: string; organizer: boolean }>;
  /** The event the viewer came from, whose guests will see a new group gift. */
  eventTitle?: string | null;
  /** Where the group gift pages live. The demo passes "/demo". */
  basePath?: string;
}

/** Stand-ins for the gift dialogs' server actions, for the demo. */
export interface GiftActions {
  /** The reserve dialog's actions for one item. */
  reserve?: (itemId: string) => Partial<ReserveActions>;
  /** The cover dialog's actions for one item the owners already bought. */
  cover?: (itemId: string) => Partial<CoverActions>;
  /** The contribute dialog puts the fund's id in the form data as fundId. */
  contribute?: (formData: FormData) => Promise<{ error: string } | undefined>;
  /** Starts a group gift on an item. */
  startGroupGift?: StartGroupGiftDialogProps["action"];
}

type SortMode = "default" | "most-wanted" | "price-asc" | "price-desc";

const PRICE_BUCKETS = [
  { value: "any", label: "Any price", max: Infinity },
  { value: "25", label: "Under $25", max: 25 },
  { value: "50", label: "Under $50", max: 50 },
  { value: "100", label: "Under $100", max: 100 },
  { value: "250", label: "Under $250", max: 250 },
];

const SORT_OPTIONS: { value: SortMode; label: string }[] = [
  { value: "default", label: "Default order" },
  { value: "most-wanted", label: "Most wanted first" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
];

export function PublicRegistryGrid({
  items,
  categories,
  cashFunds,
  fundsPosition = "top",
  parentName,
  paymentMethods,
  shippingAddress,
  hasShippingAddress,
  giftHold,
  myGifts,
  myItemGifts = {},
  reservedCounts = {},
  claims,
  openGift,
  coverCounts,
  suggestButton,
  selfPurchasedLabel = "Already bought",
  coverFlavor,
  coverAction,
  linkedStores = [],
  showStoreRegistries = false,
  actions,
  demo = false,
  groupGifts,
  itemShare,
  sharedItemId,
}: Props) {
  const [search, setSearch] = useState("");
  const accountOffer = useAccountOffer();
  const prefill = useGuestPrefill();
  const shared = findSharedItem(items, sharedItemId);
  const sharedRef = useRef<HTMLElement>(null);
  // On a phone the list's header can push the shared item off the screen, so
  // the page moves to it once. Filters and sorts never hide it.
  const sharedFound = shared !== null && shared !== "missing";
  useEffect(() => {
    const node = sharedRef.current;
    if (!sharedFound || !node) return;
    if (node.getBoundingClientRect().top > window.innerHeight * 0.6) {
      node.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [sharedFound]);
  const [priceBucket, setPriceBucket] = useState("any");
  const [sort, setSort] = useState<SortMode>("default");
  const [storeFilter, setStoreFilter] = useState<StoreId | "any">("any");

  const fundsSection = cashFunds.length > 0 ? (
      <div id={getCategorySectionId("gift-funds")} className="scroll-mt-4">
        {fundsPosition === "bottom" && <Separator className="mb-10" />}
        <h2 className="text-xl font-semibold mb-4">Gift Funds</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {cashFunds.map((fund) => {
            const fundProgress =
              fund.goal_amount && fund.goal_amount > 0
                ? (fund.current_amount / fund.goal_amount) * 100
                : 0;
            const fundPurchased = !!(myGifts.funds && myGifts.funds[fund.id]);
            const fundPrevAmount = myGifts.funds?.[fund.id];
            return (
              <Card key={fund.id} className="py-0 gap-0 rounded-2xl shadow-none border-primary">
                <CardContent className="flex h-full flex-col justify-between gap-4 p-4">
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <h3 className="font-display font-semibold text-lg text-primary">
                        {fund.title}
                      </h3>
                      {fundPurchased && (
                        <img
                          src="/hero/panda.svg"
                          alt=""
                          className="h-8 w-8 shrink-0"
                          style={{ animation: "celebration-bounce 1.2s ease-in-out infinite" }}
                        />
                      )}
                    </div>
                    {fund.description && (
                      <p className="text-sm text-tertiary whitespace-pre-line">
                        {fund.description}
                      </p>
                    )}
                    {fund.goal_amount && fund.goal_amount > 0 && (
                      <div className="flex flex-col gap-1">
                        <div className="flex justify-between text-sm">
                          <span>
                            {formatDollars(fund.current_amount)} raised
                          </span>
                          <span>
                            {formatDollars(fund.goal_amount)} goal
                          </span>
                        </div>
                        <Progress value={fundProgress} aria-label={`Amount raised for ${fund.title}`} />
                        <span className="text-xs text-tertiary">
                          {formatDollars(Math.max(0, fund.goal_amount - fund.current_amount))} remaining
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex justify-end">
                    <ContributeFundDialog
                      fund={fund}
                      paymentMethods={paymentMethods}
                      parentName={parentName}
                      alreadyPurchased={fundPurchased}
                      previousAmount={fundPrevAmount}
                      shippingAddress={shippingAddress}
                      action={actions?.contribute}
                      demo={demo}
                    />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
        {fundsPosition === "top" && <Separator className="mt-10" />}
      </div>
  ) : null;

  if (items.length === 0 && cashFunds.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center text-tertiary">
        <p>This registry doesn&apos;t have any items yet.</p>
        {suggestButton && <div className="max-sm:w-full">{suggestButton}</div>}
      </div>
    );
  }

  // Offer a store filter only when items come from more than one known store.
  const storesInItems = STORES.filter((s) =>
    items.some((item) => detectStore(item.external_url)?.id === s.id)
  );
  const showStoreFilter = storesInItems.length >= 2;

  const normalizedQuery = search.trim().toLowerCase();
  const priceMax =
    PRICE_BUCKETS.find((b) => b.value === priceBucket)?.max ?? Infinity;

  const filteredItems = items.filter((item) => {
    if (normalizedQuery) {
      const haystack = `${item.title} ${item.notes ?? ""}`.toLowerCase();
      if (!haystack.includes(normalizedQuery)) return false;
    }
    if (priceMax !== Infinity && (item.price ?? Infinity) > priceMax) return false;
    if (storeFilter !== "any" && detectStore(item.external_url)?.id !== storeFilter) return false;
    return true;
  });
  // What's taken goes last in each section, so guests see what they can still
  // give first. It keeps its place in the saved order otherwise.
  const isTaken = (item: RegistryItem) =>
    takenByOthers(
      guestItemStatus(item, {
        gift: myItemGifts[item.id],
        cookieValue: myGifts.items?.[item.id],
        reservedQty: reservedCounts[item.id] || 0,
        coveredQty: coverCounts[item.id] || 0,
        groupGift: groupGifts?.mine[item.id],
      }),
    );
  const ordered = [...filteredItems].sort((a, b) => {
    switch (sort) {
      case "most-wanted":
        return (b.is_essential ? 1 : 0) - (a.is_essential ? 1 : 0);
      case "price-asc":
        return (a.price ?? Infinity) - (b.price ?? Infinity);
      case "price-desc":
        return (b.price ?? -Infinity) - (a.price ?? -Infinity);
      default:
        return 0;
    }
  });
  const sortedItems = takenLast(ordered, isTaken);

  const filtersActive =
    normalizedQuery !== "" ||
    priceBucket !== "any" ||
    sort !== "default" ||
    storeFilter !== "any";

  // Group items by category (after filter/sort)
  const itemsByCategory = new Map<string | null, RegistryItem[]>();
  for (const item of sortedItems) {
    const key = item.category_id;
    if (!itemsByCategory.has(key)) itemsByCategory.set(key, []);
    itemsByCategory.get(key)!.push(item);
  }

  // Build sidebar nav from CURRENT (filtered) items so counts stay accurate
  const navItems: CategoryNavItem[] = [];
  const fundsNav: CategoryNavItem | null =
    cashFunds.length > 0 ? { id: getCategorySectionId("gift-funds"), name: "Gift Funds", count: cashFunds.length } : null;
  if (fundsNav && fundsPosition === "top") navItems.push(fundsNav);
  for (const category of categories) {
    const count = (itemsByCategory.get(category.id) || []).length;
    if (count > 0) {
      navItems.push({
        id: getCategorySectionId(category.id),
        name: category.name,
        count,
      });
    }
  }
  const uncategorized = itemsByCategory.get(null) || [];
  if (uncategorized.length > 0) {
    navItems.push({
      id: getCategorySectionId(null),
      name: "Other Items",
      count: uncategorized.length,
    });
  }
  if (fundsNav && fundsPosition === "bottom") navItems.push(fundsNav);

  const noMatches =
    filtersActive &&
    sortedItems.length === 0 &&
    (sort !== "default" ||
      priceBucket !== "any" ||
      normalizedQuery !== "" ||
      storeFilter !== "any");

  const showCategoryNav = navItems.length >= 1;

  // Signed out, with a gift on this list: the account card (account-prompt.tsx).
  // A secret giver's gifts are saved without their email, so no account finds them.
  const hasGivenHere =
    !prefill?.secretGiver &&
    (Object.keys(myItemGifts).length > 0 || Object.keys(myGifts.funds ?? {}).length > 0);

  // Reservations this visitor hasn't confirmed yet, for the banner.
  const openReservations: ReservationBannerEntry[] = items
    .filter((item) => !item.is_parent_purchased && myItemGifts[item.id]?.status === "reserved")
    .map((item) => ({
      item,
      gift: myItemGifts[item.id],
      storeName: classifyStoreLink(item.external_url)?.store.name,
      registryStoreName: showStoreRegistries
        ? registryStoreFor(item.external_url, linkedStores)?.name
        : undefined,
      actions: actions?.reserve?.(item.id),
    }));

  return (
    <div className="flex gap-8 items-start">
      {showCategoryNav && (
        <CategoryNav categories={navItems} suggestButton={suggestButton} />
      )}
      <div className="flex-1 min-w-0 space-y-10">
        {/* Always rendered: it keeps a finished reservation's dialog open
            after the page refreshes and the banner itself goes away. */}
        <ReservationBanner
          entries={openReservations}
          parentName={parentName}
          shippingAddress={shippingAddress}
          className=""
        />

        {/* Once a signed-out guest has given on this list, the card stays
            on the page until they close it. */}
        {accountOffer && hasGivenHere && (
          <AccountPrompt context="gift" returnTo={accountOffer.returnTo} email={prefill?.email} name={prefill?.name} />
        )}

        {/* From an item's link: that item first, with the same card and
            buttons as in its category below. */}
        {shared === "missing" && (
          <p role="status" className="rounded-2xl bg-secondary px-4 py-3 text-sm text-secondary">
            {SHARED_ITEM_MISSING}
          </p>
        )}
        {shared && shared !== "missing" && (
          <section ref={sharedRef} aria-labelledby="shared-item-heading" className="scroll-mt-4">
            <h2 id="shared-item-heading" className="text-xl font-semibold mb-4">
              {SHARED_ITEM_HEADING}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <PublicItemCard
                item={shared}
                categoryName={categories.find((c) => c.id === shared.category_id)?.name ?? null}
                coverCounts={coverCounts}
                myGifts={myGifts}
                myItemGift={myItemGifts[shared.id]}
                reservedQty={reservedCounts[shared.id] || 0}
                claimedBy={claims?.[shared.id]}
                paymentMethods={paymentMethods}
                parentName={parentName}
                shippingAddress={shippingAddress}
                hasShippingAddress={hasShippingAddress}
                giftHold={giftHold}
                selfPurchasedLabel={selfPurchasedLabel}
                coverFlavor={coverFlavor}
                coverAction={coverAction}
                linkedStores={linkedStores}
                showStoreRegistries={showStoreRegistries}
                actions={actions}
                demo={demo}
                groupGifts={groupGifts}
                itemShare={itemShare}
              />
            </div>
          </section>
        )}

        {/* Toolbar */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-tertiary" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search items"
                aria-label="Search items"
                enterKeyHint="search"
                // 16px on phones, so iOS doesn't zoom in on focus.
                className="w-full rounded-md border border-primary bg-primary py-2 pl-9 pr-3 text-sm placeholder:text-tertiary focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand max-sm:py-2.5 max-sm:text-md"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {showStoreFilter && (
                <TightSelect<StoreId | "any">
                  ariaLabel="Store filter"
                  value={storeFilter}
                  onChange={setStoreFilter}
                  options={[
                    { value: "any", label: "Any store" },
                    ...storesInItems.map((s) => ({ value: s.id, label: s.name })),
                  ]}
                />
              )}
              <TightSelect
                ariaLabel="Price filter"
                value={priceBucket}
                onChange={setPriceBucket}
                options={PRICE_BUCKETS.map((b) => ({ value: b.value, label: b.label }))}
              />
              <TightSelect<SortMode>
                ariaLabel="Sort order"
                value={sort}
                onChange={setSort}
                options={SORT_OPTIONS}
              />
            </div>
          </div>
          {/* From lg up, the category sidebar shows "Suggest an item". Below lg
              the categories hide behind a floating button, so guests on phones
              find it here instead. With no sidebar, it's here at every width. */}
          {suggestButton && (
            <div className={cn("sm:self-start", showCategoryNav && "lg:hidden")}>
              {suggestButton}
            </div>
          )}
        </div>

        {noMatches && (
          <div className="rounded-lg border border-dashed border-primary bg-secondary p-8 text-center text-sm text-tertiary">
            No items match your filters.{" "}
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setPriceBucket("any");
                setSort("default");
                setStoreFilter("any");
              }}
              className="font-medium text-brand-tertiary hover:underline"
            >
              Clear filters
            </button>
          </div>
        )}

        {/* Gift funds: above the items or after them, as the owner chose. Filters never hide them. */}
        {fundsPosition === "top" && fundsSection}

        {/* Items by category */}
        {categories.map((category) => {
          const categoryItems = itemsByCategory.get(category.id) || [];
          if (categoryItems.length === 0) return null;

          return (
            <div key={category.id} id={getCategorySectionId(category.id)} className="scroll-mt-4">
              <h2 className="text-xl font-semibold mb-4">
                {category.name}
                <Badge variant="secondary" className="ml-2">
                  {categoryItems.length}
                </Badge>
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {categoryItems.map((item) => (
                  <PublicItemCard
                    key={item.id}
                    item={item}
                    categoryName={category.name}
                    coverCounts={coverCounts}
                    myGifts={myGifts}
                    myItemGift={myItemGifts[item.id]}
                    reservedQty={reservedCounts[item.id] || 0}
                    claimedBy={claims?.[item.id]}
                    openStep={openGift?.itemId === item.id ? openGift.step : undefined}
                    paymentMethods={paymentMethods}
                    parentName={parentName}
                    shippingAddress={shippingAddress}
                    hasShippingAddress={hasShippingAddress}
                    giftHold={giftHold}
                    selfPurchasedLabel={selfPurchasedLabel}
                    coverFlavor={coverFlavor}
                    coverAction={coverAction}
                    linkedStores={linkedStores}
                    showStoreRegistries={showStoreRegistries}
                    actions={actions}
                    demo={demo}
                    groupGifts={groupGifts}
                    itemShare={itemShare}
                  />
                ))}
              </div>
            </div>
          );
        })}

        {/* Uncategorized */}
        {uncategorized.length > 0 && (
          <div id={getCategorySectionId(null)} className="scroll-mt-4">
            <h2 className="text-xl font-semibold mb-4">Other Items</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {uncategorized.map((item) => (
                <PublicItemCard
                  key={item.id}
                  item={item}
                  categoryName={null}
                  coverCounts={coverCounts}
                  myGifts={myGifts}
                  myItemGift={myItemGifts[item.id]}
                  reservedQty={reservedCounts[item.id] || 0}
                  claimedBy={claims?.[item.id]}
                  openStep={openGift?.itemId === item.id ? openGift.step : undefined}
                  paymentMethods={paymentMethods}
                  parentName={parentName}
                  shippingAddress={shippingAddress}
                  hasShippingAddress={hasShippingAddress}
                  giftHold={giftHold}
                  selfPurchasedLabel={selfPurchasedLabel}
                  coverFlavor={coverFlavor}
                  coverAction={coverAction}
                  linkedStores={linkedStores}
                  showStoreRegistries={showStoreRegistries}
                  actions={actions}
                  demo={demo}
                  groupGifts={groupGifts}
                  itemShare={itemShare}
                />
              ))}
            </div>
          </div>
        )}

        {fundsPosition === "bottom" && fundsSection}
      </div>
    </div>
  );
}

/** "Ann", "Ann and Bo", "Ann, Bo and Cy". */
function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function PublicItemCard({
  item,
  categoryName,
  coverCounts,
  myGifts,
  myItemGift,
  reservedQty,
  claimedBy,
  openStep,
  paymentMethods,
  parentName,
  shippingAddress,
  hasShippingAddress,
  giftHold,
  selfPurchasedLabel = "Already bought",
  coverFlavor,
  coverAction,
  linkedStores,
  showStoreRegistries,
  actions,
  demo,
  groupGifts,
  itemShare,
}: {
  item: RegistryItem;
  categoryName: string | null;
  coverCounts: Record<string, number>;
  myGifts: Props["myGifts"];
  myItemGift?: MyItemGift;
  reservedQty: number;
  claimedBy?: string[];
  openStep?: OpenGift["step"];
  paymentMethods?: PaymentMethods;
  parentName: string;
  shippingAddress?: string;
  hasShippingAddress?: boolean;
  giftHold?: GiftHold;
  selfPurchasedLabel?: string;
  coverFlavor?: string;
  coverAction?: string;
  linkedStores: StoreId[];
  showStoreRegistries: boolean;
  actions?: GiftActions;
  demo: boolean;
  groupGifts?: GroupGiftOptions;
  itemShare?: Props["itemShare"];
}) {
  const [groupGiftOpen, setGroupGiftOpen] = useState(false);
  const storeLink = classifyStoreLink(item.external_url);
  const store = storeLink?.store;
  const registryStoreName = showStoreRegistries
    ? registryStoreFor(item.external_url, linkedStores)?.name
    : undefined;
  // The same rules as the app's list screen (src/lib/gifts.ts).
  const status = guestItemStatus(item, {
    gift: myItemGift,
    cookieValue: myGifts.items?.[item.id],
    reservedQty,
    coveredQty: coverCounts[item.id] || 0,
    groupGift: groupGifts?.mine[item.id],
    groupGiftsOn: Boolean(groupGifts),
    selfPurchasedLabel,
    endedLinkOpen: openStep === "ended",
  });
  const { availableToGift, itemPurchased, myGroupGift, looksDone, canStartGroupGift } = status;
  // A click anywhere on the card does what its main button does. A card with
  // no button, like one that's all gifted, isn't clickable.
  const opensGift =
    status.showsActions &&
    (Boolean(myGroupGift) ||
      Boolean(myItemGift) ||
      (item.is_parent_purchased ? availableToGift > 0 : status.remaining > 0));

  return (
    <Card
      // Always relative: the click layer must never reach past its card.
      className={`relative py-0 gap-0 rounded-2xl shadow-none ${opensGift ? "clickable-card " : ""}${
        looksDone
          ? "border-tertiary"
          : item.is_parent_purchased
            ? // A light tint of the button's color, so it follows the list's design.
              "bg-[color-mix(in_srgb,var(--background-color-brand-solid)_7%,var(--color-bg-primary))] border-primary"
            : "border-primary"
      }`}
    >
      <CardContent className="flex h-full flex-col justify-between gap-4 p-4">
        <div className="flex flex-col gap-3">
          {/* The photo is the first thing guests look at, so it gets the
              card's full width. */}
          <div className="relative">
            {/* A fulfilled item fades its image, not the whole card, so its text keeps 4.5:1 contrast. */}
            <ItemImage
              size="fill"
              imageUrl={item.image_url}
              title={item.title}
              categoryName={categoryName}
              giftArt={item.gift_art}
              className={cn("h-44", looksDone && "opacity-60")}
            />
            {itemPurchased && (
              <img
                src="/hero/panda.svg"
                alt=""
                className="absolute bottom-2 right-2 h-10 w-10"
                style={{ animation: "celebration-bounce 1.2s ease-in-out infinite" }}
              />
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-2 items-start">
            <div className="flex w-full items-start gap-2">
              <h3 className="min-w-0 flex-1 font-medium text-sm leading-tight">{item.title}</h3>
              {itemShare && (
                <ShareItemButton
                  path={itemSharePath(itemShare.slug, item.id)}
                  itemTitle={item.title}
                  listTitle={itemShare.listTitle}
                  // On a clickable card, this button keeps its own click.
                  className="card-action -mt-2 -mr-2"
                />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5">
              {item.price && (
                <span className="text-sm font-semibold">
                  {formatPrice(item.price)}
                </span>
              )}
              {status.quantity && <span className="text-xs text-secondary">{status.quantity}</span>}
            </div>
            {store && (
              <span className="inline-flex items-center gap-1 text-xs text-tertiary">
                <Store className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                From {store.name}
              </span>
            )}
            {item.notes && (
              <p className="text-sm text-secondary whitespace-pre-line">
                {item.notes}
              </p>
            )}
            {claimedBy && claimedBy.length > 0 && (
              <p className="flex items-start gap-1.5 text-xs font-medium text-brand-secondary">
                <Users className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {`${myItemGift ? "Also reserved" : "Reserved"} by ${joinNames(claimedBy)}`}
              </p>
            )}
          </div>
          <div className="flex w-full min-w-0 flex-wrap gap-2.5 empty:hidden">
            {status.tag && (
              <Tag variant={status.tag.kind}>
                {status.myReservation && !myGroupGift ? (
                  // The date depends on the viewer's time zone, so it can differ from the server's.
                  <span suppressHydrationWarning>{status.tag.label}</span>
                ) : (
                  status.tag.label
                )}
              </Tag>
            )}
            {item.is_open_to_used && (
              <UsedConditionTag condition={item.minimum_condition} />
            )}
          </div>
        </div>

        {status.showsActions && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {myGroupGift ? (
              <>
                <Link
                  href={groupGiftPath(myGroupGift.token, groupGifts?.basePath)}
                  aria-hidden="true"
                  tabIndex={-1}
                  className="card-link absolute inset-0"
                />
                <Link
                  href={groupGiftPath(myGroupGift.token, groupGifts?.basePath)}
                  className={`${buttonVariants({ variant: "outline" })} card-action w-full`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Open group gift
                  </span>
                </Link>
              </>
            ) : item.is_parent_purchased ? (
              // Pay first, then say so: the gift is saved as given at once.
              <CoverItemDialog
                item={item}
                availableToGift={availableToGift}
                paymentMethods={paymentMethods}
                parentName={parentName}
                coverFlavor={coverFlavor}
                coverAction={coverAction}
                gift={myItemGift}
                listId={giftHold?.listId}
                initialStep={openStep}
                actions={actions?.cover?.(item.id)}
                demo={demo}
                wholeCard
              />
            ) : (
              // One way in: the dialog takes the guest through reserving,
              // buying and confirming, with the store link in the Buy step.
              // It also leads to a group gift, for going in on it together.
              <>
                {canStartGroupGift && groupGifts && (
                  <StartGroupGiftDialog
                    registryId={groupGifts.registryId}
                    item={item}
                    recipientName={parentName}
                    signedIn={groupGifts.signedIn}
                    returnTo={groupGifts.returnTo}
                    eventTitle={groupGifts.eventTitle}
                    basePath={groupGifts.basePath}
                    action={actions?.startGroupGift}
                    open={groupGiftOpen}
                    onOpenChange={setGroupGiftOpen}
                  />
                )}
                <ReserveItemDialog
                  item={item}
                  parentName={parentName}
                  registryStoreName={registryStoreName}
                  storeName={store?.name}
                  gift={myItemGift}
                  shippingAddress={shippingAddress}
                  hasShippingAddress={hasShippingAddress}
                  hold={giftHold}
                  initialStep={openStep}
                  actions={actions?.reserve?.(item.id)}
                  onGroupGift={canStartGroupGift && groupGifts ? () => setGroupGiftOpen(true) : undefined}
                  wholeCard
                />
              </>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
