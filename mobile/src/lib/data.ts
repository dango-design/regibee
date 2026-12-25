// Reading and changing lists, as the signed-in user. The home screen and a
// list's screen load what the website's pages load (src/lib/dashboard-page.ts
// and src/lib/list-page.ts on the website), and changes run the website's own
// server actions (src/lib/actions/registry.ts), through src/lib/api.ts. So the
// app counts the same items, including ones placed on several lists, and
// follows the same rules.

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

import { SUSPENDED_SIGN_IN, isSuspendedError } from "@shared/suspensions";
import type { DashboardData } from "@shared/dashboard-page-types";
import type { DetailField, ShownSide } from "@shared/item-details";
import type { LinkSide } from "@shared/link-swaps";
import type { ListPageData, ListPagePurchase } from "@shared/list-page-types";
import { profileAudienceFields, type ListVisibility, type ProfileAudience } from "@shared/list-access";
import { FUNDS_POSITION_SETTING, HIDDEN_GIFTS_DELETE_WARNING, type FundsPosition, type GiftEditInput, type RecordedGiftInput } from "@shared/gifts";
import { DESIGN_SETTING, headerFromDesign, storeListDesign, type ListDesign } from "@shared/list-design";
import { HEADER_SETTING } from "@shared/list-headers";
import { UPDATES_SHOWN } from "@shared/home-feed";
import { orderLists } from "@shared/list-order";
import { moveInOrder, type DropTarget } from "@shared/manual-order";

import { act, ApiError, form, loadPage, runAction } from "@/lib/api";
import { useSession } from "@/lib/auth";
import { demo, isDemo } from "@/lib/demo";
import { supabase } from "@/lib/supabase";
import type {
  CashFund,
  Category,
  EventType,
  Gift,
  Item,
  ItemInput,
  Registry,
  RegistryDetail,
  RegistrySummary,
  RegistryType,
  UsedCondition,
} from "@/lib/types";

export const keys = {
  dashboard: (userId: string) => ["dashboard", userId] as const,
  registry: (id: string) => ["registry", id] as const,
};

// ---------------------------------------------------------------------------
// The home screen
// ---------------------------------------------------------------------------

async function fetchDashboard(): Promise<DashboardData> {
  if (isDemo()) return demoDashboard();
  const data = await loadPage<DashboardData>("dashboard");
  if (!data) throw new ApiError("You're signed out. Sign in again.");
  return data;
}

/**
 * Home in the demo: its lists and their updates from the phone (src/lib/demo.ts),
 * and Coming up, follow requests, RSVPs, friends' new items and birthdays
 * from the website's demo (demoHome in src/lib/demo-app-loaders.ts there).
 * Without the website's part, Home still shows the lists.
 */
async function demoDashboard(): Promise<DashboardData> {
  const local = demo.dashboard();
  const home = await loadPage<Partial<DashboardData>>("demoHome").catch(() => null);
  if (!home) return local;
  const updates = [...(local.updates ?? []), ...(home.updates ?? [])]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, UPDATES_SHOWN);
  return {
    ...local,
    upcomingEvents: home.upcomingEvents ?? [],
    followRequests: home.followRequests ?? [],
    followRequestCount: home.followRequestCount ?? 0,
    followingUpdates: home.followingUpdates ?? [],
    birthdays: home.birthdays ?? [],
    updates,
  };
}

/** The home screen: the user's lists, the ones they help manage, and its notices. */
export function useDashboard() {
  const { userId } = useSession();
  return useQuery({
    queryKey: keys.dashboard(userId),
    queryFn: fetchDashboard,
    enabled: Boolean(userId),
  });
}

/** Every list on Home and the Gift lists tab, in the person's order. Older servers send no `lists`. */
export function homeLists(data: DashboardData): RegistrySummary[] {
  return data.lists ?? [...data.owned, ...data.shared];
}

/**
 * Saves the order of the lists on Home and the Gift lists tab (listOrder.setListOrder on
 * the website). The screen shows the new order straight away, and goes back
 * if it doesn't save.
 */
export function useSaveListOrder() {
  const { userId } = useSession();
  const queryClient = useQueryClient();
  const key = keys.dashboard(userId);
  return useMutation({
    mutationFn: async (ids: string[]) => {
      if (isDemo()) return demo.setListOrder(ids);
      await act("listOrder.setListOrder", ids);
    },
    onMutate: async (ids: string[]) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<DashboardData>(key);
      if (previous) queryClient.setQueryData<DashboardData>(key, { ...previous, lists: orderLists(homeLists(previous), ids) });
      return { previous };
    },
    onError: (_error, _ids, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
  });
}

/** Every list the user can add to: their own, then the ones they help manage. */
export function useRegistries() {
  const { userId } = useSession();
  return useQuery({
    queryKey: keys.dashboard(userId),
    queryFn: fetchDashboard,
    enabled: Boolean(userId),
    select: (data): RegistrySummary[] => [...data.owned, ...data.shared],
  });
}

// ---------------------------------------------------------------------------
// A list
// ---------------------------------------------------------------------------

function toGift(p: ListPagePurchase): Gift {
  return {
    id: p.id,
    buyer_name: p.buyer_name,
    buyer_email: p.buyer_email,
    quantity: p.quantity,
    amount: p.amount,
    status: p.status,
    reserved_until: p.reserved_until,
    message: p.message,
    created_at: p.created_at,
    registry_item_id: p.registry_item_id,
    cash_fund_id: p.cash_fund_id,
    hide_giver: Boolean(p.hide_giver),
    recorded: Boolean(p.recorded),
    thanks: p.thanks,
    kind: p.cash_fund_id ? "fund" : "item",
    for_title: p.item_title,
    item_price: p.registry_items?.price ?? null,
    item_bought_by_owner: Boolean(p.registry_items?.is_parent_purchased),
  };
}

