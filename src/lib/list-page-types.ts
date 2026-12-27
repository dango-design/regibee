// The data a list's manage page shows, as src/lib/list-page.ts loads it for
// the website's page and the phone app (src/app/api/app/data). Only types,
// and only relative imports of files without imports, so the app can share
// it through its @shared/* path.

import type { EventBandLook } from "./event-design";
import type { EventType } from "./events";
import type { GiftProfile } from "./gift-profile";
import type { GiftThanks } from "./gift-thanks";
import type { GiftVisibility, StoreBought } from "./gifts";
import type { DetailField, ShownSide } from "./item-details";
import type { LinkSide } from "./link-swaps";
import type { PickableList } from "./list-look";
import type { SetupStep } from "./list-setup";
import type { RetailerRegistry, StoreId } from "./retailers";
import type { StorePerksRow } from "./store-perks";
import type { PersonalEventType, RegistryType } from "./types";

/** An event the list is on (listEventsForRegistry in src/lib/events-server.ts). */
export interface ListPageEvent {
  id: string;
  slug: string;
  title: string;
  event_date: string | null;
  event_type: EventType;
  /**
   * The invitation's color, pattern and band icon, so the list's page can
   * draw the event in its own look. Missing from older servers' answers.
   * theme_color and header_pattern null mean the defaults; icon null means
   * the host chose none.
   */
  theme_color?: string | null;
  header_pattern?: string | null;
  icon?: string | null;
  /** What's behind the invitation: its photo, scene or background (eventBandLook). Missing from older servers' answers. */
  look?: EventBandLook;
  /** Whether the viewer hosts it. Hosts open the event's dashboard; others see the guest page. */
  canManage: boolean;
  /**
   * True when a guest added the list as their wishlist and no host linked it.
   * It comes off on that guest's RSVP, so there's no Unlink button. Missing
   * from older servers' answers, which only listed linked events.
   */
  guestList?: boolean;
  /**
   * The viewer's own guest link token, on an event they're invited to and
   * don't host: the list opens /e/<slug>?g=<token>, so the invitation shows
   * their RSVP. Missing for hosts, non-guests, the support page and older
   * servers, which open the plain link.
   */
  guestToken?: string;
}

export interface ListPageItem {
  id: string;
  registry_id: string;
  title: string;
  external_url: string | null;
  image_url: string | null;
  price: number | null;
  quantity_needed: number;
  quantity_fulfilled: number;
  is_essential: boolean;
  is_parent_purchased: boolean;
  /** For an item its managers bought: guests can cover it (src/lib/gifts.ts). Missing from older servers' answers. */
  guests_can_cover?: boolean;
  /** For an item its managers bought: they count it as gifted. Missing from older servers' answers. */
  marked_gifted?: boolean;
  is_open_to_used: boolean;
  minimum_condition: string | null;
  notes: string | null;
  category_id: string | null;
  sort_order: number;
  created_at: string;
  /**
   * The baby checklist entry it counts for: a key, "none", or null to match by
   * its title (src/lib/checklist-matching.ts). Missing before the
   * checklist_entries migration runs.
   */
  checklist_entry?: string | null;
  /**
   * How many the owner's store registry says were bought (src/lib/store-purchases.ts).
   * Missing when none were, when the item's gifts are hidden from the viewer,
   * and from older servers' answers.
   */
  store_bought?: StoreBought | null;
  /** The picture picked for it when it has no photo (src/lib/gift-art.ts). Missing before the item_gift_art migration runs. */
  gift_art?: string | null;
  /** The list it was first saved to. */
  home_registry_id: string;
  /** It's on this list through a placement from another of the owner's lists. */
  placed: boolean;
  /** The titles of the owner's other lists it's on. */
  otherLists: string[];
  /** The ids of those lists. Missing from older servers' answers. */
  otherListIds?: string[];
  /**
   * Whether the list's page checks this item's price each week (src/lib/item-details.ts).
   * Missing when that doesn't apply: no link the extension reads, bought, or
   * never read by the extension. Also missing from older servers' answers.
   */
  priceChecks?: "on" | "off";
  /**
   * Its gifts are hidden from this viewer until they're revealed: the owner
   * hides what's been reserved here or on another list it's on. The page
   * doesn't offer "Mark as gifted" then, and an edit to a revealed gift can't
   * change how many or the day. Missing means they aren't, and from older servers' answers.
   */
  giftsHidden?: boolean;
}

