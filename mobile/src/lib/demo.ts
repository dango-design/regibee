// "Look around first": the app with the website's sample registry
// (src/lib/demo-data.ts), kept in memory. Nothing in the demo reaches the
// database, and closing the app resets it. Saved's items and gift ideas come
// from here too. Events, Friends and Saved → Given come from the website's
// demo loaders (src/lib/demo-app-loaders.ts there), which change nothing.

import { getChecklistProgress } from "@shared/checklist-matching";
import { PLANNED_CATEGORY_PREFIX, sortPlan } from "@shared/item-categories";
import type { DashboardCard, DashboardData, DashboardUpdate } from "@shared/dashboard-page-types";
import { UPDATE_DAYS } from "@shared/home-feed";
import { listLook } from "@shared/list-look";
import { HEADER_SETTING, startingHeader } from "@shared/list-headers";
import { orderLists } from "@shared/list-order";
import { moveInOrder, type DropTarget } from "@shared/manual-order";
import {
  DEMO_CASH_FUNDS,
  DEMO_CATEGORIES,
  DEMO_ITEMS,
  DEMO_REGISTRY,
  demoDueDate,
  demoPurchases,
  demoSuggestions,
} from "@shared/demo-data";
import type { RegistryDeletionSummary } from "@shared/delete-confirmation";
import {
  checkGiftEdit,
  checkRecordedGift,
  coveredQuantity,
  DEFAULT_GIFT_HOLD_HOURS,
  giftActivityAction,
  giverNameForOwner,
  hidesReservations,
  isOwnWishlist,
  leftToMarkGifted,
  listProgress,
  readReservationPrivacy,
  mostForGift,
  type GiftEditInput,
  type RecordedGiftInput,
} from "@shared/gifts";
import { detailChanges, isMissingDetails, shownSide, type DetailChange, type DetailField, type ShownSide } from "@shared/item-details";
import { visibilityColumns, type ListVisibility } from "@shared/list-access";
import type { GiftIdea } from "@shared/gift-ideas";
import type { Inspiration } from "@shared/inspiration";
import { listKindLabel } from "@shared/occasions";
import { copyForRegistry } from "@shared/registry-copy";
import type { SavedItem, SavedItemsData, SavedList } from "@shared/saved-items-types";
import {
  parseHiddenPlainLinkItems,
  parseRetailerRegistries,
  plainLinksByStore,
  storesWithRegistryLinks,
} from "@shared/retailers";
import { buildStorePerks, parseStorePerksState, readyPerkCount } from "@shared/store-perks";

import type { CashFund, Category, Gift, Item, Registry, RegistryDetail, Suggestion } from "@/lib/types";

export const DEMO_USER_ID = "demo-user";

/** What a change the demo can't keep says, such as adding a guest to a sample event. */
export const DEMO_NOT_SAVED = "This is the demo, so this isn't saved. Make an account to do it for real.";

let active = false;

/** True while someone is looking around without an account. */
export function isDemo() {
  return active;
}

export function setDemoActive(value: boolean) {
  if (active && !value) store = null;
  active = value;
}

interface DemoList {
  registry: Registry;
  categories: Category[];
  items: Item[];
  funds: CashFund[];
  suggestions: Suggestion[];
}

interface Store {
  lists: Map<string, DemoList>;
  gifts: Map<string, Gift[]>;
  /** What filling in an item's details changed, until it's reviewed. By item id. */
  detailReads: Map<string, DetailChange[]>;
  /** Items whose links were read already, so they aren't offered again. */
  readItems: Set<string>;
  /** Items whose price checks were turned off. The demo checks no prices, so this only keeps the checkbox. */
  priceChecksOff?: Set<string>;
}

let store: Store | null = null;

function today() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const HOUR_MS = 3_600_000;

// The website's sample gifts were all given before gift holds existed, so they
// count as given. Here two are still held, reserved this many hours ago, so the
// demo shows both kinds (src/lib/gifts.ts).
// Both under the 24-hour hold, so neither has run out.
const HELD_HOURS_AGO: Record<string, number> = { "purchase-10": 3, "purchase-9": 18 };

const BABY_CATEGORIES = [
  "Nursery & Sleep",
  "Feeding",
  "Diapering",
  "Gear & Travel",
  "Bath",
  "Clothing",
  "Health & Safety",
  "Toys & Books",
  "Maternity & Postpartum",
  "Gifts & Extras",
];