/** The website's list page data, as the app's screens read it. */
export function fromListPage(data: ListPageData): RegistryDetail {
  const gifts = data.purchases.map(toGift);
  const registry = data.registry as unknown as Registry;
  return {
    registry,
    role: data.isOwner ? "owner" : "manager",
    categories: data.categories.map((c) => ({ ...c, registry_id: registry.id })),
    items: data.items.map((item) => ({
      ...item,
      minimum_condition: item.minimum_condition as UsedCondition | null,
      purchases: gifts
        .filter((g) => g.registry_item_id === item.id)
        .map(({ id, status, reserved_until, buyer_name, quantity, created_at, hide_giver, message, buyer_email, amount, recorded, thanks }) => ({
          id,
          status,
          reserved_until,
          buyer_name,
          quantity,
          created_at,
          hide_giver,
          message,
          buyer_email,
          amount,
          recorded,
          thanks,
        })),
    })),
    funds: data.funds.map((fund) => ({ ...fund, registry_id: registry.id })),
    gifts,
    suggestions: data.suggestions,
    pendingSuggestions: data.pendingSuggestionCount,
    reservationsHidden: data.hideReservations,
    revealedCount: data.revealInfo?.revealedCount,
    nextReveal: data.revealInfo?.next ?? null,
    turnedOnByExchange: data.turnedOnByExchange,
    // Older servers send neither.
    turnedOnByEvent: data.turnedOnByEvent ?? false,
    giftCheckInDue: data.giftCheckInDue ?? false,
    giftVisibility: data.giftVisibility,
    linkedEvents: data.linkedEvents,
    showChecklist: data.showChecklist,
    checklistProgress: data.checklistProgress,
    linkedRegistries: data.linkedRegistries ?? null,
    registryLinkStores: data.storesWithRegistryLinks ?? [],
    plainLinkGroups: data.plainLinkGroups,
    perkRows: data.perkRows,
    perkEmails: data.perkEmails,
    readyPerkCount: data.readyPerkCount,
    zipCode: data.zipCode ?? null,
    // Older servers send neither.
    askForZip: data.askForZip ?? false,
    setup: data.setup ?? null,
    canPlanEvents: data.canPlanEvents,
    eventPromptDismissed: data.eventPromptDismissed,
    showPlanEventButton: data.showPlanEventButton,
    ownerLists: data.ownerLists ?? [],
    missingDetails: data.missingDetails ?? [],
    detailReview: data.detailReview ?? [],
    // Older servers send none of these.
    linkReview: data.linkReview ?? [],
    elfsterSync: data.elfsterSync ?? null,
    giftProfile: data.giftProfile ?? null,
    giftProfileName: data.giftProfileName ?? "this list's owner",
    noteFrom: data.noteFrom ?? null,
  };
}

async function fetchRegistry(id: string): Promise<RegistryDetail> {
  if (isDemo()) return demo.registry(id);
  const data = await loadPage<ListPageData>("listPage", id);
  if (!data) throw new ApiError("This list is gone, or you don't help manage it anymore.");
  return fromListPage(data);
}

export function useRegistry(id: string | undefined) {
  const { userId } = useSession();
  return useQuery({
    queryKey: keys.registry(id ?? ""),
    queryFn: () => fetchRegistry(id!),
    enabled: Boolean(id && userId),
  });
}

// ---------------------------------------------------------------------------
// Changes
// ---------------------------------------------------------------------------

function cleanInput(input: ItemInput) {
  const quantity = Math.max(1, Math.round(input.quantity_needed) || 1);
  return {
    title: input.title.trim(),
    external_url: input.external_url?.trim() || null,
    image_url: input.image_url?.trim() || null,
    price: input.price != null && Number.isFinite(input.price) && input.price > 0 ? input.price : null,
    quantity_needed: quantity,
    category_id: input.category_id,
    is_essential: input.is_essential,
    is_open_to_used: input.is_open_to_used,
    minimum_condition: input.is_open_to_used ? (input.minimum_condition ?? "like-new") : null,
    notes: input.notes?.trim() || null,
    gtin: input.gtin ?? null,
    // Only when adding from the checklist, so saving an edit leaves it alone.
    ...(input.checklist_entry ? { checklist_entry: input.checklist_entry } : {}),
    // Only when the editor changed it, so a save never touches a pick it didn't change.
    ...(input.gift_art !== undefined ? { gift_art: input.gift_art } : {}),
  };
}

/** The website's add and edit item dialogs send these fields. */
function itemForm(values: ReturnType<typeof cleanInput>, bought?: boolean) {
  return form({
    title: values.title,
    categoryId: values.category_id ?? "",
    externalUrl: values.external_url ?? "",
    imageUrl: values.image_url ?? "",
    price: values.price != null ? String(values.price) : "",
    quantityNeeded: String(values.quantity_needed),
    isEssential: String(values.is_essential),
    ...(bought === undefined ? {} : { isParentPurchased: String(bought) }),
    isOpenToUsed: String(values.is_open_to_used),
    minimumCondition: values.minimum_condition ?? "",
    notes: values.notes ?? "",
    // Without one, the server keeps the saved barcode if the link stays.
    gtin: values.gtin ?? "",
    // Only when adding from the baby checklist. Editing changes it with
    // useSetChecklistEntry instead.
    ...(values.checklist_entry ? { checklistEntry: values.checklist_entry } : {}),
    // A picture's key, or "" to go back to the guess (@shared/gift-art).
    ...(values.gift_art !== undefined ? { giftArt: values.gift_art ?? "" } : {}),
  });
}

/** Updates the cached list right away, so the screen changes before the save finishes. */
function patchCached(queryClient: QueryClient, registryId: string, change: (detail: RegistryDetail) => RegistryDetail) {
  const key = keys.registry(registryId);
  const previous = queryClient.getQueryData<RegistryDetail>(key);
  if (previous) queryClient.setQueryData<RegistryDetail>(key, change(previous));
  return previous;
}

function useRefresh() {
  const queryClient = useQueryClient();
  return (registryId?: string) =>
    Promise.all([
      // An item can be on several lists, so every list may have changed.
      registryId
        ? queryClient.invalidateQueries({ queryKey: ["registry"] })
        : Promise.resolve(),
      queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      queryClient.invalidateQueries({ queryKey: ["saved"] }),
      // The list as guests see it, which may be open under this screen ("Edit list").
      queryClient.invalidateQueries({ queryKey: ["public-list"] }),
      // Gifts from lists are in the gift history, with their thanks.
      queryClient.invalidateQueries({ queryKey: ["gift-history"] }),
    ]);
}

