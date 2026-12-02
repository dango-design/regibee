// The gift profile shown at the top of a wishlist: the person's sizes, likes
// and birthday. The guest page (src/lib/public-list-page.ts) and the managers'
// page (src/lib/list-page.ts) both read it here, so each person sees the same
// parts on both pages.
//
// Server-only: it reads profiles with the service-role client.

import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  parseGiftProfile,
  visibleChildGiftProfile,
  visibleGiftProfile,
  type GiftProfile,
} from "@/lib/gift-profile";
import { getViewerRelation, giftProfileViewer } from "@/lib/viewer";

interface ListForGiftProfile {
  registry_type: string | null;
  owner_id: string;
  settings: unknown;
  listed_on_profile?: boolean | null;
}

/**
 * The whole gift profile of a list, before anything is hidden. A list kept
 * for a child has its own, in its settings. Other wishlists show their
 * owner's. Baby registries show none. `ownersOwn` says which it is, since the
 * owner chooses who sees each part of their own.
 */
async function loadGiftProfile(registry: ListForGiftProfile): Promise<{ profile: GiftProfile; ownersOwn: boolean } | null> {
  if (registry.registry_type !== "personal") return null;
  const settings = (registry.settings && typeof registry.settings === "object" ? registry.settings : {}) as Record<
    string,
    unknown
  >;
  if (settings.for_child === true) return { profile: parseGiftProfile(settings.gift_profile), ownersOwn: false };
  // Errors until 20261112062844_gift_profiles_and_birthday_reminders.sql has
  // run, which counts as no profile.
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("gift_profile")
    .eq("id", registry.owner_id)
    .maybeSingle();
  return error ? null : { profile: parseGiftProfile(data?.gift_profile), ownersOwn: true };
}

/**
 * The parts of a list's gift profile that this viewer may see. Null for a
 * list with no gift profile, such as a baby registry.
 *
 * The owner's own gift profile shows each part to the people they chose
 * (src/lib/gift-profile.ts), whether or not the list is on their profile.
 * Someone the owner blocked sees none of it. A child's list shows the child's
 * to everyone who opens it, apart from the birthday, which shows only to the
 * owner and the followers they approved, and only while the list is on the
 * owner's profile.
 *
 * `viewerId` is the signed-in account, or the owner when the support team
 * opens the list as the owner sees it. Anyone else's relation to the owner
 * comes from the session (getViewerRelation), which is cached per request.
 */
export async function visibleListGiftProfile(
  registry: ListForGiftProfile,
  viewerId: string | null,
): Promise<GiftProfile | null> {
  const full = await loadGiftProfile(registry);
  if (!full) return null;
  const isOwner = viewerId !== null && viewerId === registry.owner_id;

  if (full.ownersOwn) {
    if (isOwner) return full.profile;
    const relation = await getViewerRelation(registry.owner_id);
    return relation.hidden ? {} : visibleGiftProfile(full.profile, giftProfileViewer(relation));
  }

  let birthday = isOwner;
  if (!birthday && registry.listed_on_profile) {
    const relation = await getViewerRelation(registry.owner_id);
    birthday = !relation.hidden && relation.state === "approved";
  }
  return visibleChildGiftProfile(full.profile, { birthday });
}
