import type { RetailerRegistry } from "./retailers";
import type { ListOccasion } from "./occasions";

export interface PaymentMethods {
  venmo?: string;
  paypal?: string;
  zelle?: string;
}

export interface RegistrySettings {
  payment_methods?: PaymentMethods;
  shipping_address?: string;
  /** The owner's own registries at stores. Read with parseRetailerRegistries. */
  retailer_registries?: RetailerRegistry[];
  /** True once a manager dismissed the "Planning a party?" prompt on the registry's page. */
  event_prompt_dismissed?: boolean;
  /** True once a manager dismissed the "Finish setting up" card (src/lib/list-setup.ts). */
  setup_dismissed?: boolean;
  /** True once a manager copied the list's link, for the card's Share step. */
  setup_shared?: boolean;
  [key: string]: unknown;
}

export type RegistryType = "baby" | "personal";

/** A registry's occasion, besides "baby" (see src/lib/occasions.ts). */
export type PersonalEventType = ListOccasion;

export interface Registry {
  id: string;
  owner_id: string;
  title: string;
  slug: string;
  event_date: string | null;
  is_public: boolean;
  /** Only the owner and co-managers can open it (src/lib/list-access.ts). */
  is_private: boolean;
  listed_on_profile: boolean;
  /** Who sees it on the owner's profile. Read it with profileAudience (src/lib/list-access.ts). */
  profile_audience?: string | null;
  description: string | null;
  photo_url: string | null;
  settings: RegistrySettings;
  registry_type: RegistryType;
  event_type: PersonalEventType | null;
  honoree_names: string | null;
  parent_names?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  registry_id: string;
  name: string;
  sort_order: number;
  created_at: string;
}

export interface RegistryItem {
  id: string;
  registry_id: string;
  category_id: string | null;
  title: string;
  external_url: string | null;
  image_url: string | null;
  price: number | null;
  quantity_needed: number;
  quantity_fulfilled: number;
  is_essential: boolean;
  is_parent_purchased: boolean;
  guests_can_cover?: boolean;
  marked_gifted?: boolean;
  notes: string | null;
  sort_order: number;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface CashFund {
  id: string;
  registry_id: string;
  title: string;
  description: string | null;
  goal_amount: number | null;
  current_amount: number;
  created_at: string;
  updated_at: string;
}

export interface Suggestion {
  id: string;
  registry_id: string;
  title: string;
  external_url: string | null;
  price: number | null;
  notes: string | null;
  suggested_by_name: string;
  suggested_by_email: string | null;
  status: "pending" | "offering" | "added" | "accepted" | "declined";
  created_at: string;
}

export interface Purchase {
  id: string;
  registry_item_id: string | null;
  cash_fund_id: string | null;
  buyer_name: string;
  buyer_email: string | null;
  quantity: number;
  amount: number | null;
  status: "reserved" | "purchased" | "cancelled";
  message: string | null;
  created_at: string;
  updated_at: string;
  item_title?: string;
  /** The event guest who gave it, when they came from an event's invitation. */
  event_guest_id?: string | null;
  /**
   * A Secret Santa's gift. The list's owners and managers see "Secret Santa"
   * instead of the giver's name and email (see giverNameForOwner in
   * src/lib/gifts.ts).
   */
  hide_giver?: boolean;
  /** A list manager marked the item as gifted and typed this in (src/lib/gifts.ts). */
  recorded?: boolean;
}