/** Runs a change and rolls the cached list back if it fails. */
function useListChange<V>(
  registryIdOf: (variables: V) => string,
  run: (variables: V) => Promise<unknown>,
  optimistic?: (detail: RegistryDetail, variables: V) => RegistryDetail,
) {
  const queryClient = useQueryClient();
  const refresh = useRefresh();
  return useMutation({
    mutationFn: run,
    onMutate: (variables: V) =>
      optimistic ? { previous: patchCached(queryClient, registryIdOf(variables), (d) => optimistic(d, variables)) } : {},
    onError: (_error, variables, context) => {
      if (context && "previous" in context && context.previous) {
        queryClient.setQueryData(keys.registry(registryIdOf(variables)), context.previous);
      }
    },
    onSettled: (_data, _error, variables) => refresh(registryIdOf(variables)),
  });
}

export function useAddItem() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ registryId, input }: { registryId: string; input: ItemInput }) => {
      const values = cleanInput(input);
      const bought = input.is_parent_purchased;
      if (isDemo()) {
        return demo.addItem(registryId, {
          ...values,
          is_parent_purchased: bought,
          quantity_fulfilled: bought ? values.quantity_needed : 0,
        });
      }
      const result = await act<{ id?: string }>("registry.addRegistryItem", registryId, itemForm(values, bought));
      return { id: result?.id ?? "", title: values.title };
    },
    onSuccess: (_data, { registryId }) => refresh(registryId),
  });
}

export function useUpdateItem() {
  return useListChange<{ item: Item; input: ItemInput }>(
    ({ item }) => item.registry_id,
    async ({ item, input }) => {
      const values = cleanInput(input);
      const cover = coverChange(item, input);
      if (isDemo()) {
        const boughtChanged = input.is_parent_purchased !== item.is_parent_purchased;
        demo.updateItem(item.id, {
          ...values,
          is_parent_purchased: input.is_parent_purchased,
          quantity_fulfilled: boughtChanged ? (input.is_parent_purchased ? values.quantity_needed : 0) : item.quantity_fulfilled,
          ...boughtPatch(input),
        });
        return;
      }
      // The website's edit dialog saves the details, then the bought box if it
      // changed, then whether guests can cover it.
      await act("registry.updateRegistryItem", item.id, item.registry_id, itemForm(values));
      if (input.is_parent_purchased !== item.is_parent_purchased) {
        await act("registry.toggleParentPurchased", item.id, item.registry_id, input.is_parent_purchased);
      }
      if (cover !== null) {
        await act("registry.setBoughtItemChoice", item.id, item.registry_id, { guestsCanCover: cover });
      }
    },
    (detail, { item, input }) => ({
      ...detail,
      items: detail.items.map((i) =>
        i.id === item.id
          ? { ...i, ...cleanInput(input), is_parent_purchased: input.is_parent_purchased, ...boughtPatch(input) }
          : i
      ),
    })
  );
}

/**
 * The new "guests can cover it" choice an edit saves, or null to leave it.
 * It only applies while the item stays bought: unmarking resets it, as the
 * database does.
 */
function coverChange(item: Item, input: ItemInput): boolean | null {
  if (!input.is_parent_purchased || input.guests_can_cover === undefined || item.marked_gifted) return null;
  return input.guests_can_cover === (item.guests_can_cover !== false) ? null : input.guests_can_cover;
}

/** The bought choices as the list shows them after an edit. Unmarking puts them back. */
function boughtPatch(input: ItemInput): Partial<Item> {
  if (!input.is_parent_purchased) return { guests_can_cover: true, marked_gifted: false };
  return input.guests_can_cover === undefined ? {} : { guests_can_cover: input.guests_can_cover };
}

async function setBoughtMyself(item: Item, bought: boolean) {
  if (isDemo()) {
    demo.updateItem(item.id, {
      is_parent_purchased: bought,
      quantity_fulfilled: bought ? item.quantity_needed : 0,
      ...(bought ? {} : { guests_can_cover: true, marked_gifted: false }),
    });
    return;
  }
  // A database trigger corrects quantity_fulfilled, so unmarking keeps guests'
  // gifts counted (supabase/migrations/20261113213004_gift_counts.sql).
  // Marking it here adds the list's estimated sales tax to the price, as the
  // item form does, and unmarking it here takes that tax off again, as the
  // website's "…" menu does.
  if (bought) {
    const result = await act<{ tax?: BoughtTax }>("registry.toggleParentPurchased", item.id, item.registry_id, true, {
      addTax: true,
    });
    if (result?.tax) taxAddedHere.set(item.id, result.tax);
    else taxAddedHere.delete(item.id);
  } else {
    await act("registry.toggleParentPurchased", item.id, item.registry_id, false, {
      removeTax: taxAddedHere.get(item.id) ?? null,
    });
    taxAddedHere.delete(item.id);
  }
}

/** What `toggleParentPurchased` added to a price (src/lib/actions/registry.ts). */
type BoughtTax = { priceBeforeTax: number; priceWithTax: number; taxRate: number };

/** Sales tax a quick "bought it myself" added, by item id, until it's unmarked. */
const taxAddedHere = new Map<string, BoughtTax>();

/** Quick changes from a list row: most wanted, bought it myself. */
export function useToggleItem() {
  return useListChange<{ item: Item; field: "is_essential" | "is_parent_purchased" }>(
    ({ item }) => item.registry_id,
    async ({ item, field }) => {
      if (field === "is_parent_purchased") return setBoughtMyself(item, !item.is_parent_purchased);
      if (isDemo()) return demo.updateItem(item.id, { is_essential: !item.is_essential });
      // The website changes it with the rest of the item's details. On its
      // own it's one column the access rules let the list's owner change.
      const { data, error } = await supabase
        .from("registry_items")
        .update({ is_essential: !item.is_essential })
        .eq("id", item.id)
        .select("id");
      if (error) throw error;
      if (!data || data.length === 0) throw new ApiError("Only the list's owner can change this item.");
    },
    (detail, { item, field }) => ({
      ...detail,
      items: detail.items.map((i) => {
        if (i.id !== item.id) return i;
        if (field === "is_essential") return { ...i, is_essential: !i.is_essential };
        const bought = !i.is_parent_purchased;
        // Unmarking puts the choices back, as the database does.
        return {
          ...i,
          is_parent_purchased: bought,
          quantity_fulfilled: bought ? i.quantity_needed : 0,
          ...(bought ? {} : { guests_can_cover: true, marked_gifted: false }),
        };
      }),
    })
  );
}

