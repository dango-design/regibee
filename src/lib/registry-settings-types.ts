// What a list's Settings page shows, for its managers and in the support
// team's copy. src/lib/registry-settings-page.ts loads both.
//
// No imports beyond types, so both the browser and the server can use it.

import type { GroupSummary } from "@/lib/groups";
import type { PaymentMethods, PersonalEventType, RegistryType } from "@/lib/types";

export interface RegistrySettingsRegistry {
  title: string;
  parent_names: string | null;
  honoree_names: string | null;
  event_date: string | null;
  description: string | null;
  photo_url: string | null;
  is_public: boolean;
  is_private: boolean;
  listed_on_profile: boolean;
  profile_audience: string | null;
  slug: string;
  owner_id: string;
  registry_type: RegistryType;
  event_type: PersonalEventType | null;
  settings: {
    payment_methods?: PaymentMethods;
    shipping_address?: string;
    zip_code?: string;
    tax_enabled?: boolean;
    for_child?: boolean;
    gift_profile?: unknown;
  };
}

/** The columns the page reads for RegistrySettingsRegistry. */
export const REGISTRY_SETTINGS_COLUMNS =
  "title, parent_names, honoree_names, event_date, description, photo_url, is_public, is_private, listed_on_profile, profile_audience, slug, owner_id, registry_type, event_type, settings";

export interface RegistrySettingsManager {
  id: string;
  userId: string;
  role: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface RegistrySettingsInvite {
  id: string;
  email: string | null;
  max_uses: number | null;
  use_count: number;
  expires_at: string;
  created_at: string;
}

export interface RegistrySettingsData {
  registry: RegistrySettingsRegistry;
  categories: { id: string; name: string; sort_order: number }[];
  /** Whose view of the page: the signed-in manager, or the owner for support. */
  currentUserId: string;
  /** False for a guest's anonymous session, which has no profile page. */
  hasProfile: boolean;
  managers: RegistrySettingsManager[];
  invites: RegistrySettingsInvite[];
  /** The owner's groups and the ones the list is shared with. */
  groups: { groups: GroupSummary[]; sharedWith: string[] };
  /** The events the list is on, which making it private takes it off. */
  eventTitles: string[];
  /** The name on the owner's account. "Who it's for" starts as its first word (namesItsOwner, ownersListName). */
  ownerName?: string | null;
  /** The name on this account, which the email inviting a manager is from. */
  viewerName?: string | null;
}
