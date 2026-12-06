// What a list looks like when someone picks it from a menu: its header's
// color and pattern, the kind of list, an icon for that kind, and its photo.
// Loaders that offer lists to pick send one with each list, as `look`, and
// ListSwatch and ListPickCard (src/components/list-swatch.tsx) draw it.
//
// Only relative imports of shared files, so the phone app can use it later.

import { headerChoice, type HeaderChoice } from "./list-headers.ts";
import type { ListOccasion } from "./occasions.ts";
import { occasionLabel } from "./registry-copy.ts";

export interface ListLook {
  /** The owner's header choice, or null for the default band. */
  header: HeaderChoice | null;
  /** "Baby registry", "Birthday", "Wishlist": occasionLabel. */
  kind: string;
  /** An EVENT_ICONS id for the kind of list (src/lib/event-design.ts). */
  icon: string;
  /** The list's own photo, shown in place of the icon. */
  photoUrl: string | null;
}

/** A list offered to pick, with its look. Older servers send no look. */
export interface PickableList {
  id: string;
  title: string;
  look?: ListLook;
}

/** The columns listLook reads. */
export const LIST_LOOK_COLUMNS = "registry_type, event_type, settings, photo_url";

const KIND_ICONS: Record<string, string> = {
  birthday: "cake",
  christmas: "tree",
  wedding: "heart",
  housewarming: "home",
  graduation: "graduation",
};

/** The icon for a kind of list: an EVENT_ICONS id. */
export function listIcon(registryType: string | null, eventType: string | null): string {
  if (registryType === "baby") return "baby";
  return (eventType && KIND_ICONS[eventType]) || "gift";
}

export function listLook(row: {
  registry_type?: string | null;
  event_type?: string | null;
  settings?: unknown;
  photo_url?: string | null;
}): ListLook {
  const registryType = row.registry_type === "baby" ? "baby" : "personal";
  const eventType = (row.event_type ?? null) as ListOccasion | null;
  return {
    header: headerChoice(row.settings),
    kind: occasionLabel(registryType, eventType),
    icon: listIcon(registryType, eventType),
    photoUrl: row.photo_url ?? null,
  };
}