/**
 * For an item the owner bought: whether guests can cover it, and whether it
 * counts as gifted, as the website's item card sets them (@shared/gifts).
 */
export function useSetBoughtChoice() {
  return useListChange<{ item: Item; choice: { guestsCanCover?: boolean; markedGifted?: boolean } }>(
    ({ item }) => item.registry_id,
    async ({ item, choice }) => {
      const patch = boughtChoicePatch(choice);
      if (isDemo()) return demo.updateItem(item.id, patch);
      await act("registry.setBoughtItemChoice", item.id, item.registry_id, choice);
    },
    (detail, { item, choice }) => ({
      ...detail,
      items: detail.items.map((i) => (i.id === item.id ? { ...i, ...boughtChoicePatch(choice) } : i)),
    })
  );
}

function boughtChoicePatch(choice: { guestsCanCover?: boolean; markedGifted?: boolean }): Partial<Item> {
  return {
    ...(choice.guestsCanCover === undefined ? {} : { guests_can_cover: choice.guestsCanCover }),
    ...(choice.markedGifted === undefined ? {} : { marked_gifted: choice.markedGifted }),
  };
}

/**
 * "Mark as gifted": a manager says an item was given and who gave it, as the
 * website's item card does (src/components/mark-gifted-dialog.tsx). It's saved
 * as a gift, and nobody is emailed. Removing it is useCancelGift.
 */
export function useRecordGift() {
  return useListChange<{ item: Item; registryId: string; input: RecordedGiftInput }>(
    ({ registryId }) => registryId,
    async ({ item, registryId, input }) => {
      if (isDemo()) return demo.recordGift(registryId, item.id, input);
      await act("registry.recordGift", item.id, registryId, input);
    }
  );
}

/**
 * Moves an item on its list: to a new place in the list's order, which
 * guests see too, and to another category when `categoryId` is given (null
 * for Other). The website's list page saves its drags the same way
 * (itemOrder.moveListItem).
 */
export function useMoveItem() {
  return useListChange<{ registryId: string; itemId: string; target: DropTarget; categoryId?: string | null }>(
    ({ registryId }) => registryId,
    async ({ registryId, itemId, target, categoryId }) => {
      if (isDemo()) return demo.moveItem(registryId, itemId, target, categoryId);
      // Left out, not null, when the category stays: null means Other.
      await act("itemOrder.moveListItem", registryId, itemId, target, ...(categoryId === undefined ? [] : [categoryId]));
    },
    (detail, { itemId, target, categoryId }) => {
      const byId = new Map(detail.items.map((i) => [i.id, i]));
      return {
        ...detail,
        items: moveInOrder(
          detail.items.map((i) => i.id),
          itemId,
          target
        ).map((id) => {
          const item = byId.get(id)!;
          return id === itemId && categoryId !== undefined ? { ...item, category_id: categoryId } : item;
        }),
      };
    }
  );
}

/**
 * Where an item stays in its list's order: before the item after it, or at
 * the end. Changing only its category passes this, so it keeps its place.
 */
export function placeOf(detail: RegistryDetail, itemId: string): DropTarget {
  const index = detail.items.findIndex((i) => i.id === itemId);
  const next = index >= 0 ? detail.items[index + 1] : undefined;
  return next ? { before: next.id } : { end: true };
}

/**
 * Takes an item off this list, as the website does: an item that's also on
 * the owner's other lists stays on them. Only an item on no other list is
 * deleted, with guests' gifts on it.
 */
export function useDeleteItem() {
  return useListChange<Item>(
    (item) => item.registry_id,
    async (item) => {
      if (isDemo()) return demo.deleteItem(item.id);
      await act("registry.deleteRegistryItem", item.id, item.registry_id);
    },
    (detail, item) => ({ ...detail, items: detail.items.filter((i) => i.id !== item.id) })
  );
}

/**
 * "Add to another list" on the edit item form: the item goes on another of
 * the owner's lists as well, and stays on this one.
 */
export function useAddItemToList() {
  return useListChange<{ item: Item; listId: string; listTitle: string }>(
    ({ item }) => item.registry_id,
    async ({ item, listId }) => {
      if (isDemo()) return demo.addItemToList(item.id, listId);
      // The list it's added from, so it can go under a category with the same name on the new list.
      return act("saved.addItemsToList", [item.id], listId, item.registry_id);
    },
    (detail, { item, listId, listTitle }) => ({
      ...detail,
      items: detail.items.map((i) =>
        i.id === item.id
          ? { ...i, otherLists: [...(i.otherLists ?? []), listTitle], otherListIds: [...(i.otherListIds ?? []), listId] }
          : i
      ),
    })
  );
}

/** "Move to another list": the item leaves this list and goes on the other one, with its gifts. */
export function useMoveItemToList() {
  return useListChange<{ item: Item; listId: string }>(
    ({ item }) => item.registry_id,
    async ({ item, listId }) => {
      if (isDemo()) return demo.moveItemToList(item.id, item.registry_id, listId);
      await act("saved.moveItemToList", item.id, item.registry_id, listId);
    },
    (detail, { item }) => ({ ...detail, items: detail.items.filter((i) => i.id !== item.id) })
  );
}

/** "A and B", or "A, B and 2 more", as the website's edit dialog names an item's other lists. */
export function listNames(titles: string[]): string {
  if (titles.length <= 2) return titles.join(" and ");
  return `${titles[0]}, ${titles[1]} and ${titles.length - 2} more`;
}

/** The confirmation the website's edit dialog shows before taking an item off a list. */
export function removeItemWording(item: Pick<Item, "title" | "otherLists" | "giftsHidden">) {
  const others = item.otherLists ?? [];
  if (others.length === 0) {
    // The owner can't see whether anyone reserved it, so it says what happens if someone did.
    const message = item.giftsHidden ? HIDDEN_GIFTS_DELETE_WARNING : "This cannot be undone.";
    return { title: `Delete “${item.title}”?`, message, button: "Remove item" };
  }
  return {
    title: `Remove “${item.title}” from this list?`,
    message: `It stays on ${listNames(others)}.`,
    button: "Remove from list",
  };
}