function build(): Store {
  const day = today();
  const registry: Registry = {
    id: "demo",
    owner_id: DEMO_USER_ID,
    title: DEMO_REGISTRY.title,
    slug: DEMO_REGISTRY.slug,
    event_date: demoDueDate(day),
    is_public: DEMO_REGISTRY.is_public,
    is_private: false,
    listed_on_profile: true,
    description: DEMO_REGISTRY.description,
    photo_url: null,
    registry_type: "baby",
    event_type: null,
    honoree_names: DEMO_REGISTRY.honoree_names,
    settings: { ...DEMO_REGISTRY.settings, tax_enabled: true },
    created_at: new Date().toISOString(),
  };
  const categories: Category[] = DEMO_CATEGORIES.map((c) => ({ ...c, registry_id: "demo" }));
  const items: Item[] = DEMO_ITEMS.map((item) => ({
    ...item,
    registry_id: "demo",
    minimum_condition: (item.minimum_condition ?? null) as Item["minimum_condition"],
    created_at: new Date().toISOString(),
    // demo.registry fills these in from the gifts.
    purchases: [],
  }));
  const titles = new Map<string, string>([
    ...items.map((i) => [i.id, i.title] as const),
    ...DEMO_CASH_FUNDS.map((f) => [f.id, f.title] as const),
  ]);
  const gifts: Gift[] = demoPurchases(day).map((p) => {
    const heldHoursAgo = HELD_HOURS_AGO[p.id];
    const reservedAt = heldHoursAgo === undefined ? null : Date.now() - heldHoursAgo * HOUR_MS;
    return {
      id: p.id,
      buyer_name: p.buyer_name,
      buyer_email: p.buyer_email ?? null,
      quantity: p.quantity,
      amount: p.amount ?? null,
      status: p.status,
      reserved_until: reservedAt === null ? null : new Date(reservedAt + DEFAULT_GIFT_HOLD_HOURS * HOUR_MS).toISOString(),
      message: p.message ?? null,
      created_at: reservedAt === null ? p.created_at : new Date(reservedAt).toISOString(),
      registry_item_id: p.registry_item_id ?? null,
      cash_fund_id: p.cash_fund_id ?? null,
      kind: p.cash_fund_id ? "fund" : "item",
      for_title: titles.get((p.registry_item_id ?? p.cash_fund_id) as string) ?? "",
      item_price: items.find((i) => i.id === p.registry_item_id)?.price ?? null,
      item_bought_by_owner: Boolean(items.find((i) => i.id === p.registry_item_id)?.is_parent_purchased),
    };
  });
  const list: DemoList = {
    registry,
    categories,
    items,
    funds: DEMO_CASH_FUNDS.map((f) => ({ ...f, registry_id: "demo" })),
    suggestions: demoSuggestions(day).map((s) => ({ ...s, external_url: s.external_url ?? null, notes: s.notes ?? null })) as Suggestion[],
  };
  return { lists: new Map([["demo", list]]), gifts: new Map([["demo", gifts]]), detailReads: new Map(), readItems: new Set() };
}

function current() {
  store ??= build();
  return store;
}

function listFor(id: string) {
  const list = current().lists.get(id);
  if (!list) throw new Error("That registry isn't in the demo.");
  return list;
}

