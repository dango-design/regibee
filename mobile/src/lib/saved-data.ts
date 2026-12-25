// The Saved tab: every item on every list you own, with the lists it's on
// (the website's loader, src/lib/saved-items.ts), gift ideas, which only
// their owner can read (src/lib/gift-ideas.ts), inspiration, which is private
// too (src/lib/inspiration.ts), and the gifts you've given
// (the website's loader, src/lib/gifts-given-server.ts). Changes run the website's own
// server actions (src/lib/actions/saved.ts, gift-ideas.ts and inspirations.ts).

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

import { GIFT_IDEA_COLUMNS, toGiftIdea, type GiftIdea, type GiftIdeaInput, type GiftIdeaRow, type IdeaPeople } from "@shared/gift-ideas";
import type { GiftsGivenData } from "@shared/gifts-given";
import type { Inspiration, InspirationInput } from "@shared/inspiration";
import type { SavedItemsData, SavedList } from "@shared/saved-items-types";

import { act, ApiError, loadPage } from "@/lib/api";
import { useSession } from "@/lib/auth";
import { demo as demoData, DEMO_NOT_SAVED, isDemo } from "@/lib/demo";
import { supabase } from "@/lib/supabase";

export const savedKeys = {
  items: (userId: string) => ["saved", "items", userId] as const,
  ideas: (userId: string) => ["saved", "ideas", userId] as const,
  ideaPeople: (userId: string) => ["saved", "ideaPeople", userId] as const,
  inspiration: (userId: string) => ["saved", "inspiration", userId] as const,
  given: (userId: string) => ["saved", "given", userId] as const,
};

/** "Wishlist", "Birthday", or "Wishlist for Max" for a list kept for a child, as the website labels them. */
export function listKind(list: SavedList) {
  return list.forChild ? `${list.kindLabel} for ${list.forChild}` : list.kindLabel;
}

/** "1 item" or "3 items", as the website counts them. */
export function countLabel(n: number, one = "item", many = "items") {
  return `${n} ${n === 1 ? one : many}`;
}

/** The store's address without "www.", shown after the price as on the website. Null when it isn't a web link. */
export function storeDomain(url: string | null | undefined): string | null {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

// What the last change did, such as "Added 3 items to Birthday.". The website
// shows this line above the list. Here the change happens on another screen
// (the list picker or the gift idea form), so that screen leaves the line here
// and the Saved tab shows it. One line for each view.
type SavedView = "items" | "ideas" | "inspiration";
const notices: Record<SavedView, string> = { items: "", ideas: "", inspiration: "" };
const noticeListeners = new Set<() => void>();

/** Sets the line the Saved tab shows for a view. An empty string clears it. */
export function setSavedNotice(view: SavedView, text: string) {
  if (notices[view] === text) return;
  notices[view] = text;
  noticeListeners.forEach((listener) => listener());
}

export function useSavedNotice(view: SavedView): string {
  return useSyncExternalStore(
    (listener) => {
      noticeListeners.add(listener);
      return () => noticeListeners.delete(listener);
    },
    () => notices[view],
    () => notices[view]
  );
}

/** The demo shows sample saved items, gift ideas and gifts given, but changes none of them. */
function notInDemo(): never {
  throw new ApiError(DEMO_NOT_SAVED);
}

export function useSavedItems() {
  const { userId } = useSession();
  return useQuery({
    queryKey: savedKeys.items(userId),
    enabled: Boolean(userId),
    queryFn: async () => {
      // The demo's own lists, kept on the phone (src/lib/demo.ts).
      if (isDemo()) return demoData.savedItems();
      const data = await loadPage<SavedItemsData>("saved");
      if (!data) throw new ApiError("You're signed out. Sign in again.");
      return data;
    },
  });
}

/** Saved → Given: the gifts this account gave, by list, matched by its confirmed email. */
export function useGiftsGiven() {
  const { userId } = useSession();
  return useQuery({
    queryKey: savedKeys.given(userId),
    enabled: Boolean(userId),
    queryFn: async () => {
      // The demo's sample gifts, on the website demo's lists (src/lib/demo-app-loaders.ts on the website).
      const data = await loadPage<GiftsGivenData>(isDemo() ? "demoGiftsGiven" : "giftsGiven");
      if (!data) throw new ApiError("You're signed out. Sign in again.");
      return data;
    },
  });
}

function useRefreshLists() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["saved"] }),
      queryClient.invalidateQueries({ queryKey: ["registry"] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    ]);
}

