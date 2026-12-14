// A registry's or a wishlist's design: the same choices as an invitation's
// (src/lib/event-design.ts), on the list's guest page. A scene or a background
// behind the page, the cover's color, pattern, shape, frame and icon, the
// photo's place, the fonts, and the accent on the buttons.
//
// It's saved in `registries.settings.design`, next to the header every list
// has had (`settings.header`, src/lib/list-headers.ts). A list with no design
// is drawn from its header, as before. Saving a design also saves the closest
// header (headerFromDesign), which the phone app and the list's cards draw.
//
// Only relative imports of shared files, so the phone app can use it later.

import {
  CARD_SHAPES,
  DEFAULT_DESIGN,
  DEFAULT_EVENT_PATTERN,
  DEFAULT_TITLE_FONT,
  INVITATION_STYLES,
  PHOTO_BEHIND_OPACITY,
  SCENE_DESIGNS,
  accentColor,
  eventDesign,
  eventPattern,
  invitationScene,
  photoPlacement,
  sectionOpacity,
  storedDesign,
  titleFont,
  type DesignChoice,
  type EventDesign,
  type InvitationStyle,
} from "./event-design.ts";
import { normalizeThemeColor, themeColors } from "./event-colors.ts";
import { eventScene } from "./event-scenes.ts";
import { HEADER_COLORS, HEADER_PATTERNS, type HeaderChoice, type HeaderColor, type HeaderOccasion, type ListHeader } from "./list-headers.ts";

/** Where the design is kept in a registry's settings. */
export const DESIGN_SETTING = "design";

export interface ListDesign {
  /** The cover's color, "#rrggbb". */
  color: string;
  /** A HEADER_PATTERNS id. */
  pattern: string;
  /** The title's font: a TITLE_FONTS id. */
  font: string;
  /** Everything else. An accent of "" is the design's own (listAccent). A list never uses the countdown, what moves on a card, or the section order. */
  design: EventDesign;
}

/** The cover's shapes. "band" goes across the whole page, as every list's header did. */
export const LIST_SHAPES: DesignChoice[] = [{ id: "band", label: "Full width" }, ...CARD_SHAPES];

/** The color of a list with no header picked. */
const DEFAULT_COLOR = HEADER_COLORS[0].light.bg;

const LIST_DEFAULTS: EventDesign = { ...DEFAULT_DESIGN, shape: "band", photoPlacement: "frame", sectionOpacity: 95 };

/**
 * The least solid the sheet under the gifts can be on a scene or a photo. A
 * list has far more small text than an invitation, so less shows through.
 */
export const LIST_PICTURE_OPACITY = 95;

/** The design a list's header already looks like, for the designer to start from. */
export function designFromHeader(header: ListHeader): ListDesign {
  return {
    color: header.color.light.bg,
    pattern: header.pattern.id,
    font: header.font ?? DEFAULT_TITLE_FONT,
    design: { ...LIST_DEFAULTS, photoPlacement: header.photo === "cover" ? "top" : "frame" },
  };
}

/** The design saved in a list's settings, or null when nobody picked one. */
export function listDesign(settings: unknown): ListDesign | null {
  const saved = settings && typeof settings === "object" ? (settings as Record<string, unknown>)[DESIGN_SETTING] : null;
  return readListDesign(saved);
}

/** The design to draw from a saved or sent value. Anything it doesn't know is the default. Null when it isn't one. */
export function readListDesign(value: unknown): ListDesign | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const design = eventDesign({ photo_placement: LIST_DEFAULTS.photoPlacement, section_opacity: LIST_DEFAULTS.sectionOpacity, ...raw });
  return {
    color: normalizeThemeColor(raw.color) ?? DEFAULT_COLOR,
    pattern: eventPattern(typeof raw.pattern === "string" ? raw.pattern : DEFAULT_EVENT_PATTERN).id,
    font: titleFont(typeof raw.font === "string" ? raw.font : null).id,
    design: {
      ...design,
      // A design saved with a ready-made design's accent written out follows its scene or card, like one saved with none.
      accent: STYLE_ACCENT_COLORS.has(design.accent) ? "" : design.accent,
      shape: LIST_SHAPES.some((shape) => shape.id === raw.shape) ? (raw.shape as string) : LIST_DEFAULTS.shape,
      // What only an invitation has.
      countdown: true,
      opening: "none",
      coverMotion: "none",
      replyEffect: "none",
      sections: DEFAULT_DESIGN.sections,
    },
  };
}

