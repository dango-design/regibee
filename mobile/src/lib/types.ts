// The rows the app reads, matching the website's src/lib/types.ts and the
// tables in supabase/migrations. Screens that the website's server loads come
// with the website's own types (@shared/*-types).

import type { GiftThanks } from "@shared/gift-thanks";
import type { DashboardCard } from "@shared/dashboard-page-types";
import type {
  ListPageDetailReview,
  ListPageEvent,
  ListPageLinkReview,
  ListPageMissingDetails,
  ListPageSuggestion,
} from "@shared/list-page-types";
import type { GiftProfile } from "@shared/gift-profile";
import type { GiftVisibility, StoreBought } from "@shared/gifts";
import type { PickableList } from "@shared/list-look";
import type { SetupStep } from "@shared/list-setup";
import type { ListOccasion } from "@shared/occasions";
import type { RetailerRegistry, StoreId } from "@shared/retailers";
import type { StorePerksRow } from "@shared/store-perks";

export type RegistryType = "baby" | "personal";
export type EventType = ListOccasion;

export interface Registry {
  id: string;
  owner_id: string;
  title: string;
  slug: string;
  event_date: string | null;
  is_public: boolean;
  /** Only the owner and co-managers can open it. Missing in the demo. */
  is_private?: boolean;
  /** Shown on the owner's profile. */
  listed_on_profile?: boolean;
  /** Who sees it there. Read it with profileAudience (@shared/list-access). */
  profile_audience?: string | null;
  description: string | null;
  photo_url: string | null;
  registry_type: RegistryType | null;
  event_type: EventType | null;
  honoree_names: string | null;
  /**
   * The registry's settings: payment methods, zip code, store registries,
   * "Hide what's been reserved from me" and the rest. Read them with the
   * website's helpers, such as reservationsHiddenFrom (src/lib/gifts.ts).
   */
  settings?: Record<string, unknown> | null;
  created_at: string;
}

export interface Category {
  id: string;
  registry_id: string;
  name: string;
  sort_order: number;
}

export interface Item {
  id: string;
  /** The list it's shown on. For an item placed from another list, this list. */
  registry_id: string;
  /** Its category on this list. */
  category_id: string | null;
  title: string;
  external_url: string | null;
  /** The product's barcode number, 14 digits. Missing from older servers' answers. */
  gtin?: string | null;
  image_url: string | null;
  /** The picture picked for it when it has no photo (@shared/gift-art). Missing from older servers' answers. */
  gift_art?: string | null;
  price: number | null;
  quantity_needed: number;
  quantity_fulfilled: number;
  /** "Most wanted" on the website. */
  is_essential: boolean;
  /** "I bought it myself": guests can still give it by sending the money. */
  is_parent_purchased: boolean;
  /** For an item the owner bought: guests can cover it (@shared/gifts). Missing from older servers' answers. */
  guests_can_cover?: boolean;
  /** For an item the owner bought: the owner counts it as gifted. Missing from older servers' answers. */
  marked_gifted?: boolean;
  /** How many the owner's store registry says were bought (@shared/gifts). Missing when none were, and from older servers' answers. */
  store_bought?: StoreBought | null;
  is_open_to_used: boolean;
  minimum_condition: UsedCondition | null;
  notes: string | null;
  sort_order: number;
  created_at: string;
  /**
   * Guests' gifts of this item, newest first, cancelled ones included.
   * Reserving raises quantity_fulfilled, so these tell an open hold from a
   * gift that was given.
   */
  purchases: ItemGift[];
  /** The titles of the owner's other lists this item is on (src/lib/list-items.ts). */
  otherLists?: string[];
  /** The ids of those lists. */
  otherListIds?: string[];
  /** It's on this list through a placement from another of the owner's lists. */
  placed?: boolean;
  /**
   * Whether the website's list page checks its price weekly (@shared/item-details).
   * Missing when that doesn't apply, and from older servers' answers.
   */
  priceChecks?: "on" | "off";
  /**
   * The baby checklist entry it counts for: a key, "none", or null to match by
   * its title (src/lib/checklist-matching.ts on the website).
   */
  checklist_entry?: string | null;
  /**
   * Its gifts are hidden from this account until they're revealed: the owner
   * hides what's been reserved, here or on another list it's on. The list
   * doesn't offer "Mark as gifted" then. Missing means they aren't, and from
   * older servers' answers.
   */
  giftsHidden?: boolean;
}

/** A gift as an item's row reads it. */
export type ItemGift = Pick<Gift, "id" | "status" | "reserved_until" | "buyer_name" | "quantity"> &
  Partial<Pick<Gift, "created_at" | "hide_giver" | "message" | "buyer_email" | "amount" | "recorded" | "thanks">>;

export interface CashFund {
  id: string;
  registry_id: string;
  title: string;
  description: string | null;
  goal_amount: number | null;
  current_amount: number;
  /** Which baby checklist entry it counts for, as on items. */
  checklist_entry?: string | null;
}

export type PurchaseStatus = "reserved" | "purchased" | "cancelled";

export interface Gift {
  id: string;
  buyer_name: string;
  buyer_email: string | null;
  quantity: number;
  amount: number | null;
  status: PurchaseStatus;
  /**
   * When a guest's hold on the item runs out, while they still have to buy it.
   * Null for gifts given before holds existed, which count as given. Read it
   * with isOpenReservation (src/lib/gifts.ts).
   */
  reserved_until: string | null;
  message: string | null;
  created_at: string;
  registry_item_id: string | null;
  cash_fund_id: string | null;
  /** The item's or fund's title. */
  for_title: string;
  kind: "item" | "fund";
  /** The item's price, shown beside an item gift as on the website. */
  item_price?: number | null;
  /** The owner bought the item, so this gift is money toward it ("Covered by guest"). */
  item_bought_by_owner?: boolean;
  /**
   * A Secret Santa's gift. The server already swaps the name for "Secret
   * Santa" and removes the email, so owners never see who gave it.
   */
  hide_giver?: boolean;
  /** A list manager marked the item as gifted and typed this in (@shared/gifts). Missing from older servers' answers. */
  recorded?: boolean;
  /**
   * The thank-you a manager sent for it, or null before one. Missing from
   * older servers' answers and in the demo, where saying thanks isn't offered.
   */
  thanks?: GiftThanks | null;
}