/**
 * Puts items on one of your lists, or takes them off it. Taken off its last
 * list, an item is deleted, with any gifts on it.
 */
export function usePlaceItems() {
  const queryClient = useQueryClient();
  const { userId } = useSession();
  const refresh = useRefreshLists();
  return useMutation({
    mutationFn: async ({ itemIds, listId, on }: { itemIds: string[]; listId: string; on: boolean }) => {
      if (isDemo()) notInDemo();
      return act<{ changed: number; deleted: number }>(
        on ? "saved.addItemsToList" : "saved.removeItemsFromList",
        itemIds,
        listId
      );
    },
    // Tick or untick it straight away.
    onMutate: ({ itemIds, listId, on }) => {
      const key = savedKeys.items(userId);
      const previous = queryClient.getQueryData<SavedItemsData>(key);
      if (previous) {
        queryClient.setQueryData<SavedItemsData>(key, {
          ...previous,
          items: previous.items
            .map((item) =>
              itemIds.includes(item.id)
                ? {
                    ...item,
                    listIds: on
                      ? item.listIds.includes(listId)
                        ? item.listIds
                        : [...item.listIds, listId]
                      : item.listIds.filter((id) => id !== listId),
                  }
                : item
            )
            .filter((item) => item.listIds.length > 0),
        });
      }
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(savedKeys.items(userId), context.previous);
    },
    onSettled: () => refresh(),
  });
}

/** "Start my wishlist": a list for you, named after you, with no event. */
export function useStartWishlist() {
  const refresh = useRefreshLists();
  return useMutation({
    mutationFn: async () => {
      if (isDemo()) notInDemo();
      return act<{ registryId: string }>("saved.startMyWishlist");
    },
    onSuccess: () => refresh(),
  });
}

/**
 * Closes the "Start your wishlist" prompt for this account, on every device.
 * It goes straight away, and comes back if saving fails.
 */
