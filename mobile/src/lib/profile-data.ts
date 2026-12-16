// Someone's profile, as this account or a signed-out visitor sees it: what
// the website's /u/<profile> page loads (loadProfilePage in
// src/lib/profile-page.ts on the website). Following runs the website's
// actions through useRunPeopleAction (src/lib/people-data.ts).

import { useQuery } from "@tanstack/react-query";

import type { ProfilePageData } from "@shared/profile-page-types";

import { loadPage } from "@/lib/api";
import { useSession } from "@/lib/auth";

/** `segment` is the part of the profile's link after /u/. Null data means there's no such profile. */
export function useProfilePage(segment: string) {
  const accountId = useSession().session?.user.id ?? "";
  return useQuery({
    queryKey: ["profile-page", segment, accountId],
    queryFn: async () => (await loadPage<ProfilePageData>("profilePage", segment)) ?? null,
  });
}
