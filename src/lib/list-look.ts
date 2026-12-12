// What a list looks like when someone picks it from a menu: its header's
// color and pattern, the kind of list, an icon, and its photo.
// Loaders that offer lists to pick send one with each list, as `look`, and
// ListSwatch and ListPickCard (src/components/list-swatch.tsx) draw it.
//
// Only relative imports of shared files, so the phone app can use it later.

import { headerChoice, patternListIcon, type HeaderChoice } from "./list-headers.ts";
import { listKindLabel } from "./occasions.ts";

export interface ListLook {
  /** The owner's header choice, or null for the default band. */
  header: HeaderChoice | null;
  /** "Baby registry", "Wedding registry" or "Wishlist": listKindLabel. */
  kind: string;
  /** An EVENT_ICONS id (src/lib/event-design.ts): listIcon. */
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

/**
 * A list's icon: an EVENT_ICONS id. Baby and wedding registries have their
 * own. A wishlist's follows its header's pattern, so changing the header
 * changes the icon too.
 */
export function listIcon(registryType: string | null, eventType: string | null, patternId?: string | null): string {
  if (registryType === "baby") return "baby";
  if (eventType === "wedding") return "heart";
  return patternListIcon(patternId);
}

export function listLook(row: {
  registry_type?: string | null;
  event_type?: string | null;
  settings?: unknown;
  photo_url?: string | null;
}): ListLook {
  const registryType = row.registry_type === "baby" ? "baby" : "personal";
  const eventType = row.event_type ?? null;
  const header = headerChoice(row.settings);
  return {
    header,
    kind: listKindLabel(registryType, eventType),
    icon: listIcon(registryType, eventType, header?.pattern),
    photoUrl: row.photo_url ?? null,
  };
}