export function useCancelGift(registryId: string) {
  return useListChange<Pick<Gift, "id">>(
    () => registryId,
    async (gift) => {
      if (isDemo()) return demo.cancelGift(registryId, gift.id);
      // The website's action, so the guest gets the same email as when the
      // website cancels it. The database checks that the caller manages the
      // registry (016_rpc_caller_from_auth_uid.sql).
      await act("registry.cancelReservation", gift.id, registryId);
    },
    (detail, gift) => ({
      ...detail,
      gifts: detail.gifts.map((g) => (g.id === gift.id ? { ...g, status: "cancelled" } : g)),
    })
  );
}

/** Fixes a gift's details, as the website's item dialog does (src/components/item-gifts.tsx). Nobody is emailed. */
export function useUpdateGift(registryId: string) {
  return useListChange<{ gift: Pick<Gift, "id">; input: GiftEditInput }>(
    () => registryId,
    async ({ gift, input }) => {
      if (isDemo()) return demo.updateGift(registryId, gift.id, input);
      await act("registry.updateGift", gift.id, registryId, input);
    }
  );
}

/** Thanks someone for a gift, as the website does (src/components/gift-thanks.tsx). They get an email. */
export function useSayThanks(registryId: string) {
  return useListChange<{ gift: Pick<Gift, "id">; body: string }>(
    () => registryId,
    async ({ gift, body }) => {
      await act("giftThanks.sendGiftThanks", gift.id, registryId, { body });
    }
  );
}

export interface NewRegistryInput {
  title: string;
  registryType: RegistryType;
  eventType: EventType | null;
  eventDate: string | null;
  visibility: ListVisibility;
  /** Who sees it on the owner's profile. */
  profileAudience: ProfileAudience;
  description: string;
  venmo: string;
  paypal: string;
  zelle: string;
  zipCode: string;
}

/** The id at the end of a page the website would go to: /dashboard/registry/<id>. */
function idFromRedirect(path: string | undefined, prefix: string) {
  return path?.startsWith(prefix) ? path.slice(prefix.length).split(/[/?#]/)[0] || null : null;
}

export function useCreateRegistry() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (input: NewRegistryInput) => {
      if (isDemo()) {
        return demo.createRegistry(
          {
            title: input.title.trim(),
            registry_type: input.registryType,
            event_type: input.registryType === "personal" ? input.eventType : null,
            event_date: input.eventDate,
            description: input.description.trim() || null,
            visibility: input.visibility,
          },
          input.registryType === "baby"
        );
      }
      // The website's create form (src/components/create-registry-form.tsx)
      // sends the same fields. The server makes the link and, for baby lists,
      // the 10 starting categories.
      const { redirect } = await runAction("registry.createRegistry", form({
        title: input.title.trim(),
        registryType: input.registryType,
        eventType: input.registryType === "personal" ? (input.eventType ?? "") : "",
        eventDate: input.eventDate ?? "",
        description: input.description.trim(),
        visibility: input.visibility,
        ...profileAudienceFields(input.profileAudience, input.visibility),
        venmo: input.venmo.trim(),
        paypal: input.paypal.trim(),
        zelle: input.zelle.trim(),
        zipCode: input.zipCode.trim(),
        // Sales tax is added to what the owner buys when there's a zip code, as on the website.
        taxEnabled: String(Boolean(input.zipCode.trim())),
      }));
      const id = idFromRedirect(redirect, "/dashboard/registry/");
      if (!id) throw new ApiError("Your list was made, but we couldn't open it. Pull down on your lists to refresh.");
      return { id };
    },
    onSuccess: () => refresh(),
  });
}

/** What "Sort into categories" changed, so Undo can put it back (src/lib/actions/categories.ts). */
export interface CategorySortUndo {
  moved: { itemId: string; categoryId: string; placed: boolean }[];
  added: string[];
}

/** Puts the list's items with no category into the ones that fit, as the website's button does. */
export function useSortIntoCategories(registryId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<{ sorted: number; added: number; undo: CategorySortUndo }> => {
      if (isDemo()) return demo.sortIntoCategories(registryId);
      const result = await act<{ sorted?: number; added?: number; undo?: CategorySortUndo }>(
        "categories.sortIntoCategories",
        registryId
      );
      return { sorted: result.sorted ?? 0, added: result.added ?? 0, undo: result.undo ?? { moved: [], added: [] } };
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.registry(registryId) }),
  });
}

/** Puts back what useSortIntoCategories changed. */
export function useUndoCategorySort(registryId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (undo: CategorySortUndo) => {
      if (isDemo()) return demo.undoCategorySort(registryId, undo);
      await act("categories.undoCategorySort", registryId, undo);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.registry(registryId) }),
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ registryId, name }: { registryId: string; name: string }): Promise<Category> => {
      if (isDemo()) return demo.createCategory(registryId, name.trim());
      const result = await act<{ category: Omit<Category, "registry_id"> }>("registry.createCategory", registryId, name.trim());
      return { ...result.category, registry_id: registryId };
    },
    onSuccess: (_data, { registryId }) => queryClient.invalidateQueries({ queryKey: keys.registry(registryId) }),
  });
}

/** The estimated price with sales tax, for what the owner bought, as the website's add dialog adds it. */
export async function estimateTax(zipCode: string, price: number) {
  if (isDemo()) return null;
  return act<{ priceWithTax: string; taxRate: number } | null>("tax.estimateTax", zipCode, price);
}

/**
 * Saves the zip code from the item form's sales tax prompt to the list, and
 * answers with the tax on the price, as the website's dialogs do
 * (registry.saveTaxZip). `tax` is null with no price, or no sales tax there.
 */
export async function saveTaxZip(registryId: string, zipCode: string, price: number | null) {
  type Saved = { error: string } | { error: null; zipCode: string; tax: { priceWithTax: string; taxRate: number } | null };
  if (isDemo()) return { error: null, zipCode, tax: null } as Saved;
  return act<Saved>("registry.saveTaxZip", registryId, zipCode, price);
}

