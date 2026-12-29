// Messages between the popup, the content scripts and the background worker.

import type {
  AddResponse,
  ExtensionRegistry,
  ExtensionSession,
  IdeaRequest,
  ImportItem,
  LinkResponse,
  ProductItem,
  StoreItem,
} from "@/lib/extension";
import type { StoreId } from "@/lib/retailers";
import type { StorePurchase } from "@/lib/store-purchases";

export type Mode = "ask" | "auto";

/**
 * What the product form saves: an item on one of the owner's registries, or
 * a gift idea for someone else, which only the owner can see.
 */
export type ProductMode = "list" | "idea";

export interface StoreCheck {
  at: number;
  count: number;
}

export interface PopupState {
  connected: boolean;
  user: { name: string; email: string | null } | null;
  mode: Mode;
  /** The product form's last choice, so it opens the same way next time. */
  productMode: ProductMode;
  registryId: string | null;
  lastChecked: Partial<Record<StoreId, StoreCheck>>;
}

export interface CheckResult {
  /** storeItemKey values already on the registry. */
  existing: string[];
  /** Items on the registry whose plain store link the check swapped for a registry link. */
  linked: LinkResponse["linked"];
}

export interface AutoImportResult {
  added: AddResponse["added"];
  linked: LinkResponse["linked"];
  registry: { id: string; title: string } | null;
  /** True when the extension isn't signed in to Regibee and the page should offer to connect it. */
  offerConnect?: boolean;
}

/** The right-click menu item the owner just used, for the popup it opened. */
export interface MenuClick {
  tabId: number;
  /** The picture they right-clicked, if it was one. */
  imageUrl: string | null;
}

/** Requests to the background worker. */
export type BackgroundRequest =
  | { type: "state" }
  | { type: "open-connect" }
  | { type: "disconnect" }
  | { type: "registries"; refresh?: boolean }
  | { type: "set-registry"; registryId: string }
  | { type: "set-mode"; mode: Mode }
  | { type: "check"; registryId: string; store: StoreId; items: StoreItem[] }
  | { type: "add"; registryId: string; items: StoreItem[]; listed: string[] }
  | { type: "undo"; registryId: string; itemIds: string[] }
  // From the popup, opened by the right-click menu.
  | { type: "menu-click" }
  // From the popup's "Add to Regibee" form on a product page.
  | { type: "check-url"; registryId: string; url: string; gtin?: string | null }
  | { type: "add-product"; registryId: string; item: ProductItem }
  | { type: "add-category"; registryId: string; name: string }
  | { type: "estimate-tax"; registryId: string; price: number }
  | { type: "add-idea"; idea: IdeaRequest["idea"] }
  | { type: "set-product-mode"; mode: ProductMode }
  // From the popup's import screen on an Elfster wishlist.
  | { type: "import-check"; registryId: string; items: ImportItem[]; wishlistId?: string }
  | { type: "import"; registryId: string; items: ImportItem[] }
  // Keeps the registry in sync with the wishlist, or stops. `start` is true
  // when the owner asked for it. Otherwise it only syncs a registry that's
  // still synced, so a stop on Regibee since the popup opened isn't undone.
  | { type: "import-sync"; registryId: string; wishlistId: string; items: ImportItem[]; start: boolean }
  | { type: "import-stop"; registryId: string; wishlistId: string }
  // Swaps in a registry link for an item already on Regibee with a plain one.
  | { type: "link"; registryId: string; items: StoreItem[] }
  // From the store content script, once a registry page has loaded.
  | { type: "page-items"; store: StoreId; items: StoreItem[] }
  // From the store content script, when the owner closes the notice that offers to connect.
  | { type: "connect-notice-closed" }
  // From the connect content script on regibee.com.
  | { type: "connect-session"; session: ExtensionSession }
  | { type: "connect-cancel" }
  // From the connect content script, for the add and edit item dialogs.
  | { type: "read-product"; url: string }
  // From the connect content script, for a list's page: whether the
  // extension can sync one of its Elfster wishlists now, and doing it.
  | { type: "can-sync-elfster"; registryId: string; wishlistId: string }
  | { type: "sync-elfster"; registryId: string; wishlistId: string }
  // From the connect content script too: what's been bought from the owner's
  // Amazon registry, for a list's page.
  | { type: "can-read-store-purchases"; registryId: string; storeRegistryId: string }
  | { type: "read-store-purchases"; registryId: string; storeRegistryId: string }
  // From the store content script, on the owner's own visit to their Amazon
  // registry: whether to read what's been bought, then what it read. Null
  // when it couldn't.
  | { type: "page-purchases-due"; storeRegistryId: string }
  | { type: "page-purchases"; storeRegistryId: string; items: StorePurchase[] | null };

export interface RegistriesResult {
  user: { name: string; email: string | null };
  registries: ExtensionRegistry[];
  registryId: string | null;
  /** The people the owner saved gift ideas for, most recent first. */
  ideaRecipients: string[];
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: string; notConnected?: boolean };

/** Requests from the popup to the store content script. */
export type ContentRequest = { type: "read" };

export type ReadResult = { store: StoreId; items: StoreItem[] } | { store: null; items: [] };

/** Sends a request to the background worker and unwraps its result. */
export async function ask<T>(request: BackgroundRequest): Promise<Result<T>> {
  try {
    const response = (await chrome.runtime.sendMessage(request)) as Result<T> | undefined;
    return response ?? { ok: false, error: "The extension didn't answer." };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
