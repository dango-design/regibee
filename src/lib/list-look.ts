// What a list looks like outside its own page: on its cards, in menus and in
// its link's preview. It's the list's design (src/lib/list-design.ts) or its
// header's color and pattern, with the kind of list, an icon, and its photo.
// Loaders that offer lists to pick send one with each list, as `look`, and
// ListSwatch and ListPickCard (src/components/list-swatch.tsx) draw it.
//
// Only relative imports of shared files, since the phone app shares it.

import { invitationScene } from "./event-design.ts";
import { eventScene, type EventScene } from "./event-scenes.ts";
import { listDesign } from "./list-design.ts";
import { headerChoice, patternListIcon, type HeaderChoice } from "./list-headers.ts";
import { listKindLabel } from "./occasions.ts";

/** What fills the card of a list with a design. */
export interface ListCover {
  /** A scene's id (src/lib/event-scenes.ts) when the list sits on one with no card, or null. */
  scene: string | null;
  /** The cover's color, "#rrggbb", and its HEADER_PATTERNS id, drawn when there's no scene. */
  color: string;
  pattern: string;
  /** Its managers chose to have no icon. */
  noIcon: boolean;
}

export interface ListLook {
  /**
   * The header saved for the list, or null for the default band. A list with
   * a design has the closest header saved too, for app builds that don't know
   * `cover`.
   */
  header: HeaderChoice | null;
  /** From the list's design. Null without one, and missing from older servers: the header is drawn. */
  cover?: ListCover | null;
  /** "Baby registry", "Wedding registry" or "Wishlist": listKindLabel. */
  kind: string;
  /** An EVENT_ICONS id (src/lib/event-design.ts): the one picked in the design, or listIcon. */
  icon: string;
  /** The list's own photo, shown in place of the icon. */
  photoUrl: string | null;
}

/** A list offered to pick, with its look. Older servers send no look. */
export interface PickableList {
  id: string;
  title: string;
  look?: ListLook;
  /** An event can hide its gifts (eventCanHide in src/lib/gifts.ts). Missing from older servers. */
  eventCanHide?: boolean;
  /** A registry, not a wishlist (isRegistry in src/lib/occasions.ts). Missing from older servers. */
  isRegistry?: boolean;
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

/** The cover from a list's settings, or null when nobody picked a design. */
function coverFromDesign(settings: unknown, photoUrl: string | null): { cover: ListCover; icon: string | null } | null {
  const look = listDesign(settings);
  if (!look) return null;
  const { design, color, pattern } = look;
  // A card hides the scene behind it, as on the top of the managers' page (DesignedBand).
  const scene = design.cover === "none" ? invitationScene(design, photoUrl) : null;
  const noIcon = design.icon === "none";
  return { cover: { scene: scene?.id ?? null, color, pattern, noIcon }, icon: noIcon ? null : design.icon || null };
}

/**
 * The cover to draw, with its scene, or null to draw the header. Null too for
 * a scene this version doesn't know, such as a new one in an older app build:
 * the saved header is in that scene's color.
 */
export function drawnCover(look: ListLook | null | undefined): (Omit<ListCover, "scene"> & { scene: EventScene | null }) | null {
  const cover = look?.cover;
  if (!cover) return null;
  const scene = eventScene(cover.scene);
  return cover.scene && !scene ? null : { ...cover, scene };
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
  const photoUrl = row.photo_url ?? null;
  const designed = coverFromDesign(row.settings, photoUrl);
  return {
    header,
    cover: designed?.cover ?? null,
    kind: listKindLabel(registryType, eventType),
    icon: designed?.icon ?? listIcon(registryType, eventType, header?.pattern),
    photoUrl,
  };
}