/** An item whose store link the extension can read again for its photo or price, or to check its price (src/lib/item-details.ts). */
export interface ListPageMissingDetails {
  id: string;
  title: string;
  external_url: string;
}

/** One change that filling in an item's details made. */
export interface ListPageDetailChange {
  field: DetailField;
  /** The value before. Null when the field was empty. */
  before: string | number | null;
  after: string | number;
  /** Which of the two the item shows now. */
  shown: ShownSide;
}

/** An item whose filled-in details nobody has reviewed yet. */
export interface ListPageDetailReview {
  itemId: string;
  title: string;
  imageUrl: string | null;
  changes: ListPageDetailChange[];
  /** True when a manager turned off this item's price checks ("Don't check this price again"). Missing from older servers' answers. */
  priceChecksOff?: boolean;
}

/** An item whose link the browser extension swapped for its store registry link, not reviewed yet (src/lib/link-swaps.ts). */
export interface ListPageLinkReview {
  itemId: string;
  title: string;
  imageUrl: string | null;
  /** The store the registry link is for, such as "Amazon". */
  storeName: string;
  /** The link before the swap. */
  before: string;
  /** The registry link. */
  after: string;
  /** Which of the two the item has now. */
  shown: LinkSide;
}

export interface ListPageCategory {
  id: string;
  name: string;
  sort_order: number;
}

export interface ListPageFund {
  id: string;
  title: string;
  description: string | null;
  goal_amount: number | null;
  current_amount: number;
  /** Which baby checklist entry it counts for, as on items. */
  checklist_entry?: string | null;
}

/** A gift on the Gift Activity tab, with the giver masked for a Secret Santa. */
export interface ListPagePurchase {
  id: string;
  buyer_name: string;
  buyer_email: string | null;
  quantity: number;
  amount: number | null;
  status: "reserved" | "purchased" | "cancelled";
  reserved_until: string | null;
  message: string | null;
  created_at: string;
  registry_item_id: string | null;
  cash_fund_id: string | null;
  hide_giver?: boolean | null;
  /** A list manager marked the item as gifted and typed this in. Missing from older servers' answers. */
  recorded?: boolean;
  /** The thank-you a manager sent for it (src/lib/gift-thanks.ts). Missing from older servers' answers. */
  thanks?: GiftThanks | null;
  item_title: string;
  registry_items: { title: string; registry_id: string; price: number | null; is_parent_purchased?: boolean } | null;
  cash_funds: { title: string; registry_id: string } | null;
  [key: string]: unknown;
}

export interface ListPageSuggestion {
  id: string;
  title: string;
  external_url: string | null;
  price: number | null;
  notes: string | null;
  suggested_by_name: string;
  suggested_by_email: string | null;
  status: "pending" | "offering" | "added" | "accepted" | "declined";
  created_at: string;
}

