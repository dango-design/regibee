// The gift history: who gave you what, and what you gave them. Only the
// account it belongs to ever sees it. The website's own loaders
// (src/lib/gift-history-page.ts) and server actions
// (src/lib/actions/gift-history.ts) do the work. The rules and the words are
// in @shared/gift-history and @shared/gift-roundup.
//
// The demo has no gift history, as on the website.

import { useCallback, useState, useSyncExternalStore } from "react";
import { notifyManager, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

import { entryFor, type GiftHistory } from "@shared/gift-history";
import type { EntryPageData, GiftsPageData, RoundupPageData } from "@shared/gift-history-page-types";

import { act, ApiError, loadPage } from "@/lib/api";
import { useSession } from "@/lib/auth";
import { DEMO_NOT_SAVED } from "@/lib/demo";

const ROOT = "gift-history";

export const giftHistoryKeys = {
  all: [ROOT] as const,
  page: (userId: string) => [ROOT, userId, "page"] as const,
  entry: (userId: string, key: string) => [ROOT, userId, "entry", key] as const,
  roundup: (userId: string, key: string) => [ROOT, userId, "roundup", key] as const,
};

/** The Friends tab's Gifts view. */
export function useGiftsPage({ enabled = true } = {}) {
  const { userId, demo } = useSession();
  return useQuery({
    queryKey: giftHistoryKeys.page(userId),
    enabled: enabled && Boolean(userId) && !demo,
    queryFn: async () => {
      const data = await loadPage<GiftsPageData>("giftsPage");
      if (!data) throw new ApiError("You're signed out. Sign in again.");
      return data;
    },
  });
}

/**
 * One person's or couple's page. Null when nobody has this key any more. It
 * opens at once with what the Gifts view already loaded, and loads in the
 * background: only its own loader counts their gift ideas.
 */
export function useGiftEntry(key: string, { enabled = true } = {}) {
  const { userId, demo } = useSession();
  const queryClient = useQueryClient();
  const pageKey = giftHistoryKeys.page(userId);
  return useQuery({
    queryKey: giftHistoryKeys.entry(userId, key),
    enabled: enabled && Boolean(userId) && !demo,
    queryFn: () => loadPage<EntryPageData>("giftEntry", key),
    initialData: () => {
      const page = queryClient.getQueryData<GiftsPageData>(pageKey);
      const entry = page && entryFor(page.history, key);
      return entry ? { history: page.history, entry, ideas: 0, today: page.today } : undefined;
    },
    initialDataUpdatedAt: () => queryClient.getQueryState(pageKey)?.dataUpdatedAt,
    refetchOnMount: "always",
  });
}

/** "Who gave you what?" for one occasion. Null when this account has none with this key. */
export function useRoundup(key: string) {
  const { userId, demo } = useSession();
  return useQuery({
    queryKey: giftHistoryKeys.roundup(userId, key),
    enabled: Boolean(userId) && !demo,
    queryFn: () => loadPage<RoundupPageData>("giftRoundup", key),
  });
}

type Loaded = { history: GiftHistory; today: string };

/** The newest copy of the history that any screen has loaded. */
function newestLoaded(queryClient: QueryClient, userId: string): Loaded | null {
  let newest: { data: Loaded; at: number } | null = null;
  for (const query of queryClient.getQueryCache().findAll({ queryKey: [ROOT, userId] })) {
    const data = query.state.data as Loaded | null | undefined;
    if (data && (!newest || query.state.dataUpdatedAt > newest.at)) newest = { data, at: query.state.dataUpdatedAt };
  }
  return newest?.data ?? null;
}

/**
 * The history, for a form that opens over another screen. It takes what that
 * screen loaded, and loads it only when nothing has, such as from a profile.
 */
export function useGiftHistory() {
  const { userId } = useSession();
  const queryClient = useQueryClient();
  const loaded = useSyncExternalStore(
    useCallback((onChange) => queryClient.getQueryCache().subscribe(notifyManager.batchCalls(onChange)), [queryClient]),
    () => newestLoaded(queryClient, userId),
  );
  const page = useGiftsPage({ enabled: !loaded });
  return { data: loaded ?? page.data ?? null, error: page.error, refetch: page.refetch };
}

/**
 * Runs one of the website's gift history actions, then loads what it changed
 * again: the history's screens, Home's round-up card and "Gifts between you"
 * on a profile. `run` waits for the screens to have it, unless `wait` is false.
 */
export function useGiftAction() {
  const queryClient = useQueryClient();
  const { demo } = useSession();
  const [running, setRunning] = useState(0);
  const run = useCallback(
    async <T = unknown>(action: string, args: unknown[], { wait = true } = {}): Promise<T> => {
      if (demo) throw new ApiError(DEMO_NOT_SAVED);
      setRunning((n) => n + 1);
      try {
        const result = await act<T>(`giftHistory.${action}`, ...args);
        const screens = queryClient.invalidateQueries({ queryKey: giftHistoryKeys.all });
        queryClient.invalidateQueries({ queryKey: ["dashboard"] });
        queryClient.invalidateQueries({ queryKey: ["profile-page"] });
        if (wait) await screens;
        return result;
      } finally {
        setRunning((n) => n - 1);
      }
    },
    [queryClient, demo],
  );
  return { run, isPending: running > 0 };
}
