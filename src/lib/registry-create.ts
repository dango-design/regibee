import type { SupabaseClient } from "@supabase/supabase-js";
import type { PersonalEventType, RegistryType } from "@/lib/types";
// A relative path with .ts, not @/lib, so registry-create.test.ts can load this
// file in Node's test runner (npm test).
import {
  DEFAULT_LIST_VISIBILITY,
  profileAudienceColumns,
  visibilityColumns,
  type ListVisibility,
  type ProfileAudience,
} from "./list-access.ts";
import { settingsForNewList } from "./gifts.ts";
import { HEADER_SETTING, startingHeader } from "./list-headers.ts";
import { LIST_LINK, linkSlug } from "./link-names.ts";
import { namesItsOwner, ownersListName } from "./registry-copy.ts";

// Making a registry row, shared by the registry form (createRegistry in
// src/lib/actions/registry.ts), the "What are you planning?" picker and an
// honoree's list request (src/lib/actions/events.ts). Server code only: the
// callers check who's signed in first.

/** The categories a new baby registry starts with. Personal lists start with none. */
export const BABY_DEFAULT_CATEGORIES = [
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

// No l, o, 0 or 1, so a link is easy to read back. 32 characters, so each
// random byte maps to one character with no bias.
const LINK_CODE_ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

/**
 * A registry's share link slug: up to 50 characters of its title, then 12
 * random characters (60 bits). Anyone with the link can open the list, so the
 * random part is what keeps it to the people it was sent to. Mirrors
 * new_registry_slug in supabase/migrations/20261114100553_list_links.sql,
 * which the phone app uses. Renaming the list later changes the title part
 * and keeps the random part (renameListLink in src/lib/list-links.ts).
 */
export function generateRegistrySlug(title: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const code = Array.from(bytes, (b) => LINK_CODE_ALPHABET[b % 32]).join("");
  return linkSlug(title, code, LIST_LINK);
}

export interface NewRegistry {
  ownerId: string;
  title: string;
  registryType: RegistryType;
  /** Only for personal registries. */
  eventType: PersonalEventType | null;
  eventDate?: string | null;
  description?: string | null;
  honoreeNames?: string | null;
  /** Who can open it. New lists default to anyone with the link. */
  visibility?: ListVisibility;
  /** Ignored for private lists, which can't be on a profile. */
  listedOnProfile?: boolean;
  /**
   * Who sees it on the owner's profile. When set, it decides listedOnProfile
   * too. Without it, a listed list shows to whoever a list like it showed to
   * before owners could choose (defaultProfileAudience).
   */
  profileAudience?: ProfileAudience | null;
  settings?: Record<string, unknown> | null;
}

/**
 * The settings a new list is saved with: null when there are none. A list
 * made for an occasion starts with that occasion's header (startingHeader in
 * src/lib/list-headers.ts).
 */
export function newListSettings(
  registry: Pick<NewRegistry, "registryType" | "eventType" | "settings">,
): Record<string, unknown> | null {
  const header = startingHeader(registry.registryType, registry.eventType);
  const settings = settingsForNewList(registry.registryType, registry.eventType, {
    ...(header && { [HEADER_SETTING]: header }),
    ...registry.settings,
  });
  return Object.keys(settings).length > 0 ? settings : null;
}

/**
 * Inserts a registry, and a baby registry's starting categories. A database
 * trigger adds the owner as its first manager. A wishlist starts hiding
 * what's been reserved from its owner, and a registry starts showing it
 * (settingsForNewList in src/lib/gifts.ts).
 */
export async function insertRegistry(
  client: SupabaseClient,
  registry: NewRegistry,
): Promise<{ id: string; slug: string; title: string } | { error: string }> {
  const visibility = registry.visibility ?? DEFAULT_LIST_VISIBILITY;
  const settings = newListSettings(registry);
  // A wishlist the owner keeps for themselves says who it's for with their
  // first name, unless they gave another (namesItsOwner, ownersListName).
  const honoreeNames =
    registry.honoreeNames?.trim() ||
    (namesItsOwner({ registry_type: registry.registryType, event_type: registry.eventType, settings })
      ? ownersListName(await accountName(client, registry.ownerId))
      : null);
  const listing = registry.profileAudience
    ? profileAudienceColumns(registry.profileAudience, visibility)
    : { listed_on_profile: visibility !== "private" && (registry.listedOnProfile ?? false) };
  const { data, error } = await client
    .from("registries")
    .insert({
      owner_id: registry.ownerId,
      title: registry.title,
      slug: generateRegistrySlug(registry.title),
      event_date: registry.eventDate || null,
      description: registry.description || null,
      honoree_names: honoreeNames,
      ...visibilityColumns(visibility),
      ...listing,
      registry_type: registry.registryType,
      event_type: registry.registryType === "personal" ? registry.eventType : null,
      settings,
    })
    .select("id, slug, title")
    .single();
  if (error || !data) return { error: error?.message ?? "The registry wasn't made. Try again." };

  if (registry.registryType === "baby") {
    await client.from("categories").insert(
      BABY_DEFAULT_CATEGORIES.map((name, index) => ({ registry_id: data.id, name, sort_order: index })),
    );
  }
  return data;
}

/**
 * The name on an account, or null when it has none. Read with the caller's
 * client: an account can read its own profile.
 */
export async function accountName(client: SupabaseClient, userId: string): Promise<string | null> {
  const { data } = await client.from("profiles").select("full_name").eq("id", userId).maybeSingle();
  return (data?.full_name as string | null | undefined)?.trim() || null;
}