// ---------------------------------------------------------------------------
// Gift funds
// ---------------------------------------------------------------------------

export interface FundInput {
  title: string;
  description: string;
  goalAmount: number | null;
  /** On a new fund only: the list's payment methods, saved with it, replacing all three. */
  paymentMethods?: { venmo: string; paypal: string; zelle: string };
  /** On a new fund from the baby checklist, such as Diaper Fund: the entry it counts for. */
  checklistEntry?: string;
}

function fundForm(input: FundInput) {
  const methods = input.paymentMethods;
  return form({
    title: input.title.trim(),
    description: input.description.trim(),
    goalAmount: input.goalAmount != null && input.goalAmount > 0 ? String(input.goalAmount) : "",
    ...(input.checklistEntry ? { checklistEntry: input.checklistEntry } : {}),
    ...(methods
      ? { savePaymentMethods: "1", venmo: methods.venmo.trim(), paypal: methods.paypal.trim(), zelle: methods.zelle.trim() }
      : {}),
  });
}

/** Payment methods as the website saves them: an empty field is left out. */
function savedPaymentMethods(methods: NonNullable<FundInput["paymentMethods"]>) {
  return {
    venmo: methods.venmo.trim() || undefined,
    paypal: methods.paypal.trim() || undefined,
    zelle: methods.zelle.trim() || undefined,
  };
}

export function useSaveFund() {
  return useListChange<{ registryId: string; fund?: CashFund; input: FundInput }>(
    ({ registryId }) => registryId,
    async ({ registryId, fund, input }) => {
      if (isDemo()) {
        if (!fund && input.paymentMethods) demo.updateSettings(registryId, { payment_methods: savedPaymentMethods(input.paymentMethods) });
        return demo.saveFund(registryId, fund?.id ?? null, input);
      }
      if (fund) await act("registry.updateCashFund", fund.id, registryId, fundForm(input));
      else await act("registry.addCashFund", registryId, fundForm(input));
    },
    (detail, { fund, input }) =>
      fund
        ? {
            ...detail,
            funds: detail.funds.map((f) =>
              f.id === fund.id
                ? { ...f, title: input.title.trim(), description: input.description.trim() || null, goal_amount: input.goalAmount }
                : f
            ),
          }
        : input.paymentMethods
          ? {
              ...detail,
              registry: {
                ...detail.registry,
                settings: { ...detail.registry.settings, payment_methods: savedPaymentMethods(input.paymentMethods) },
              },
            }
          : detail
  );
}

/** Puts the list's gift funds above its items or after them, on its screen and the guests'. */
export function useSetFundsPosition(registryId: string) {
  return useListChange<FundsPosition>(
    () => registryId,
    async (position) => {
      if (isDemo()) return demo.updateSettings(registryId, { [FUNDS_POSITION_SETTING]: position });
      await act("registry.setFundsPosition", registryId, position);
    },
    (detail, position) => ({
      ...detail,
      registry: { ...detail.registry, settings: { ...detail.registry.settings, [FUNDS_POSITION_SETTING]: position } },
    })
  );
}

/** The list's design, from the Design screen. The header closest to it is saved beside it, which the list's cards draw. */
export function useSetListDesign(registryId: string) {
  const changes = (look: ListDesign) => ({ [HEADER_SETTING]: headerFromDesign(look), [DESIGN_SETTING]: storeListDesign(look) });
  return useListChange<ListDesign>(
    () => registryId,
    async (look) => {
      if (isDemo()) return demo.updateSettings(registryId, changes(look));
      await act("registry.setListDesign", registryId, storeListDesign(look));
    },
    (detail, look) => ({
      ...detail,
      registry: { ...detail.registry, settings: { ...detail.registry.settings, ...changes(look) } },
    })
  );
}

export function useDeleteFund() {
  return useListChange<CashFund>(
    (fund) => fund.registry_id,
    async (fund) => {
      if (isDemo()) return demo.deleteFund(fund.registry_id, fund.id);
      await act("registry.deleteCashFund", fund.id, fund.registry_id);
    },
    (detail, fund) => ({
      ...detail,
      funds: detail.funds.filter((f) => f.id !== fund.id),
      gifts: detail.gifts.filter((g) => g.cash_fund_id !== fund.id),
    })
  );
}

// ---------------------------------------------------------------------------
// Suggestions from guests
// ---------------------------------------------------------------------------

export type SuggestionAction = "add" | "accept" | "decline";

/** "Add to registry", "Accept offering" and "Decline", as the website's Suggestions Inbox does them. */
export function useAnswerSuggestion(registryId: string) {
  return useListChange<{ suggestionId: string; action: SuggestionAction }>(
    () => registryId,
    async ({ suggestionId, action }) => {
      if (isDemo()) return demo.answerSuggestion(registryId, suggestionId, action);
      const name = { add: "acceptSuggestion", accept: "acceptOffering", decline: "declineSuggestion" }[action];
      await act(`registry.${name}`, form({ suggestionId, registryId }));
    },
    (detail, { suggestionId, action }) => {
      const status = ({ add: "added", accept: "accepted", decline: "declined" } as const)[action];
      const suggestions = detail.suggestions.map((s) => (s.id === suggestionId ? { ...s, status } : s));
      return {
        ...detail,
        suggestions,
        pendingSuggestions: suggestions.filter((s) => s.status === "pending" || s.status === "offering").length,
      };
    }
  );
}

/** "Delete suggestion" in a suggestion's "…" menu. Rare: Decline is the usual answer. */
export function useDeleteSuggestion(registryId: string) {
  return useListChange<string>(
    () => registryId,
    async (suggestionId) => {
      if (isDemo()) return demo.deleteSuggestion(registryId, suggestionId);
      await act("registry.deleteSuggestion", form({ suggestionId }));
    },
    (detail, suggestionId) => {
      const suggestions = detail.suggestions.filter((s) => s.id !== suggestionId);
      return {
        ...detail,
        suggestions,
        pendingSuggestions: suggestions.filter((s) => s.status === "pending" || s.status === "offering").length,
      };
    }
  );
}

// ---------------------------------------------------------------------------
// Notices on a list
// ---------------------------------------------------------------------------

