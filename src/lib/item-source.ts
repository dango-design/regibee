// Where an item someone added came from, for analytics: a pick from the baby
// checklist, a pasted link and so on. It tells us whether the checklist's
// picks (src/lib/checklist-picks.ts) get used.
//
// The server works it out from what's saved, so nothing extra is sent by the
// website or the phone app, and older app builds count too.
//
// Relative imports only, so Node's test runner can load it.

import { checklistEntry, CHECKLIST_NONE } from "./checklist-matching.ts";
import { CHECKLIST_PICKS } from "./checklist-picks.ts";
import { itemMatchKey } from "./item-match.ts";

export type ItemSource =
  /** One of the products the baby checklist suggests. */
  | "checklist_pick"
  /** A checklist entry added with no product, so guests choose one. */
  | "checklist_placeholder"
  /** A product the owner chose themselves for a checklist entry. */
  | "checklist_other"
  /** A product link, from a paste, a share or the extension on a store's page. */
  | "link"
  /** Typed in, with no link. */
  | "typed"
  | "suggestion"
  /** The owner's registry at a store, through the extension. */
  | "store_registry"
  /** A wishlist on another site, through the extension. */
  | "wishlist_import";

export interface ItemOrigin {
  source: ItemSource;
  /**
   * The checklist entry it was added for, such as "infant-car-seat". The keys
   * are the same for everyone. Null for an item that isn't from the checklist.
   */
  checklist_entry: string | null;
}

/**
 * Where an item from the add item form came from. `entry` is the checklist
 * entry the form was opened for, already checked by parseChecklistEntry.
 */
export function itemOrigin(item: {
  title: string | null | undefined;
  url: string | null | undefined;
  entry: string | null | undefined;
}): ItemOrigin {
  const info = item.entry && item.entry !== CHECKLIST_NONE ? checklistEntry(item.entry) : null;
  if (!info) return { source: item.url ? "link" : "typed", checklist_entry: null };

  const { key, name } = info.entry;
  if (!item.url) {
    // The form was filled in with the entry's name. Another name means the owner had a product in mind.
    const unchanged = item.title?.trim().toLowerCase() === name.toLowerCase();
    return { source: unchanged ? "checklist_placeholder" : "checklist_other", checklist_entry: key };
  }
  const link = itemMatchKey(item.url);
  const isPick = link !== null && (CHECKLIST_PICKS[key]?.picks ?? []).some((pick) => itemMatchKey(pick.url) === link);
  return { source: isPick ? "checklist_pick" : "checklist_other", checklist_entry: key };
}