export function useDismissWishlistPrompt() {
  const queryClient = useQueryClient();
  const { userId } = useSession();
  const key = savedKeys.items(userId);
  return useMutation({
    mutationFn: async () => {
      if (isDemo()) notInDemo();
      return act<{ error: string | null }>("saved.dismissWishlistPrompt");
    },
    onMutate: () => {
      const previous = queryClient.getQueryData<SavedItemsData>(key);
      if (previous) queryClient.setQueryData<SavedItemsData>(key, { ...previous, wishlistPromptClosed: true });
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
  });
}

// ---------------------------------------------------------------------------
// Gift ideas
// ---------------------------------------------------------------------------

/** Your gift ideas. The table's access rules return only your own. */
export function useGiftIdeas() {
  const { userId } = useSession();
  return useQuery({
    queryKey: savedKeys.ideas(userId),
    enabled: Boolean(userId),
    queryFn: async (): Promise<GiftIdea[]> => {
      if (isDemo()) return demoData.giftIdeas();
      const { data, error } = await supabase
        .from("gift_ideas")
        .select(GIFT_IDEA_COLUMNS)
        .eq("owner_id", userId)
        .order("created_at", { ascending: false })
        .limit(2000);
      if (error) throw error;
      return ((data ?? []) as GiftIdeaRow[]).map(toGiftIdea);
    },
  });
}

function useIdeaChange<V>(run: (variables: V) => Promise<unknown>, optimistic?: (ideas: GiftIdea[], variables: V) => GiftIdea[]) {
  const queryClient = useQueryClient();
  const { userId } = useSession();
  const key = savedKeys.ideas(userId);
  return useMutation({
    mutationFn: async (variables: V) => {
      if (isDemo()) notInDemo();
      return run(variables);
    },
    onMutate: (variables) => {
      const previous = queryClient.getQueryData<GiftIdea[]>(key);
      if (previous && optimistic) queryClient.setQueryData<GiftIdea[]>(key, optimistic(previous, variables));
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

/** "Save idea" and "Save": a new idea, or changes to one. */
export function useSaveIdea() {
  return useIdeaChange(({ input, id }: { input: GiftIdeaInput; id?: string }) =>
    act<{ id: string }>("giftIdeas.saveGiftIdea", input, id)
  );
}

/** The "Bought" box on an idea. */
export function useSetIdeaBought() {
  return useIdeaChange(
    ({ id, bought }: { id: string; bought: boolean }) => act("giftIdeas.setGiftIdeaBought", id, bought),
    (ideas, { id, bought }) => ideas.map((i) => (i.id === id ? { ...i, boughtAt: bought ? new Date().toISOString() : null } : i))
  );
}

export function useDeleteIdea() {
  return useIdeaChange(
    (id: string) => act("giftIdeas.deleteGiftIdea", id),
    (ideas, id) => ideas.filter((i) => i.id !== id)
  );
}

/**
 * Who the names in Gift ideas can stand for, and who they do (the website's
 * loader, src/lib/gift-idea-people-server.ts). An older server doesn't have
 * it, and then no name offers a profile.
 */
export function useIdeaPeople() {
  const { userId } = useSession();
  return useQuery({
    queryKey: savedKeys.ideaPeople(userId),
    enabled: Boolean(userId),
    queryFn: async (): Promise<IdeaPeople> => {
      if (isDemo()) return { people: [], links: [] };
      return (await loadPage<IdeaPeople>("giftIdeaPeople")) ?? { people: [], links: [] };
    },
  });
}

/** Says which profile a name is, or that it's nobody's (null). */
export function useLinkIdeaPerson() {
  const queryClient = useQueryClient();
  const { userId } = useSession();
  return useMutation({
    mutationFn: async ({ recipient, publicId }: { recipient: string; publicId: string | null }) => {
      if (isDemo()) notInDemo();
      return act("giftIdeas.linkGiftIdeaPerson", recipient, publicId);
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: savedKeys.ideaPeople(userId) }),
        // Home and Friends show the reminder with a birthday, and the person's profile shows it too.
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["following"] }),
        queryClient.invalidateQueries({ queryKey: ["profile-page"] }),
      ]),
  });
}

// ---------------------------------------------------------------------------
// Inspiration
// ---------------------------------------------------------------------------

/** What you saved to come back to, newest first (the website's loader, src/lib/inspiration-server.ts). */
export function useInspirations() {
  const { userId } = useSession();
  return useQuery({
    queryKey: savedKeys.inspiration(userId),
    enabled: Boolean(userId),
    queryFn: async (): Promise<Inspiration[]> => {
      if (isDemo()) return demoData.inspirations();
      const data = await loadPage<Inspiration[]>("inspirations");
      if (!data) throw new ApiError("You're signed out. Sign in again.");
      return data;
    },
  });
}

function useInspirationChange<V, R>(run: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient();
  const { userId } = useSession();
  return useMutation({
    mutationFn: async (variables: V) => {
      if (isDemo()) notInDemo();
      return run(variables);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: savedKeys.inspiration(userId) }),
  });
}

/** Saves one. `already` says the link was saved before, and `save` is then the first one. */
export function useSaveInspiration() {
  return useInspirationChange((input: InspirationInput) =>
    act<{ save: Inspiration; already: boolean }>("inspirations.saveInspiration", input)
  );
}

/** Changes a save's name and note. */
export function useUpdateInspiration() {
  return useInspirationChange(({ id, input }: { id: string; input: Pick<InspirationInput, "title" | "note"> }) =>
    act("inspirations.updateInspiration", id, input)
  );
}

export function useDeleteInspiration() {
  return useInspirationChange((id: string) => act("inspirations.deleteInspiration", id));
}