/** "Don't remind me" on the plain store links notice. */
export function useHidePlainLinks(registryId: string) {
  return useListChange<string[]>(
    () => registryId,
    async (itemIds) => {
      if (isDemo()) return;
      await act("registry.hidePlainLinkReminders", registryId, itemIds);
    },
    (detail, itemIds) => ({
      ...detail,
      plainLinkGroups: detail.plainLinkGroups
        .map((group) => ({ ...group, items: group.items.filter((i) => !itemIds.includes(i.id)) }))
        .filter((group) => group.items.length > 0),
    })
  );
}

/**
 * Answers the gift check-in, as the website's card does
 * (src/components/gift-check-in-card.tsx): "show" reveals what's been
 * reserved so far, and "later" asks again in 6 months.
 */
export function useAnswerGiftCheckIn(registryId: string) {
  return useListChange<"show" | "later">(
    () => registryId,
    async (answer) => {
      if (isDemo()) return;
      await act(answer === "show" ? "giftCheckIn.showHiddenGifts" : "giftCheckIn.dismissGiftCheckIn", registryId);
    },
    (detail) => ({ ...detail, giftCheckInDue: false })
  );
}

/** Dismisses the "Planning a party?" prompt. */
export function useDismissEventPrompt(registryId: string) {
  return useListChange<void>(
    () => registryId,
    async () => {
      if (isDemo()) return;
      await act("registry.dismissEventPrompt", registryId);
    },
    (detail) => ({ ...detail, eventPromptDismissed: true, showPlanEventButton: detail.linkedEvents.length === 0 })
  );
}

/**
 * Saves a change to the "Finish setting up" card, as the website's does:
 * `dismissed` hides it for good, and `shared` ticks its Share step.
 */
export function useListSetup(registryId: string) {
  return useListChange<{ dismissed?: true; shared?: true }>(
    () => registryId,
    async (change) => {
      if (isDemo()) return;
      await act("registry.setListSetup", registryId, change);
    },
    (detail, change) => {
      if (change.dismissed || !detail.setup) return { ...detail, setup: null };
      const steps = detail.setup.steps.map((step) => (step.id === "share" ? { ...step, done: true } : step));
      return { ...detail, setup: steps.some((step) => !step.done) ? { ...detail.setup, steps } : null };
    }
  );
}

/** Stops keeping the list in sync with Elfster. The syncing itself is the browser extension's. */
export function useStopElfsterSync(registryId: string) {
  return useListChange<void>(
    () => registryId,
    async () => {
      if (isDemo()) return;
      await act("elfsterSync.stopElfsterSync", registryId);
    },
    (detail) => ({ ...detail, elfsterSync: null })
  );
}

/** Takes the list off an event. */
export function useUnlinkEvent(registryId: string) {
  return useListChange<string>(
    () => registryId,
    async (eventId) => {
      if (isDemo()) return;
      await act("events.unlinkRegistryFromEvent", eventId, registryId);
    },
    (detail, eventId) => ({ ...detail, linkedEvents: detail.linkedEvents.filter((e) => e.id !== eventId) })
  );
}

/** The Store perks tab's "Done, hide this" and "Email me when a perk may be ready". */
export function useUpdateStorePerks(registryId: string) {
  return useListChange<{ welcomeBoxDone?: { store: string; done: boolean }; emails?: boolean }>(
    () => registryId,
    async (patch) => {
      if (isDemo()) return;
      await act("registry.updateStorePerks", registryId, patch);
    },
    (detail, patch) => ({
      ...detail,
      perkEmails: patch.emails ?? detail.perkEmails,
      // Show a welcome box as requested, or not, straight away.
      perkRows: detail.perkRows.map((row) =>
        row.welcomeBox && patch.welcomeBoxDone?.store === row.storeId
          ? {
              ...row,
              welcomeBox: {
                ...row.welcomeBox,
                status: patch.welcomeBoxDone.done
                  ? "done"
                  : row.welcomeBox.afterGift && row.giftCount === 0
                    ? "waiting"
                    : "ready",
              },
            }
          : row
      ),
    })
  );
}

// ---------------------------------------------------------------------------
// Filling in details later
// ---------------------------------------------------------------------------

/**
 * Saves what the app read from an item's store link, as the website does
 * with what the browser extension read (saveReadDetails in
 * src/lib/actions/item-details.ts). It fills in what's missing and keeps the
 * old values for the review. `readUrl` is the item's link as the list had it.
 */
export async function saveReadDetails(
  registryId: string,
  itemId: string,
  readUrl: string,
  product: { title: string; price: number | null; images: string[]; gtin: string | null },
) {
  if (isDemo()) return demo.fillInDetails(registryId, itemId, product);
  await act("itemDetails.saveReadDetails", registryId, itemId, readUrl, {
    title: product.title,
    price: product.price,
    images: product.images,
    gtin: product.gtin,
  });
}

/** Reloads a list, and the home screen's totals, after its items were filled in. */
export function useRefreshList() {
  return useRefresh();
}

/** "Use new" and "Use old" on the review of filled-in details, and taking a filled-in value out again. */
export function useChooseDetailValue(registryId: string) {
  return useListChange<{ itemId: string; field: DetailField; side: ShownSide }>(
    () => registryId,
    async ({ itemId, field, side }) => {
      if (isDemo()) return demo.chooseDetailValue(registryId, itemId, field, side);
      await act("itemDetails.chooseDetailValue", registryId, itemId, field, side);
    },
    (detail, { itemId, field, side }) => ({
      ...detail,
      detailReview: detail.detailReview.map((review) =>
        review.itemId === itemId
          ? { ...review, changes: review.changes.map((c) => (c.field === field ? { ...c, shown: side } : c)) }
          : review
      ),
    })
  );
}

/** "Don't check this price again" on the review, and "Check the store's price weekly" in the item editor. */
export function useSetPriceChecks(registryId: string) {
  return useListChange<{ itemId: string; on: boolean }>(
    () => registryId,
    async ({ itemId, on }) => {
      if (isDemo()) return demo.setPriceChecks(itemId, on);
      await act("itemDetails.setPriceChecks", registryId, itemId, on);
    },
    (detail, { itemId, on }) => ({
      ...detail,
      items: detail.items.map((item) =>
        item.id === itemId && item.priceChecks ? { ...item, priceChecks: on ? ("on" as const) : ("off" as const) } : item
      ),
      detailReview: detail.detailReview.map((review) => (review.itemId === itemId ? { ...review, priceChecksOff: !on } : review)),
    })
  );
}