function giftsFor(id: string) {
  return [...(current().gifts.get(id) ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

function card(list: DemoList): DashboardCard {
  const r = list.registry;
  const active = giftsFor(r.id).filter((g) => g.status !== "cancelled" && g.kind === "item");
  // Counted as the website's loader does (src/lib/gifts.ts).
  const progress = listProgress(list.items, (i) => coveredQuantity(active.filter((g) => g.registry_item_id === i.id)));
  return {
    id: r.id,
    owner_id: r.owner_id,
    title: r.title,
    slug: r.slug,
    event_date: r.event_date,
    is_public: r.is_public,
    is_private: Boolean(r.is_private),
    listed_on_profile: Boolean(r.listed_on_profile),
    photo_url: r.photo_url,
    registry_type: r.registry_type ?? "baby",
    event_type: r.event_type,
    honoree_names: r.honoree_names,
    settings: r.settings ?? null,
    created_at: r.created_at,
    role: "owner",
    totalItems: list.items.length,
    fulfilledItems: progress.gifted,
    progress,
    totalValue: list.items.reduce((sum, i) => sum + (i.price ?? 0), 0),
    recentActivity: active.slice(0, 3).map((g) => ({ id: g.id, name: giverNameForOwner(g), action: giftActivityAction(g) })),
    giftsThisWeek: active.filter((g) => Date.parse(g.created_at) >= Date.now() - 7 * 24 * 60 * 60 * 1000).length,
    reservationsHidden: false,
  };
}

function setList(id: string, change: (list: DemoList) => DemoList) {
  current().lists.set(id, change(listFor(id)));
}

function setItems(registryId: string, change: (items: Item[]) => Item[]) {
  setList(registryId, (list) => ({ ...list, items: change(list.items) }));
}

function itemRegistry(itemId: string) {
  for (const [id, list] of current().lists) if (list.items.some((i) => i.id === itemId)) return id;
  throw new Error("That item isn't in the demo.");
}

// The order the demo's lists were put in, until the app restarts.
let demoListOrder: string[] = [];

let nextId = 1;
const newId = (prefix: string) => `${prefix}-new-${nextId++}`;

/** Saved → Inspiration. No links: a sample one would open nothing. Days ago, newest first. */
const DEMO_INSPIRATIONS: (Omit<Inspiration, "createdAt"> & { daysAgo: number })[] = [
  { id: "inspiration-1", url: null, title: "Reading corner under the stairs", note: "The lamp and the round rug.", daysAgo: 1 },
  { id: "inspiration-2", url: null, title: "Emerald green nursery", note: "Paint only the bottom half of the wall.", daysAgo: 6 },
];

/** A few gift ideas for other people, as Saved → Gift ideas shows them. Days ago, newest first. */
const DEMO_GIFT_IDEAS: (Omit<GiftIdea, "createdAt" | "boughtAt"> & { daysAgo: number; boughtDaysAgo?: number })[] = [
  {
    id: "idea-1",
    recipient: "Glinda",
    title: "Bubble wand candle holder",
    externalUrl: null,
    imageUrl: null,
    price: 38,
    notes: "For her birthday. She loves anything that sparkles.",
    daysAgo: 2,
  },
  {
    id: "idea-2",
    recipient: "Oz",
    title: "Vintage hot air balloon print",
    externalUrl: null,
    imageUrl: null,
    price: 65,
    notes: null,
    daysAgo: 9,
  },
  {
    id: "idea-3",
    recipient: "Oz",
    title: "Green tea sampler",
    externalUrl: null,
    imageUrl: null,
    price: 30,
    notes: "Already on his Christmas list, so check it first.",
    daysAgo: 20,
    boughtDaysAgo: 3,
  },
  {
    id: "idea-4",
    recipient: "",
    title: "Personalized storybook",
    externalUrl: null,
    imageUrl: null,
    price: 42,
    notes: "A good baby shower gift for friends.",
    daysAgo: 30,
  },
];

function isoDaysAgo(days: number) {
  return new Date(Date.now() - days * 24 * HOUR_MS).toISOString();
}

/**
 * Home's "On your lists" for the demo's lists: gifts and suggestions from the
 * last two weeks, one update for each list, as loadUpdates on the website
 * builds them (src/lib/home-feed-server.ts).
 */
function listUpdates(lists: DemoList[]): DashboardUpdate[] {
  const since = new Date(Date.now() - UPDATE_DAYS * 24 * HOUR_MS).toISOString();
  const updates: DashboardUpdate[] = [];
  for (const list of lists) {
    const r = list.registry;
    if (hidesReservations(r.settings)) continue;
    const gifts = giftsFor(r.id).filter((g) => g.status !== "cancelled" && g.created_at >= since);
    if (gifts.length > 0) {
      const one = gifts.length === 1;
      updates.push({
        id: `gifts:${r.id}`,
        kind: "gifts",
        targetId: r.id,
        targetTitle: r.title,
        count: gifts.length,
        itemTitle: one ? gifts[0].for_title : null,
        name: one ? giverNameForOwner(gifts[0]) : null,
        photoUrl: null,
        yes: 0,
        at: gifts[0].created_at,
      });
    }
    const suggestions = list.suggestions
      .filter((s) => s.status === "pending" && s.created_at >= since)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    if (suggestions.length > 0) {
      const one = suggestions.length === 1;
      updates.push({
        id: `suggestions:${r.id}`,
        kind: "suggestions",
        targetId: r.id,
        targetTitle: r.title,
        count: suggestions.length,
        itemTitle: one ? suggestions[0].title : null,
        name: one ? suggestions[0].suggested_by_name?.trim() || null : null,
        photoUrl: null,
        yes: 0,
        at: suggestions[0].created_at,
      });
    }
  }
  return updates;
}

function savedList(list: DemoList): SavedList {
  const r = list.registry;
  const registryType = r.registry_type ?? "baby";
  const forChild = readReservationPrivacy(r.settings).for_child ? r.honoree_names?.trim() || null : null;
  return {
    id: r.id,
    title: r.title,
    registryType,
    eventType: r.event_type ?? null,
    kindLabel: listKindLabel(registryType, r.event_type ?? null),
    forChild,
    isOwnWishlist: isOwnWishlist({ registry_type: registryType, event_type: r.event_type ?? null, settings: r.settings }),
    hidesReservations: hidesReservations(r.settings),
    categories: list.categories.map((c) => ({ id: c.id, name: c.name })),
    look: listLook(r),
  };
}

export const demo = {
  /** Saved → For me: every item on the demo's lists, once each, as loadSavedItems on the website builds it. */
  savedItems(): SavedItemsData {
    const lists = [...current().lists.values()];
    const items: SavedItem[] = [];
    for (const list of lists) {
      const active = giftsFor(list.registry.id).filter((g) => g.status !== "cancelled" && g.kind === "item");
      for (const item of list.items) {
        const covered = coveredQuantity(active.filter((g) => g.registry_item_id === item.id));
        items.push({
          id: item.id,
          title: item.title,
          imageUrl: item.image_url,
          externalUrl: item.external_url,
          price: item.price,
          createdAt: item.created_at,
          listIds: [list.registry.id],
          status: item.is_parent_purchased ? "have" : covered >= item.quantity_needed ? "gifted" : "wanted",
        });
      }
    }
    return {
      lists: lists.map(savedList),
      items: items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      // Starting a wishlist can't be saved in the demo, so it isn't offered.
      wishlistPromptClosed: true,
    };
  },
  /** Saved → Gift ideas. */
  giftIdeas(): GiftIdea[] {
    return DEMO_GIFT_IDEAS.map(({ daysAgo, boughtDaysAgo, ...idea }) => ({
      ...idea,
      createdAt: isoDaysAgo(daysAgo),
      boughtAt: boughtDaysAgo === undefined ? null : isoDaysAgo(boughtDaysAgo),
    }));
  },
  /** Saved → Inspiration. */
  inspirations(): Inspiration[] {
    return DEMO_INSPIRATIONS.map(({ daysAgo, ...save }) => ({ ...save, createdAt: isoDaysAgo(daysAgo) }));
  },
  setListOrder(ids: string[]) {
    demoListOrder = [...ids];
  },
  dashboard(): DashboardData {
    const day = today();
    const weekAgo = Date.now() - 7 * 24 * HOUR_MS;
    const lists = [...current().lists.values()].reverse();
    const cards = lists.map(card);
    return {
      owned: cards,
      shared: [],
      lists: orderLists(cards, demoListOrder),
      giftsThisWeek: lists
        .flatMap((l) => giftsFor(l.registry.id))
        .filter((g) => g.status !== "cancelled" && Date.parse(g.created_at) >= weekAgo).length,
      followRequestCount: 0,
      showProfilePrompt: false,
      // Coming up, follow requests and the rest come from the website's demo
      // (fetchDashboard in src/lib/data.ts adds them).
      upcomingEvents: [],
      updates: listUpdates(lists),
      today: day,
    };
  },
  registry(id: string): RegistryDetail {
    const list = listFor(id);
    const r = list.registry;
    // Read from the gifts each time, so cancelling a gift shows on its item too.
    const gifts = giftsFor(id);
    const items = list.items.map((item) => ({
      ...item,
      purchases: gifts
        .filter((g) => g.registry_item_id === item.id)
        .map(({ id, status, reserved_until, buyer_name, quantity, created_at, message, buyer_email, recorded }) => ({
          id,
          status,
          reserved_until,
          buyer_name,
          quantity,
          created_at,
          message,
          buyer_email,
          recorded,
        })),
    }));
    // The same notices as the website's demo, worked out the same way (src/lib/list-page.ts).
    const settings = r.settings ?? null;
    const linkedRegistries = r.registry_type === "baby" ? parseRetailerRegistries(settings) : null;
    const hidden = new Set(parseHiddenPlainLinkItems(settings));
    const plainLinkGroups = linkedRegistries
      ? [...plainLinksByStore(items, linkedRegistries.map((l) => l.store))]
          .map(([storeId, group]) => ({
            storeId,
            items: group.filter((i) => !hidden.has(i.id)).map((i) => ({ id: i.id, title: i.title })),
          }))
          .filter((group) => group.items.length > 0)
      : [];
    const perkRows = linkedRegistries
      ? buildStorePerks({
          items,
          purchases: gifts,
          linkedRegistries,
          dueDate: r.event_date,
          today: today(),
          state: parseStorePerksState(settings),
        })
      : [];
    const suggestionsPending = list.suggestions.filter((s) => s.status === "pending" || s.status === "offering").length;
    return {
      registry: r,
      role: "owner",
      categories: list.categories,
      items,
      funds: list.funds,
      gifts,
      suggestions: list.suggestions,
      pendingSuggestions: suggestionsPending,
      reservationsHidden: false,
      turnedOnByExchange: false,
      linkedEvents: [],
      showChecklist: copyForRegistry(r).checklistAvailable,
      checklistProgress: getChecklistProgress(
        items.map((i) => ({ id: i.id, kind: "item" as const, title: i.title })),
        (settings?.checklist_dismissed as string[] | undefined) ?? undefined
      ),
      linkedRegistries,
      registryLinkStores: linkedRegistries ? storesWithRegistryLinks(items.map((i) => i.external_url)) : [],
      plainLinkGroups,
      perkRows,
      perkEmails: parseStorePerksState(settings).emails,
      readyPerkCount: readyPerkCount(perkRows),
      zipCode: settings?.tax_enabled !== false ? ((settings?.zip_code as string | undefined) ?? null) : null,
      askForZip: false,
      setup: null,
      canPlanEvents: false,
      eventPromptDismissed: true,
      showPlanEventButton: false,
      ownerLists: [...current().lists.values()].map((l) => ({ id: l.registry.id, title: l.registry.title, look: listLook(l.registry) })),
      // Worked out as the website does (src/lib/item-details.ts): a link, and no photo or price.
      missingDetails: items
        .filter((i) => i.external_url && isMissingDetails(i) && !current().readItems.has(i.id))
        .map((i) => ({ id: i.id, title: i.title, external_url: i.external_url! })),
      detailReview: items.flatMap((item) => {
        const changes = (current().detailReads.get(item.id) ?? []).flatMap((change) => {
          const shown = shownSide(change, item);
          return shown ? [{ ...change, shown }] : [];
        });
        return changes.length > 0
          ? [{ itemId: item.id, title: item.title, imageUrl: item.image_url, changes, priceChecksOff: current().priceChecksOff?.has(item.id) ?? false }]
          : [];
      }),
      // Only the browser extension swaps links, and the demo has none.
      linkReview: [],
      elfsterSync: null,
      // The demo has no account, so no gift profile to show.
      giftProfile: null,
      giftProfileName: "this list's owner",
      noteFrom: null,
    };
  },
  addItem(registryId: string, values: Omit<Item, "id" | "registry_id" | "sort_order" | "created_at" | "purchases">) {
    const item: Item = {
      ...values,
      id: newId("item"),
      registry_id: registryId,
      sort_order: 0,
      created_at: new Date().toISOString(),
      purchases: [],
    };
    setItems(registryId, (items) => [item, ...items]);
    return { id: item.id, title: item.title };
  },
  updateItem(itemId: string, patch: Partial<Item>) {
    setItems(itemRegistry(itemId), (items) => items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)));
  },
  /** Moves an item in its list's order, and to another category when `categoryId` is given. */
  moveItem(registryId: string, itemId: string, target: DropTarget, categoryId?: string | null) {
    setItems(registryId, (items) => {
      const byId = new Map(items.map((i) => [i.id, i]));
      return moveInOrder(
        items.map((i) => i.id),
        itemId,
        target
      ).map((id) => {
        const item = byId.get(id)!;
        return id === itemId && categoryId !== undefined ? { ...item, category_id: categoryId } : item;
      });
    });
  },
  deleteItem(itemId: string) {
    const registryId = itemRegistry(itemId);
    // Guests' gifts go with the item, as in the database.
    const gifts = current().gifts.get(registryId);
    if (gifts) current().gifts.set(registryId, gifts.filter((g) => g.registry_item_id !== itemId));
    setItems(registryId, (items) => items.filter((i) => i.id !== itemId));
  },
  /** Puts a copy of the item on another list. The demo has no shared items, so the two are separate from then on. */
  addItemToList(itemId: string, listId: string) {
    const item = listFor(itemRegistry(itemId)).items.find((i) => i.id === itemId);
    if (!item) return;
    setItems(listId, (items) => [{ ...item, id: newId("item"), registry_id: listId, category_id: null, purchases: [] }, ...items]);
  },
  /** Moves the item to another list, with its gifts. It arrives with no category. */
  moveItemToList(itemId: string, fromId: string, toId: string) {
    const item = listFor(fromId).items.find((i) => i.id === itemId);
    if (!item) return;
    setItems(fromId, (items) => items.filter((i) => i.id !== itemId));
    setItems(toId, (items) => [{ ...item, registry_id: toId, category_id: null }, ...items]);
    const gifts = current().gifts.get(fromId) ?? [];
    current().gifts.set(fromId, gifts.filter((g) => g.registry_item_id !== itemId));
    current().gifts.set(toId, [...(current().gifts.get(toId) ?? []), ...gifts.filter((g) => g.registry_item_id === itemId)]);
  },
  /** Fills in an item from what was read at its link, by the website's rules (src/lib/item-details.ts). */
  fillInDetails(registryId: string, itemId: string, read: { title: string; price: number | null; images: string[] }) {
    const item = listFor(registryId).items.find((i) => i.id === itemId);
    if (!item) return;
    const changes = detailChanges(item, read);
    const patch: Partial<Item> = {};
    for (const change of changes) {
      if (change.field === "price") patch.price = Number(change.after);
      else patch[change.field] = String(change.after);
    }
    demo.updateItem(itemId, patch);
    current().readItems.add(itemId);
    if (changes.length > 0) current().detailReads.set(itemId, changes);
  },
  chooseDetailValue(registryId: string, itemId: string, field: DetailField, side: ShownSide) {
    const change = current().detailReads.get(itemId)?.find((c) => c.field === field);
    if (!change) return;
    const value = change[side];
    if (field === "price") demo.updateItem(itemId, { price: value == null ? null : Number(value) });
    else if (field === "title") demo.updateItem(itemId, { title: String(value ?? "") });
    else demo.updateItem(itemId, { image_url: value == null ? null : String(value) });
  },
  setPriceChecks(itemId: string, on: boolean) {
    const off = (current().priceChecksOff ??= new Set());
    if (on) off.delete(itemId);
    else off.add(itemId);
  },
  finishDetailReview(_registryId: string, itemIds: string[]) {
    for (const id of itemIds) current().detailReads.delete(id);
  },
  /** "Mark as gifted", as the website's recordGift saves it. */
  recordGift(registryId: string, itemId: string, input: RecordedGiftInput) {
    const item = listFor(registryId).items.find((i) => i.id === itemId);
    if (!item) throw new Error("That item isn't in the demo.");
    const gifts = current().gifts.get(registryId) ?? [];
    const onItem = gifts.filter((g) => g.registry_item_id === itemId);
    const checked = checkRecordedGift(input, leftToMarkGifted(item, onItem));
    if ("error" in checked) throw new Error(checked.error);
    const { gift } = checked;
    const saved: Gift = {
      id: newId("gift"),
      buyer_name: gift.name,
      buyer_email: gift.email,
      quantity: gift.quantity,
      amount: null,
      status: "purchased",
      reserved_until: null,
      message: gift.note,
      created_at: new Date().toISOString(),
      registry_item_id: itemId,
      cash_fund_id: null,
      for_title: item.title,
      kind: "item",
      item_price: item.price,
      item_bought_by_owner: item.is_parent_purchased,
      recorded: true,
    };
    current().gifts.set(registryId, [saved, ...gifts]);
    // A gift on an item the owner bought covers it and leaves its count alone.
    if (!item.is_parent_purchased) {
      setItems(registryId, (items) =>
        items.map((i) => (i.id === itemId ? { ...i, quantity_fulfilled: i.quantity_fulfilled + gift.quantity } : i))
      );
    }
  },
  /** "Edit gift details", as the website's updateGift saves it. */
  updateGift(registryId: string, giftId: string, input: GiftEditInput) {
    const gifts = current().gifts.get(registryId) ?? [];
    const gift = gifts.find((g) => g.id === giftId);
    const item = listFor(registryId).items.find((i) => i.id === gift?.registry_item_id);
    if (!gift || !item) throw new Error("That gift isn't in the demo.");
    const onItem = gifts.filter((g) => g.registry_item_id === item.id);
    const checked = checkGiftEdit(gift, input, { most: mostForGift(gift, leftToMarkGifted(item, onItem)) });
    if ("error" in checked) throw new Error(checked.error);
    const { edit } = checked;
    current().gifts.set(
      registryId,
      gifts.map((g) =>
        g.id === giftId
          ? {
              ...g,
              buyer_name: edit.name,
              buyer_email: edit.email,
              quantity: edit.quantity,
              message: edit.note,
              created_at: edit.givenAt ?? g.created_at,
            }
          : g
      )
    );
    if (!item.is_parent_purchased) {
      const more = edit.quantity - gift.quantity;
      setItems(registryId, (items) =>
        items.map((i) => (i.id === item.id ? { ...i, quantity_fulfilled: Math.max(0, i.quantity_fulfilled + more) } : i))
      );
    }
  },
  cancelGift(registryId: string, giftId: string) {
    const gifts = current().gifts.get(registryId) ?? [];
    const gift = gifts.find((g) => g.id === giftId);
    current().gifts.set(
      registryId,
      gifts.map((g) => (g.id === giftId ? { ...g, status: "cancelled" } : g))
    );
    if (gift?.registry_item_id) {
      setItems(registryId, (items) =>
        items.map((i) =>
          // A gift toward an item the owner bought never added to its count.
          i.id === gift.registry_item_id && !i.is_parent_purchased
            ? { ...i, quantity_fulfilled: Math.max(0, i.quantity_fulfilled - gift.quantity) }
            : i
        )
      );
    }
  },
  createRegistry(
    input: {
      title: string;
      registry_type: Registry["registry_type"];
      event_type: Registry["event_type"];
      event_date: string | null;
      description: string | null;
      visibility: ListVisibility;
    },
    withBabyCategories: boolean
  ) {
    const id = newId("registry");
    const header = startingHeader(input.registry_type ?? "baby", input.event_type ?? null);
    const registry: Registry = {
      id,
      owner_id: DEMO_USER_ID,
      title: input.title,
      slug: id,
      event_date: input.event_date,
      ...visibilityColumns(input.visibility),
      description: input.description,
      photo_url: null,
      registry_type: input.registry_type,
      event_type: input.event_type,
      honoree_names: null,
      created_at: new Date().toISOString(),
      // As insertRegistry on the website: the occasion picks the first header.
      ...(header && { settings: { [HEADER_SETTING]: header } }),
    };
    current().lists.set(id, {
      registry,
      categories: (withBabyCategories ? BABY_CATEGORIES : []).map((name, index) => ({
        id: newId("cat"),
        registry_id: id,
        name,
        sort_order: index,
      })),
      items: [],
      funds: [],
      suggestions: [],
    });
    current().gifts.set(id, []);
    return { id };
  },
  updateRegistry(registryId: string, patch: Partial<Registry>) {
    setList(registryId, (list) => ({ ...list, registry: { ...list.registry, ...patch } }));
  },
  updateSettings(registryId: string, patch: Record<string, unknown>) {
    setList(registryId, (list) => ({
      ...list,
      registry: { ...list.registry, settings: { ...(list.registry.settings ?? {}), ...patch } },
    }));
  },
  registryDeletionSummary(registryId: string): RegistryDeletionSummary {
    const list = listFor(registryId);
    return {
      deletedItems: list.items.length,
      movedItems: 0,
      placedItems: 0,
      funds: list.funds.length,
      gifts: giftsFor(registryId).filter((g) => g.status !== "cancelled").length,
    };
  },
  deleteRegistry(registryId: string) {
    current().lists.delete(registryId);
    current().gifts.delete(registryId);
  },
  createCategory(registryId: string, name: string): Category {
    const list = listFor(registryId);
    const category: Category = { id: newId("cat"), registry_id: registryId, name, sort_order: list.categories.length };
    setList(registryId, (l) => ({ ...l, categories: [...l.categories, category] }));
    return category;
  },
  /** "Sort into categories", as src/lib/actions/categories.ts does it. */
  sortIntoCategories(registryId: string) {
    const list = listFor(registryId);
    const loose = list.items.filter((i) => !i.category_id || !list.categories.some((c) => c.id === i.category_id));
    const plan = sortPlan(loose, list.categories);
    const ids = new Map<string, string>();
    const added: string[] = [];
    for (const name of plan.newNames) {
      const category = demo.createCategory(registryId, name);
      ids.set(`${PLANNED_CATEGORY_PREFIX}${name}`, category.id);
      added.push(category.id);
    }
    const moved = plan.assignments.map((a) => ({ itemId: a.itemId, categoryId: ids.get(a.categoryId) ?? a.categoryId, placed: false }));
    const to = new Map(moved.map((m) => [m.itemId, m.categoryId]));
    setItems(registryId, (items) => items.map((i) => (to.has(i.id) ? { ...i, category_id: to.get(i.id)! } : i)));
    return { sorted: moved.length, added: added.length, undo: { moved, added } };
  },
  undoCategorySort(registryId: string, undo: { moved: { itemId: string; categoryId: string }[]; added: string[] }) {
    const from = new Map(undo.moved.map((m) => [m.itemId, m.categoryId]));
    setItems(registryId, (items) => items.map((i) => (from.get(i.id) === i.category_id ? { ...i, category_id: null } : i)));
    setList(registryId, (l) => ({
      ...l,
      categories: l.categories.filter((c) => !undo.added.includes(c.id) || l.items.some((i) => i.category_id === c.id)),
    }));
  },
  renameCategory(registryId: string, categoryId: string, name: string) {
    setList(registryId, (l) => ({
      ...l,
      categories: l.categories.map((c) => (c.id === categoryId ? { ...c, name } : c)),
    }));
  },
  deleteCategory(registryId: string, categoryId: string) {
    setList(registryId, (l) => ({
      ...l,
      categories: l.categories.filter((c) => c.id !== categoryId),
      items: l.items.map((i) => (i.category_id === categoryId ? { ...i, category_id: null } : i)),
    }));
  },
  saveFund(
    registryId: string,
    fundId: string | null,
    input: { title: string; description: string; goalAmount: number | null; checklistEntry?: string },
  ) {
    const values = {
      title: input.title.trim(),
      description: input.description.trim() || null,
      goal_amount: input.goalAmount && input.goalAmount > 0 ? input.goalAmount : null,
      ...(input.checklistEntry && !fundId ? { checklist_entry: input.checklistEntry } : {}),
    };
    setList(registryId, (l) => ({
      ...l,
      funds: fundId
        ? l.funds.map((f) => (f.id === fundId ? { ...f, ...values } : f))
        : [...l.funds, { id: newId("fund"), registry_id: registryId, current_amount: 0, ...values }],
    }));
  },
  setFundChecklistEntry(registryId: string, fundId: string, entry: string | null) {
    setList(registryId, (l) => ({ ...l, funds: l.funds.map((f) => (f.id === fundId ? { ...f, checklist_entry: entry } : f)) }));
  },
  deleteFund(registryId: string, fundId: string) {
    setList(registryId, (l) => ({ ...l, funds: l.funds.filter((f) => f.id !== fundId) }));
    current().gifts.set(registryId, (current().gifts.get(registryId) ?? []).filter((g) => g.cash_fund_id !== fundId));
  },
  deleteSuggestion(registryId: string, suggestionId: string) {
    setList(registryId, (l) => ({ ...l, suggestions: l.suggestions.filter((s) => s.id !== suggestionId) }));
  },
  answerSuggestion(registryId: string, suggestionId: string, action: "add" | "accept" | "decline") {
    const list = listFor(registryId);
    const suggestion = list.suggestions.find((s) => s.id === suggestionId);
    if (!suggestion) return;
    const status = ({ add: "added", accept: "accepted", decline: "declined" } as const)[action];
    setList(registryId, (l) => ({
      ...l,
      suggestions: l.suggestions.map((s) => (s.id === suggestionId ? { ...s, status } : s)),
    }));
    if (action === "add") {
      demo.addItem(registryId, {
        title: suggestion.title,
        external_url: suggestion.external_url,
        image_url: null,
        price: suggestion.price,
        quantity_needed: 1,
        quantity_fulfilled: 0,
        category_id: null,
        is_essential: false,
        is_parent_purchased: false,
        is_open_to_used: false,
        minimum_condition: null,
        notes: suggestion.notes,
      });
    }
  },
};