/**
 * What to save, as plain JSON. The shape, the photo's place and the gifts'
 * fill are always in it: a list's defaults for those aren't an invitation's.
 */
export function storeListDesign({ color, pattern, font, design }: ListDesign): Record<string, unknown> {
  return {
    ...storedDesign({ ...design, countdown: true, opening: "none", coverMotion: "none", replyEffect: "none", sections: DEFAULT_DESIGN.sections }),
    color: normalizeThemeColor(color) ?? DEFAULT_COLOR,
    pattern,
    font,
    shape: design.shape,
    photo_placement: design.photoPlacement,
    section_opacity: design.sectionOpacity,
  };
}

/** Whether two designs draw the same page. */
export function sameListDesign(a: ListDesign, b: ListDesign): boolean {
  const ordered = (look: ListDesign) => JSON.stringify(Object.entries(storeListDesign(look)).sort(([x], [y]) => (x < y ? -1 : 1)));
  return ordered(a) === ordered(b);
}

/** The header color this color is, when it's exactly one: the band then draws as it always has. */
export function headerColorOf(color: string): HeaderColor | null {
  return HEADER_COLORS.find((option) => option.light.bg === color) ?? null;
}

function nearestHeaderColor(color: string): HeaderColor {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const from = rgb(color);
  const distance = (option: HeaderColor) => rgb(option.light.bg).reduce((sum, c, i) => sum + (c - from[i]) ** 2, 0);
  return [...HEADER_COLORS].sort((a, b) => distance(a) - distance(b))[0];
}

/**
 * The header closest to a design, saved with it. The phone app, the list's
 * cards and its link preview draw the header. On a scene it takes the scene's
 * own color and pattern, since the cover's don't show.
 */
export function headerFromDesign({ color, pattern, font, design }: ListDesign): Required<HeaderChoice> {
  const scene = design.cover === "none" ? eventScene(design.scene) : null;
  return {
    color: nearestHeaderColor(scene?.color ?? color).id,
    pattern: scene?.pattern ?? pattern,
    font,
    photo: design.photoPlacement === "frame" ? "circle" : "cover",
  };
}

/**
 * The design after someone changed the list's header in the phone app, which
 * doesn't know about designs yet. Only what they changed moves, so a scene
 * picked on the website stays.
 */
export function designWithHeader(look: ListDesign, before: HeaderChoice | null, after: HeaderChoice): ListDesign {
  const color = after.color === before?.color ? null : HEADER_COLORS.find((option) => option.id === after.color);
  return {
    color: color?.light.bg ?? look.color,
    pattern: after.pattern === before?.pattern ? look.pattern : after.pattern,
    font: after.font && after.font !== before?.font ? after.font : look.font,
    design:
      after.photo && after.photo !== (before?.photo ?? "circle")
        ? { ...look.design, photoPlacement: after.photo === "cover" ? "top" : "frame" }
        : look.design,
  };
}

/** A scene or the photo fills the page behind the list. */
export function listHasPictureBehind(design: EventDesign, photoUrl: string | null | undefined): boolean {
  return photoPlacement(design, photoUrl) === "behind" || invitationScene(design, photoUrl) !== null;
}

/** Whether the gifts sit on one sheet: always on a picture, where words need something solid under them. */
export function giftsOnSheet(design: EventDesign, photoUrl: string | null | undefined): boolean {
  return listHasPictureBehind(design, photoUrl) || (design.backdrop !== "none" && design.sectionLayout === "sheet");
}

/** How solid that sheet is, in percent. */
export function giftsOpacity(design: EventDesign, photoUrl: string | null | undefined): number {
  const own = sectionOpacity(design, photoUrl);
  return listHasPictureBehind(design, photoUrl) ? Math.max(own, LIST_PICTURE_OPACITY, PHOTO_BEHIND_OPACITY) : own;
}

/** The icon on the cover, an EVENT_ICONS id, or null. Across the whole page, as before designs, only one the owner picked shows. */
export function listCoverIcon(design: EventDesign, listIcon: string): string | null {
  if (design.icon === "none") return null;
  return design.icon || (design.shape === "band" ? null : listIcon);
}