/** "Looks good" on the review: the items keep what they show now. */
export function useFinishDetailReview(registryId: string) {
  return useListChange<string[]>(
    () => registryId,
    async (itemIds) => {
      if (isDemo()) return demo.finishDetailReview(registryId, itemIds);
      await act("itemDetails.finishDetailReview", registryId, itemIds);
    },
    (detail, itemIds) => ({ ...detail, detailReview: detail.detailReview.filter((r) => !itemIds.includes(r.itemId)) })
  );
}

/**
 * Switches an item between its registry link and the link it had before the
 * browser extension swapped it. The demo has no extension, so it has none.
 */
export function useChooseSwappedLink(registryId: string) {
  return useListChange<{ itemId: string; side: LinkSide }>(
    () => registryId,
    async ({ itemId, side }) => {
      if (isDemo()) return;
      await act("itemDetails.chooseSwappedLink", registryId, itemId, side);
    },
    (detail, { itemId, side }) => ({
      ...detail,
      linkReview: detail.linkReview.map((review) => (review.itemId === itemId ? { ...review, shown: side } : review)),
    })
  );
}

/** "Looks good" on the swapped links: the items keep the links they have now. */
export function useFinishLinkReview(registryId: string) {
  return useListChange<string[]>(
    () => registryId,
    async (itemIds) => {
      if (isDemo()) return;
      await act("itemDetails.finishLinkReview", registryId, itemIds);
    },
    (detail, itemIds) => ({ ...detail, linkReview: detail.linkReview.filter((r) => !itemIds.includes(r.itemId)) })
  );
}

// ---------------------------------------------------------------------------
// The baby checklist
// ---------------------------------------------------------------------------

/**
 * "No, guests can choose" on the checklist: the entry as an item with no
 * product, in the category of the same name, counting for that entry.
 */
export function useAddChecklistItem(registryId: string) {
  return useListChange<{ name: string; key: string; categoryId: string | null; quantity: number; description?: string }>(
    () => registryId,
    async ({ name, key, categoryId, quantity, description }) => {
      if (isDemo()) {
        demo.addItem(registryId, {
          title: name,
          external_url: null,
          image_url: null,
          price: null,
          quantity_needed: quantity,
          quantity_fulfilled: 0,
          category_id: categoryId,
          is_essential: false,
          is_parent_purchased: false,
          is_open_to_used: false,
          minimum_condition: null,
          notes: description ?? null,
          checklist_entry: key,
        });
        return;
      }
      await act(
        "registry.addRegistryItem",
        registryId,
        form({
          title: name,
          categoryId: categoryId ?? "",
          quantityNeeded: String(quantity),
          notes: description ?? "",
          checklistEntry: key,
        })
      );
    }
  );
}

/**
 * Chooses which checklist entry an item or gift fund counts for: an entry's
 * key, or "none". The checklist screen and the item editor use it.
 */
export function useSetChecklistEntry(registryId: string) {
  return useListChange<{ kind: "item" | "fund"; id: string; entry: string }>(
    () => registryId,
    async ({ kind, id, entry }) => {
      if (isDemo()) {
        if (kind === "fund") demo.setFundChecklistEntry(registryId, id, entry);
        else demo.updateItem(id, { checklist_entry: entry });
        return;
      }
      await act("registry.setChecklistEntry", registryId, kind === "fund" ? { fundId: id } : { itemId: id }, entry);
    },
    (detail, { kind, id, entry }) =>
      kind === "fund"
        ? { ...detail, funds: detail.funds.map((f) => (f.id === id ? { ...f, checklist_entry: entry } : f)) }
        : { ...detail, items: detail.items.map((i) => (i.id === id ? { ...i, checklist_entry: entry } : i)) }
  );
}

/** "Mark as registered" and "Undo" on the checklist. */
export function useToggleChecklistDismissed(registryId: string) {
  return useListChange<{ name: string; dismissed: boolean }>(
    () => registryId,
    async ({ name, dismissed }) => {
      if (isDemo()) {
        const list = demo.registry(registryId).registry.settings?.checklist_dismissed as string[] | undefined;
        const next = new Set((list ?? []).map((n) => n.toLowerCase()));
        if (dismissed) next.add(name.toLowerCase());
        else next.delete(name.toLowerCase());
        demo.updateSettings(registryId, { checklist_dismissed: [...next] });
        return;
      }
      await act("registry.toggleChecklistDismissed", registryId, name, dismissed);
    },
    (detail, { name, dismissed }) => {
      const list = new Set(((detail.registry.settings?.checklist_dismissed as string[] | undefined) ?? []).map((n) => n.toLowerCase()));
      if (dismissed) list.add(name.toLowerCase());
      else list.delete(name.toLowerCase());
      return { ...detail, registry: { ...detail.registry, settings: { ...detail.registry.settings, checklist_dismissed: [...list] } } };
    }
  );
}

/** A friendly message for an error from the server, Supabase or the network. */
export function errorMessage(error: unknown): string {
  const fallback = "Something went wrong. Try again.";
  if (!error) return fallback;
  // The website's own words.
  if (error instanceof ApiError) return error.message || fallback;
  const message = typeof error === "object" && "message" in error ? String((error as { message: unknown }).message) : String(error);
  const code = typeof error === "object" && "code" in error ? String((error as { code: unknown }).code ?? "") : "";
  if (/network|fetch|timed? ?out|offline/i.test(message)) return "You're offline, or Regibee can't be reached. Try again.";
  // A suspended account trying to sign in, or to refresh its session.
  if (isSuspendedError({ code, message })) return SUSPENDED_SIGN_IN;
  // The access rules (RLS) turned it down.
  if (code === "42501" || /row-level security/i.test(message)) return "You don't have access to change this registry.";
  // Database and API errors are written for developers. Sign-in errors are written for people.
  if (/^(\d{2}[0-9A-Z]{3}|PGRST\d+)$/.test(code)) return fallback;
  return message || fallback;
}