/** The lowest condition an owner will take a hand-me-down in, as the website offers them (src/lib/extension.ts). */
export const USED_CONDITIONS = [
  { id: "like-new", label: "Like new" },
  { id: "very-good", label: "Very good" },
  { id: "good", label: "Good" },
  { id: "acceptable", label: "Acceptable" },
] as const;

export type UsedCondition = (typeof USED_CONDITIONS)[number]["id"];

/** A list's card on the home screen, as the website's My registries tab loads it. */
export type RegistrySummary = DashboardCard;

export type Suggestion = ListPageSuggestion;

/** A list's screen, as the website's list page loads it (src/lib/list-page.ts). */
export interface RegistryDetail {
  registry: Registry;
  role: "owner" | "manager";
  categories: Category[];
  items: Item[];
  funds: CashFund[];
  /** Gift Activity, newest first. Cancelled gifts stay, faded, as on the website. */
  gifts: Gift[];
  suggestions: Suggestion[];
  pendingSuggestions: number;
  /**
   * The owner hides what's been reserved from themselves. Then items, funds
   * and gifts show only the gifts revealed the day after an event the list
   * is linked to, and nothing else.
   */
  reservationsHidden: boolean;
  /** With reservations hidden: how many gifts have been revealed. */
  revealedCount?: number;
  /** With reservations hidden: when the next event's gifts are revealed. */
  nextReveal?: { date: string; eventTitle: string } | null;
  /** A gift exchange turned "Hide what's been reserved" on. */
  turnedOnByExchange: boolean;
  /** Adding the list to an event turned it on. */
  turnedOnByEvent?: boolean;
  /** Ask the owner whether to see what's been reserved so far (@shared/gift-checkin). */
  giftCheckInDue?: boolean;
  /** How much the owner sees: "gifted" shows what's taken, not who gave it. */
  giftVisibility?: GiftVisibility;
  /** Events that link this list. */
  linkedEvents: ListPageEvent[];
  /** Baby lists have the checklist. */
  showChecklist: boolean;
  checklistProgress: { matched: number; total: number };
  /** The owner's store registries, for baby lists. Null on other lists. */
  linkedRegistries: RetailerRegistry[] | null;
  /** Stores with a registry link on any item. */
  registryLinkStores: StoreId[];
  /** Items with a plain link at a store where the owner has a registry. */
  plainLinkGroups: { storeId: StoreId; items: { id: string; title: string }[] }[];
  perkRows: StorePerksRow[];
  perkEmails: boolean;
  readyPerkCount: number;
  /** Set when the list adds estimated sales tax to what the owner bought. */
  zipCode: string | null;
  /** No zip code is saved, so marking an item as bought asks for one, to add sales tax. */
  askForZip: boolean;
  /**
   * The "Finish setting up" card (@shared/list-setup), or null once it's
   * dismissed or done. `boughtItemId` is the item its bought step opens.
   */
  setup: { steps: SetupStep[]; boughtItemId: string | null } | null;
  canPlanEvents: boolean;
  eventPromptDismissed: boolean;
  showPlanEventButton: boolean;
  /**
   * The owner's lists, to add an item to or move it to. Empty for
   * co-managers, who can't do either.
   */
  ownerLists: PickableList[];
  /** Items with a store link and no photo or price, which the app can read again. */
  missingDetails: ListPageMissingDetails[];
  /**
   * What guests see at the top of the list, so managers see it too: the
   * parts of the gift profile this viewer may see (null for a baby registry),
   * whose it is, and the owner's name that signs the note while the list is
   * on their profile.
   */
  giftProfile: GiftProfile | null;
  giftProfileName: string;
  noteFrom: string | null;
  /** The name on the owner's account. "Who it's for" starts as its first word (ownersListName). Missing from older servers' answers. */
  ownerAccountName?: string | null;
  /** Items whose filled-in details nobody has reviewed yet. */
  detailReview: ListPageDetailReview[];
  /** Links the browser extension swapped for registry links, not reviewed yet (@shared/link-swaps). */
  linkReview: ListPageLinkReview[];
  /** How many Elfster wishlists the list is kept in sync with, and when it last synced. Null when it isn't. */
  elfsterSync: { wishlists: number; syncedAt: string } | null;
}

/** The fields of the add and edit item forms. */
export interface ItemInput {
  title: string;
  external_url: string | null;
  image_url: string | null;
  price: number | null;
  quantity_needed: number;
  category_id: string | null;
  is_essential: boolean;
  is_parent_purchased: boolean;
  /** For an item the owner bought, whether guests can cover it. Only sent when editing. */
  guests_can_cover?: boolean;
  is_open_to_used: boolean;
  minimum_condition: UsedCondition | null;
  notes: string | null;
  /** The product's barcode number, read from `external_url`. Only sent, never shown. */
  gtin?: string | null;
  /** The baby checklist entry it's added for, from the checklist. Only sent when adding. */
  checklist_entry?: string | null;
  /**
   * The picture picked for it when it has no photo, or null to guess it
   * (@shared/gift-art). Left out, the saved pick stays.
   */
  gift_art?: string | null;
}