// ---------------------------------------------------------------------------
// The accent, and the designer.

const LIST_STYLES: InvitationStyle[] = [...INVITATION_STYLES, ...SCENE_DESIGNS];

/**
 * The accent that goes with each ready-made design, for a button with white
 * words. Picked by eye from its picture: a design's own pale color, darkened,
 * comes out gray. A new design needs one here.
 */
const STYLE_ACCENTS: Record<string, string> = {
  // Cards.
  garden: "#1f7a5f",
  confetti: "#c0365c",
  sweet: "#b03a5b",
  starry: "#5b4a9c",
  cozy: "#2e7387",
  simple: "#a4532a",
  elegant: "#7a5c3a",
  cheers: "#80500a",
  picnic: "#b3382c",
  "game-night": "#1a6e64",
  dance: "#a83e72",
  grad: "#1f5f9c",
  beach: "#1f6f92",
  spooky: "#5f3d91",
  // Scenes.
  "painted-moon": "#5b4a9c",
  "paper-woodland": "#2f6b4c",
  "print-stork": "#2f5f93",
  "painted-ducks": "#1f7268",
  "paper-mobile": "#8a5a44",
  "print-elephants": "#ad4a2a",
  "painted-balloons": "#b8432c",
  "paper-garden": "#b03a5b",
  "painted-garden": "#a83e72",
  "painted-evening": "#4a3a7a",
  "painted-winter": "#b3382c",
  "painted-meadow": "#1f5f9c",
  "paper-balloons": "#2b6a9b",
  "print-garden": "#b03a5b",
  "print-evening": "#6a3a86",
  "paper-winter": "#3f5f8a",
  "print-winter": "#b3382c",
  "painted-night": "#3a3f85",
  "painted-sea": "#1a5f94",
  "paper-sea": "#ad4a2a",
  "print-sea": "#1f6f92",
  "painted-autumn": "#8f5010",
  "paper-autumn": "#a04c1c",
  "print-autumn": "#a8412a",
  "paper-party": "#b8364f",
  "print-dinosaurs": "#2c6b52",
  "paper-space": "#5a3f9e",
  "paper-ocean": "#1c6a84",
  "painted-lavender": "#6246a0",
  "painted-lanterns": "#a34a1c",
  "paper-city": "#7a3a72",
  "painted-aurora": "#1c6874",
  "print-desert": "#a3402c",
  "print-haunted": "#5f3d91",
};

const STYLE_ACCENT_COLORS = new Set(Object.values(STYLE_ACCENTS));

/** The accent that goes with a ready-made design. */
export function styleAccent(style: InvitationStyle): string {
  return STYLE_ACCENTS[style.id] ?? themeColors(style.color).ink;
}

/** The designs with no accent of their own, for the test. */
export function stylesWithoutAccent(): string[] {
  return LIST_STYLES.filter((style) => !STYLE_ACCENTS[style.id]).map((style) => style.id);
}

/**
 * The accent a design has while its managers haven't picked one: its scene's,
 * or that of the ready-made card in its cover's color. Two cards can share a
 * color, and then the pattern decides. Null for Regibee's own teal.
 */
export function defaultAccent({ color, pattern, design }: Pick<ListDesign, "color" | "pattern" | "design">): string | null {
  const scene = SCENE_DESIGNS.find((style) => style.id === design.scene);
  if (scene) return styleAccent(scene);
  const cards = INVITATION_STYLES.filter((style) => style.color === color);
  const card = cards.find((style) => style.pattern === pattern) ?? cards[0];
  return card ? styleAccent(card) : null;
}

/** The accent to draw: the one the managers picked, or the design's own. Null for Regibee's own teal. */
export function listAccent(look: Pick<ListDesign, "color" | "pattern" | "design">): string | null {
  return accentColor(look.design) ?? defaultAccent(look);
}

/**
 * Which ready-made designs and patterns to show first: a baby's or a
 * wedding's for those registries. A wishlist's kind doesn't matter (see "List
 * occasions" in CLAUDE.md), so it follows the pattern the list has now: one
 * with Christmas trees gets the winter scenes first.
 */
export function designOccasion(kind: HeaderOccasion | null, pattern: string): HeaderOccasion | null {
  return kind ?? HEADER_PATTERNS.find((option) => option.id === pattern)?.suits?.[0] ?? null;
}