export interface ListPageData {
  registry: Record<string, any> & {
    id: string;
    owner_id: string;
    title: string;
    slug: string;
    event_date: string | null;
    registry_type: RegistryType;
    event_type: PersonalEventType | null;
    settings: Record<string, any> | null;
  };
  isOwner: boolean;
  /**
   * The viewer's other lists, newest first, when the viewer owns this one.
   * They can add an item to one of them or move it there. Undefined for
   * co-managers.
   */
  ownerLists?: PickableList[];
  categories: ListPageCategory[];
  items: ListPageItem[];
  funds: ListPageFund[];
  /** Gift Activity, newest first. Only revealed gifts when they're hidden from the owner. */
  purchases: ListPagePurchase[];
  suggestions: ListPageSuggestion[];
  pendingSuggestionCount: number;
  /** The owner doesn't see who gave what: "hidden" or "gifted" (src/lib/gifts.ts). */
  hideReservations: boolean;
  /** How much the list's owner sees. Missing from older servers. */
  giftVisibility?: GiftVisibility;
  turnedOnByExchange: boolean;
  /** Regibee turned hiding on when the list was added to an event. Missing from older servers. */
  turnedOnByEvent?: boolean;
  revealInfo?: { revealedCount: number; next: { date: string; eventTitle: string } | null };
  /**
   * Ask the owner whether to see what's been reserved so far (the gift
   * check-in, src/lib/gift-checkin.ts). Missing from older servers.
   */
  giftCheckInDue?: boolean;
  linkedEvents: ListPageEvent[];
  showChecklist: boolean;
  checklistProgress: { matched: number; total: number };
  /** The checklist's essentials done, of all of them. Missing from older servers' answers. */
  checklistEssentials?: { done: number; total: number };
  /** The owner's store registries, for baby lists. Undefined on other lists. */
  linkedRegistries?: RetailerRegistry[];
  storesWithRegistryLinks?: StoreId[];
  plainLinkGroups: { storeId: StoreId; items: { id: string; title: string }[] }[];
  /** Items the browser extension can fill in. Missing before the item_detail_reads migration runs. */
  missingDetails?: ListPageMissingDetails[];
  /** Items whose price the extension should check on this visit. Missing from older servers' answers. */
  priceChecks?: ListPageMissingDetails[];
  /** Filled-in details waiting for review. */
  detailReview?: ListPageDetailReview[];
  /** Links the browser extension swapped, waiting for review. Missing from older servers' answers. */
  linkReview?: ListPageLinkReview[];
  /**
   * Ids of the Elfster wishlists the browser extension should sync on this
   * visit (elfsterSyncsDue in src/lib/elfster-sync-server.ts). Never what's
   * been given on Elfster. Missing from older servers' answers and from the
   * support team's page.
   */
  elfsterSyncs?: string[];
  /**
   * How many Elfster wishlists the list is kept in sync with, and when it last
   * synced (elfsterSyncStatus). Null when it isn't. Missing from older servers'
   * answers.
   */
  elfsterSync?: { wishlists: number; syncedAt: string } | null;
  /**
   * The owner's Amazon registries the browser extension should read on this
   * visit, for what's been bought there (storeReadsDue in
   * src/lib/store-purchases.ts). Only ids. Missing from older servers' answers.
   */
  storeReads?: string[];
  perkRows: StorePerksRow[];
  perkEmails: boolean;
  readyPerkCount: number;
  zipCode?: string;
  /**
   * No zip code is saved, so marking an item as bought asks for one, to add
   * sales tax. Missing from older servers' answers.
   */
  askForZip?: boolean;
  /**
   * The "Finish setting up" card (src/lib/list-setup.ts), or null once a
   * manager dismissed it or every step is done. `boughtItemId` is the first
   * item nobody has bought or given yet, for the bought step's "Show me".
   * Missing from older servers' answers.
   */
  setup?: { steps: SetupStep[]; boughtItemId: string | null } | null;
  canPlanEvents: boolean;
  eventPromptDismissed: boolean;
  showPlanEventButton: boolean;
  /**
   * What the guest page's card shows above the items, so the managers' page
   * can show it too: the parts of the gift profile this viewer may see (null
   * for a baby registry), whose it is ("About Dorothy"), and the owner's name
   * that signs the note ("A note from Dorothy"), only while the list is on
   * their profile. Missing from older servers' answers.
   */
  giftProfile?: GiftProfile | null;
  giftProfileName?: string;
  noteFrom?: string | null;
  /**
   * The name on the owner's account. "Who it's for" starts as its first word
   * on a wishlist they keep for themselves (namesItsOwner, ownersListName).
   * Managers only. Missing
   * from older servers' answers.
   */
  ownerAccountName?: string | null;
}

