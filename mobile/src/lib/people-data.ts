// Following people, your profile and your account settings: what the
// website's Friends tab and Account page load (src/lib/people-page.ts on
// the website), and its server actions (src/lib/actions/follows.ts,
// follow-invites.ts, profile.ts, gift-profile.ts). Follows and most profile
// settings are only reachable from the website's server.

import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { GiftProfile } from "@shared/gift-profile";
import type { AccountPageData, FollowingTabData } from "@shared/people-page-types";

import { act, ApiError, form, loadPage } from "@/lib/api";
import { useSession } from "@/lib/auth";
import { DEMO_NOT_SAVED, isDemo } from "@/lib/demo";
import { supabase } from "@/lib/supabase";

export const peopleKeys = {
  following: (userId: string) => ["following", userId] as const,
  account: (userId: string) => ["account", userId] as const,
};

/** The Friends tab in the demo, from the website demo's sample people (src/lib/demo-app-loaders.ts on the website). */
const DEMO_LOADERS: Record<string, string> = { followingTab: "demoFollowingTab" };

function usePeoplePage<T>(key: readonly unknown[], loader: string) {
  const { userId, demo } = useSession();
  const demoLoader = demo ? DEMO_LOADERS[loader] : undefined;
  return useQuery({
    queryKey: demoLoader ? ["following", "demo"] : key,
    // The Account page isn't loaded in the demo: its screen shows the demo's own.
    enabled: Boolean(demoLoader) || (Boolean(userId) && !demo),
    queryFn: async () => {
      const data = await loadPage<T>(demoLoader ?? loader);
      if (!data) throw new ApiError("You're signed out. Sign in again.");
      return data;
    },
  });
}

export function useFollowingTab() {
  const { userId } = useSession();
  return usePeoplePage<FollowingTabData>(peopleKeys.following(userId), "followingTab");
}

export function useAccountPage() {
  const { userId } = useSession();
  return usePeoplePage<AccountPageData>(peopleKeys.account(userId), "accountPage");
}

/**
 * Keeps the session's copy of the account's email address up to date. The
 * address changes on Supabase's side when the link sent to the new one is
 * opened, in a browser. The phone's saved session keeps the old address
 * until its token is next refreshed, up to an hour later, and the app shows
 * and prefills that copy. `address` is the one the Account page just loaded
 * from the server: when it differs, the session is refreshed now.
 */
export function useSessionEmailSync(address: string | undefined) {
  const { session } = useSession();
  const known = session?.user.email;
  useEffect(() => {
    if (!address || !known || address.toLowerCase() === known.toLowerCase()) return;
    supabase.auth.refreshSession().catch(() => {});
  }, [address, known]);
}

/**
 * The account's own name and profile photo, for the avatar at the top of Home
 * and the top of the Account screen. A signed-in session can read its own
 * profile row, so this is one small read from the database, not the whole
 * Account page. Changing the photo or name runs a people action, which
 * reloads it (usePeopleAction). Not loaded in the demo.
 */
export function useMyProfile() {
  const { userId, demo } = useSession();
  return useQuery({
    queryKey: ["profile", userId],
    enabled: Boolean(userId) && !demo,
    queryFn: async (): Promise<{ fullName: string | null; photoUrl: string | null; publicId: string | null }> => {
      const { data } = await supabase.from("profiles").select("full_name, avatar_url, public_id").eq("id", userId).single();
      return {
        fullName: (data?.full_name as string | null)?.trim() || null,
        // New profiles start with an empty string, not null.
        photoUrl: (data?.avatar_url as string | null) || null,
        // Names the account's photo folder, for adding a photo.
        publicId: (data?.public_id as string | null) || null,
      };
    },
  });
}

export interface SearchResult {
  public_id: string;
  full_name: string | null;
  /** Their profile photo's URL, or null. Missing from older servers. */
  photoUrl?: string | null;
  state: "self" | "none" | "pending" | "approved";
}

/** "Find people": by name, or by a whole email address. The demo has no account to search with. */
export async function searchPeople(query: string) {
  if (isDemo()) throw new ApiError("Make an account to find people.");
  return act<{ results: SearchResult[]; kind?: "name" | "email" }>("follows.searchPeople", query);
}

/**
 * Runs one of the website's follow or profile actions, then reloads the
 * Friends tab, the Account page, Home's follow requests and the account's
 * own name and photo.
 */
export function usePeopleAction() {
  const queryClient = useQueryClient();
  const { demo } = useSession();
  return useMutation({
    mutationFn: async ({ action, args }: { action: string; args: unknown[] }) => {
      if (demo) throw new ApiError(DEMO_NOT_SAVED);
      return act(action, ...args);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["following"] }),
        queryClient.invalidateQueries({ queryKey: ["account"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["profile"] }),
        queryClient.invalidateQueries({ queryKey: ["profile-page"] }),
      ]),
  });
}

export function useRunPeopleAction() {
  const mutation = usePeopleAction();
  return {
    run: <R = unknown>(action: string, ...args: unknown[]) => mutation.mutateAsync({ action, args }) as Promise<R>,
    isPending: mutation.isPending,
  };
}

/** "Your profile": the name, the public note and the switches. */
/**
 * The form saveProfile reads. Only what's given is sent, and the server
 * leaves the rest as it is: the switches save on their own, without the name.
 */
export function profileForm(input: {
  fullName?: string;
  publicNote?: string;
  discoverable?: boolean;
  findableByEmail?: boolean;
  showFriendsInCommon?: boolean;
  emailFollowRequests?: boolean;
}) {
  const fields: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) fields[key] = String(value);
  }
  return form(fields);
}

export type { GiftProfile };
