// The invitation's design: the pattern on its band (events.header_pattern)
// and the font of its name (events.title_font). The band's color is
// events.theme_color (src/lib/event-colors.ts). Everything added after those
// is in events.design (EventDesign below): the page behind the invitation,
// the band's shape and frame, the font of its other words, the countdown,
// and the order of the sections under it.
//
// The patterns are the ones a list's header uses (src/lib/list-headers.ts),
// drawn in white over the band's color. An unknown id, say one a newer
// version saved, falls back to the default.
//
// The website draws the fonts from src/app/invitation-fonts.ts. The phone app
// draws each with the closest font the phone has (mobile/src/lib/title-fonts.ts).
// Only shared files here, so the phone app can share it (@shared/event-design).

import { backdropColors, normalizeThemeColor, themeColors, type BackdropColors } from "./event-colors.ts";
import { HEADER_PATTERNS, patternsFor, type HeaderOccasion, type HeaderPattern } from "./list-headers.ts";
import { DEFAULT_TITLE_FONT, TITLE_FONTS, titleFont, type TitleFont } from "./title-font-choices.ts";
import { occasionFor, type OccasionId, type OccasionTint } from "./occasions.ts";
import { EVENT_SCENES, eventScene, scenesFor, type EventScene } from "./event-scenes.ts";

export { DEFAULT_TITLE_FONT, readTitleFont, TITLE_FONTS, titleFont, type TitleFont } from "./title-font-choices.ts";

export const DEFAULT_EVENT_PATTERN = "dots";

/** The pattern to draw, from what's saved. */
export function eventPattern(id: string | null | undefined): HeaderPattern {
  return HEADER_PATTERNS.find((p) => p.id === id) ?? HEADER_PATTERNS.find((p) => p.id === DEFAULT_EVENT_PATTERN)!;
}

export function readEventPattern(value: unknown): string | null {
  return typeof value === "string" && value !== DEFAULT_EVENT_PATTERN && HEADER_PATTERNS.some((p) => p.id === value)
    ? value
    : null;
}

const EVENT_OCCASIONS: Record<string, HeaderOccasion> = {
  baby_shower: "baby",
  sip_and_see: "baby",
  birthday: "birthday",
  kids_birthday: "birthday",
  christmas: "christmas",
  holiday_party: "christmas",
  gift_exchange: "christmas",
  wedding: "wedding",
  bridal_shower: "wedding",
  engagement: "wedding",
  housewarming: "housewarming",
  graduation: "graduation",
  bachelor: "party",
  retirement: "party",
  gathering: "party",
  potluck: "food",
  meal_train: "food",
};

/** The patterns in the order to show for an occasion: the ones that suit it first. */
export function eventPatternsFor(eventType: string): HeaderPattern[] {
  return patternsFor(EVENT_OCCASIONS[eventType] ?? null);
}

// ---------------------------------------------------------------------------
// events.design: one JSON object, so a new choice needs no new column. It
// holds only what differs from the defaults, under these keys:
//
//   backdrop   a BACKDROPS id
//   shape      a CARD_SHAPES id
//   frame      a CARD_FRAMES id
//   body_font  a BODY_FONTS id
//   section_layout   a SECTION_LAYOUTS id
//   section_opacity  how solid the sections' fill is, 0 to 100 in steps of 5
//   section_border   a SECTION_BORDERS id
//              (the three section_ keys only change anything on a background)
//   icon       an EVENT_ICONS id, or "none" for no icon. Missing means the
//              occasion's icon (defaultEventIcon), so it follows the occasion
//              until the host picks one.
//   countdown  false to hide the countdown on the band
//   photo_placement  a PHOTO_PLACEMENTS id: where the host's photo goes.
//              Only changes anything with a photo. Older app builds don't
//              know it and draw the photo on top.
//   accent     a "#rrggbb" color for the RSVP buttons, the countdown pill
//              and the everyone's-wishlists box. Missing means Regibee's
//              own teal for the button (accentColor).
//   scene      an EVENT_SCENES id (src/lib/event-scenes.ts): the picture
//              behind the invitation, in place of the backdrop
//   scene_motion  false to keep the scene still: nothing falls, flickers or
//              floats on it
//   cover      "none" for no card: the name sits straight on the background
//   opening    an OPENINGS id: what happens when a guest first opens it
//   cover_motion  a COVER_MOTIONS id: a small thing that keeps moving on it
//   reply_effect  a REPLY_EFFECTS id: what happens when a guest replies Going
//              or Maybe. New events start with one (startingReplyEffect);
//              missing means none, as invitations were before it existed.
//   sections   the INVITATION_SECTIONS ids, in the host's order
//
// Read it with eventDesign, which fills in the defaults and skips anything
// it doesn't know, say a value a newer version saved. Save what a form sent
// with readEventDesign. Forms send the same keys.

export interface DesignChoice {
  id: string;
  label: string;
}

/**
 * The page behind the invitation. "match" is a pale shade of the band's
 * color. The others are fixed colors, made pale the same way
 * (backdropColors in src/lib/event-colors.ts).
 */
export const BACKDROPS: (DesignChoice & { color: string | null })[] = [
  { id: "none", label: "None", color: null },
  { id: "match", label: "Match", color: null },
  { id: "cream", label: "Cream", color: "#efdcb4" },
  { id: "blush", label: "Blush", color: "#f2bcbc" },
  { id: "sage", label: "Sage", color: "#bcd3b5" },
  { id: "sky", label: "Sky", color: "#b5d5e6" },
  { id: "lavender", label: "Lavender", color: "#d2c3ec" },
  { id: "sand", label: "Sand", color: "#dcc6a8" },
  { id: "peach", label: "Peach", color: "#f6c7a8" },
  { id: "butter", label: "Butter", color: "#f0e09a" },
  { id: "mint", label: "Mint", color: "#b3e2d2" },
  { id: "stone", label: "Stone", color: "#cfcbc6" },
];

/** The band's corners. Arch rounds its top into an arch. */
export const CARD_SHAPES: DesignChoice[] = [
  { id: "rounded", label: "Rounded" },
  { id: "square", label: "Square" },
  { id: "arch", label: "Arch" },
];

/** A line drawn inside the band's edge, in its ink. */
export const CARD_FRAMES: DesignChoice[] = [
  { id: "none", label: "None" },
  { id: "line", label: "Line" },
  { id: "double", label: "Double" },
  { id: "dashed", label: "Dashed" },
  { id: "dotted", label: "Dotted" },
];

/**
 * How the sections sit on a background: each in its own card, or all on one
 * sheet with lines between. Without a background they keep their own look.
 */
export const SECTION_LAYOUTS: DesignChoice[] = [
  { id: "cards", label: "Cards" },
  { id: "sheet", label: "Sheet" },
];

/**
 * The edge of each card, or of the sheet. Light is a white line, Gray the
 * site's usual hairline, and Shadow a soft shadow with no line.
 */
export const SECTION_BORDERS: DesignChoice[] = [
  { id: "none", label: "None" },
  { id: "light", label: "Light" },
  { id: "gray", label: "Gray" },
  { id: "shadow", label: "Shadow" },
];

/** The opacity steps for the sections' fill, in percent. */
export const SECTION_OPACITY_STEP = 5;

/** A saved opacity, rounded to a step between 0 and 100, or null when it isn't a number. */
function readOpacity(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const clamped = Math.min(100, Math.max(0, value));
  return Math.round(clamped / SECTION_OPACITY_STEP) * SECTION_OPACITY_STEP;
}

/**
 * Where the host's photo goes. "top" puts it in place of the designed cover,
 * as photos always were. "behind" fills the page behind the invitation with
 * it, with the name and date in white on it. "frame" keeps the designed
 * cover and puts the photo in a circle in place of the icon.
 */
export type PhotoPlacement = "top" | "behind" | "frame";

export const PHOTO_PLACEMENTS: (DesignChoice & { id: PhotoPlacement })[] = [
  { id: "top", label: "On top" },
  { id: "behind", label: "Behind it all" },
  { id: "frame", label: "In a frame" },
];

/** Where the photo goes, or null without a photo. */
export function photoPlacement(
  design: Pick<EventDesign, "photoPlacement">,
  imageUrl: string | null | undefined,
): PhotoPlacement | null {
  if (!imageUrl) return null;
  return design.photoPlacement;
}

/**
 * The scene behind the invitation, or null for none. A photo behind it all
 * takes the scene's place.
 */
export function invitationScene(
  design: Pick<EventDesign, "scene" | "photoPlacement">,
  imageUrl?: string | null,
): EventScene | null {
  return photoPlacement(design, imageUrl) === "behind" ? null : eventScene(design.scene);
}

/**
 * How solid the sections' fill is at least on a photo behind the invitation,
 * so their text stays readable on any photo.
 */
export const PHOTO_BEHIND_OPACITY = 90;

/** The same on a scene, which is calmer than most photos. */
export const SCENE_OPACITY = 85;

/** The least solid the sections' fill can be: on a photo or a scene behind it, nearly solid. */
export function minSectionOpacity(
  design: Pick<EventDesign, "scene" | "photoPlacement">,
  imageUrl?: string | null,
): number {
  if (photoPlacement(design, imageUrl) === "behind") return PHOTO_BEHIND_OPACITY;
  return invitationScene(design, imageUrl) ? SCENE_OPACITY : 0;
}

/**
 * Whether the sections take the host's layout, opacity and border: on a
 * background, a scene, or a photo behind the invitation.
 */
export function hasSectionSurface(
  design: Pick<EventDesign, "backdrop" | "scene" | "photoPlacement">,
  imageUrl?: string | null,
): boolean {
  return (
    design.backdrop !== "none" ||
    photoPlacement(design, imageUrl) === "behind" ||
    invitationScene(design, imageUrl) !== null
  );
}

/** How solid the sections' fill is: the host's, and at least minSectionOpacity. */
export function sectionOpacity(
  design: Pick<EventDesign, "sectionOpacity" | "scene" | "photoPlacement">,
  imageUrl?: string | null,
): number {
  return Math.max(design.sectionOpacity, minSectionOpacity(design, imageUrl));
}

/**
 * The card the name sits on. Without one, the name, who's hosting and the
 * RSVP button sit straight on the background. On a scene that's the better
 * look, since the card covers much of the picture, so picking a scene picks
 * it (withScene) and the designer recommends it.
 */
export const COVERS: (DesignChoice & { id: CoverKind })[] = [
  { id: "none", label: "No card" },
  { id: "card", label: "Card" },
];

export type CoverKind = "card" | "none";

/**
 * The design with a scene, or with none (""). The first scene drops the card,
 * and taking the scene away brings it back. From one scene to another, the
 * host's own choice of card stays.
 */
export function withScene(design: EventDesign, scene: string): EventDesign {
  if (!scene) return { ...design, scene, cover: "card" };
  return { ...design, scene, cover: design.scene ? design.cover : "none" };
}

// ---------------------------------------------------------------------------
// What moves. Guests whose device asks for less motion see none of it. The
// phone app plays the closest it can (mobile/src/components/invitation/motion.tsx).

export interface MotionChoice extends DesignChoice {
  /** Only offered, and only played, when the invitation has this. */
  needs?: "card" | "scene" | "frame" | "pattern" | "icon";
}

/** What a guest sees the first time they open the invitation. It plays once. */
export const OPENINGS: MotionChoice[] = [
  { id: "none", label: "None" },
  { id: "words", label: "Words fade in" },
  { id: "write", label: "Title writes in" },
  { id: "settle", label: "Scene first", needs: "scene" },
  { id: "puff", label: "Puff of confetti" },
  { id: "envelope", label: "Envelope", needs: "card" },
  { id: "fold", label: "Folded card", needs: "card" },
  { id: "sweep", label: "Light sweep", needs: "card" },
  { id: "frame", label: "Frame draws in", needs: "frame" },
  { id: "bloom", label: "Pattern blooms", needs: "pattern" },
];

/** A small thing that keeps moving on the card or the title. */
export const COVER_MOTIONS: MotionChoice[] = [
  { id: "none", label: "None" },
  { id: "foil", label: "Foil title" },
  { id: "snow", label: "Snow on the card", needs: "card" },
  { id: "twinkle", label: "Twinkles", needs: "card" },
  { id: "icon", label: "Moving icon", needs: "icon" },
  { id: "drift", label: "Drifting pattern", needs: "pattern" },
  { id: "tilt", label: "Card tilts", needs: "card" },
];

/** Whether the scene behind the invitation moves (sceneMotion). It does until the host says otherwise. */
export const SCENE_MOTIONS: (DesignChoice & { on: boolean })[] = [
  { id: "moving", label: "Moving", on: true },
  { id: "still", label: "Still", on: false },
];

/** What happens when a guest replies Going or Maybe. */
export const REPLY_EFFECTS: MotionChoice[] = [
  { id: "none", label: "None" },
  { id: "scene", label: "Match the scene", needs: "scene" },
  { id: "confetti", label: "Confetti" },
];

type MotionDesign = Pick<EventDesign, "scene" | "cover" | "frame" | "icon" | "photoPlacement">;

function hasWhatItNeeds(choice: MotionChoice, design: MotionDesign, pattern: string, imageUrl?: string | null): boolean {
  const card = hasColoredCover(design, imageUrl);
  switch (choice.needs) {
    case "card":
      return card;
    case "scene":
      return invitationScene(design, imageUrl) !== null;
    case "frame":
      return card && design.frame !== "none";
    case "pattern":
      return card && pattern !== "plain";
    case "icon":
      // In a frame, the photo takes the icon's place.
      return card && design.icon !== "none" && !imageUrl;
    default:
      return true;
  }
}

/** The choices that work with this invitation, in order. */
export function motionsFor(
  choices: MotionChoice[],
  design: MotionDesign,
  pattern: string | null | undefined,
  imageUrl?: string | null,
): MotionChoice[] {
  return choices.filter((choice) => hasWhatItNeeds(choice, design, eventPattern(pattern).id, imageUrl));
}

/**
 * What to play of a saved choice. One that no longer works, such as Envelope
 * after the host took the card away, falls back to words fading in for an
 * opening, confetti for a reply, and nothing for the rest.
 */
export function playedOpening(
  design: MotionDesign & Pick<EventDesign, "opening">,
  pattern: string | null | undefined,
  imageUrl?: string | null,
): string {
  if (motionsFor(OPENINGS, design, pattern, imageUrl).some((choice) => choice.id === design.opening)) return design.opening;
  return "words";
}

export function playedCoverMotion(
  design: MotionDesign & Pick<EventDesign, "coverMotion">,
  pattern: string | null | undefined,
  imageUrl?: string | null,
): string {
  const works = motionsFor(COVER_MOTIONS, design, pattern, imageUrl).some((choice) => choice.id === design.coverMotion);
  return works ? design.coverMotion : "none";
}

/** What falls when a guest replies: the scene's own snow, petals or leaves, confetti, or nothing. */
export function replyBurst(
  design: Pick<EventDesign, "scene" | "photoPlacement" | "replyEffect">,
  imageUrl?: string | null,
): "snow" | "petals" | "leaves" | "confetti" | null {
  if (design.replyEffect === "none") return null;
  const motion = design.replyEffect === "scene" ? invitationScene(design, imageUrl)?.motion : null;
  return motion === "snow" || motion === "petals" || motion === "leaves" ? motion : "confetti";
}

// Help after a birth, an illness or a loss isn't a party, and Regibee can't
// tell what a get-together or "something else" is for.
const QUIET_EVENTS: string[] = ["meal_train", "gathering", "other"];

/** The reply effect a new event starts with. */
export function startingReplyEffect(eventType: string): string {
  return QUIET_EVENTS.includes(eventType) ? "none" : "scene";
}

/**
 * The font of the band's other words (the occasion and who's hosting) and of
 * the host's message. The title fonts, except Script, which is hard to read
 * at that size, and Poster, which has only capital letters.
 */
export const BODY_FONTS: TitleFont[] = TITLE_FONTS.filter((font) => font.id !== "script" && font.id !== "poster");

/**
 * The icon in the circle at the top of the band. The website draws each with
 * a Lucide icon (src/lib/event-icons.tsx), the phone app with the closest SF
 * Symbol or Material Symbol (mobile/src/components/invitation/event-icon.ts).
 */
export const EVENT_ICONS: DesignChoice[] = [
  { id: "party", label: "Party" },
  { id: "people", label: "People" },
  { id: "cake", label: "Cake" },
  { id: "gift", label: "Gift" },
  { id: "heart", label: "Heart" },
  { id: "ring", label: "Ring" },
  { id: "baby", label: "Baby" },
  { id: "tree", label: "Tree" },
  { id: "snowflake", label: "Snowflake" },
  { id: "star", label: "Star" },
  { id: "sparkles", label: "Sparkles" },
  { id: "graduation", label: "Graduation" },
  { id: "home", label: "Home" },
  { id: "meal", label: "Meal" },
  { id: "drinks", label: "Drinks" },
  { id: "coffee", label: "Coffee" },
  { id: "music", label: "Music" },
  { id: "games", label: "Games" },
  { id: "sun", label: "Sun" },
  { id: "leaf", label: "Leaf" },
];

const ICON_CHOICES: DesignChoice[] = [{ id: "none", label: "None" }, ...EVENT_ICONS];

// Each occasion's icon until the host picks one. Occasions not listed get the party popper.
const OCCASION_ICONS: Partial<Record<OccasionId, string>> = {
  baby_shower: "baby",
  birthday: "cake",
  kids_birthday: "cake",
  gift_exchange: "gift",
  christmas: "tree",
  holiday_party: "sparkles",
  bridal_shower: "heart",
  wedding: "heart",
  engagement: "ring",
  bachelor: "drinks",
  sip_and_see: "baby",
  housewarming: "home",
  graduation: "graduation",
  retirement: "sun",
  holiday: "star",
  potluck: "meal",
  // A meal train is help after a birth, an illness or a loss, not a party.
  meal_train: "meal",
  gathering: "people",
};

/** The icon an occasion starts with. */
export function defaultEventIcon(eventType: string): string {
  return OCCASION_ICONS[eventType as OccasionId] ?? "party";
}

/** The icon to draw on the band: the host's, or the occasion's. Null when the host chose none. */
export function bandIcon(design: Pick<EventDesign, "icon">, eventType: string): string | null {
  if (design.icon === "none") return null;
  return design.icon || defaultEventIcon(eventType);
}

/** The sections under the band, which the host can put in any order. */
export type InvitationSectionId =
  | "details"
  | "message"
  | "updates"
  | "reply"
  | "guests"
  | "wishlists"
  | "signup"
  | "exchange"
  | "comments";

/**
 * Every section, in the order an invitation has always shown them. Each shows
 * only when it has something, as before. Group gifts always come last, since
 * guests start them, not the host.
 */
export const INVITATION_SECTIONS: { id: InvitationSectionId; label: string }[] = [
  { id: "details", label: "Date and place" },
  { id: "message", label: "Message to guests" },
  { id: "updates", label: "Updates from the host" },
  { id: "reply", label: "RSVP" },
  { id: "guests", label: "Guest list" },
  { id: "wishlists", label: "Everyone's wishlists" },
  { id: "signup", label: "Sign-up sheet" },
  { id: "exchange", label: "Gift exchange" },
  { id: "comments", label: "Comments" },
];

const SECTION_IDS = INVITATION_SECTIONS.map((section) => section.id);

export interface EventDesign {
  backdrop: string;
  shape: string;
  frame: string;
  bodyFont: string;
  /** Show the countdown on the band ("12 days to go"). */
  countdown: boolean;
  /** An EVENT_ICONS id, "none", or "" for the occasion's icon (bandIcon). */
  icon: string;
  /** A SECTION_LAYOUTS id. */
  sectionLayout: string;
  /** How solid the sections' fill is, 0 to 100 in steps of 5. */
  sectionOpacity: number;
  /** A SECTION_BORDERS id. */
  sectionBorder: string;
  /** Where the photo goes, when there is one. */
  photoPlacement: PhotoPlacement;
  /** The accent color, "#rrggbb", or "" for Regibee's own (accentColor). */
  accent: string;
  /** An EVENT_SCENES id, or "" for none (invitationScene). */
  scene: string;
  /** The scene's snow, lights, balloons and the like move. Off, it's only the picture. */
  sceneMotion: boolean;
  /** Whether the name sits on a card. */
  cover: CoverKind;
  /** An OPENINGS id (playedOpening). */
  opening: string;
  /** A COVER_MOTIONS id (playedCoverMotion). */
  coverMotion: string;
  /** A REPLY_EFFECTS id (replyBurst). */
  replyEffect: string;
  /** Every section id, in the order to show them. */
  sections: InvitationSectionId[];
}

export const DEFAULT_DESIGN: EventDesign = {
  backdrop: "none",
  shape: "rounded",
  frame: "none",
  bodyFont: DEFAULT_TITLE_FONT,
  countdown: true,
  icon: "",
  sectionLayout: "cards",
  sectionOpacity: 55,
  sectionBorder: "light",
  photoPlacement: "top",
  accent: "",
  scene: "",
  sceneMotion: true,
  cover: "card",
  opening: "none",
  coverMotion: "none",
  replyEffect: "none",
  sections: SECTION_IDS,
};

/** The parts of events.design a ready-made style sets. The countdown and the sections stay the host's. */
export type StyleLook = Pick<
  EventDesign,
  "backdrop" | "shape" | "frame" | "bodyFont" | "scene" | "cover" | "opening" | "coverMotion"
>;

export interface InvitationStyle {
  id: string;
  label: string;
  color: string;
  pattern: string;
  font: string;
  /** What the style changes from the default design. */
  look?: Partial<StyleLook>;
  /** Kinds of event it suits. The picker shows these first. */
  suits?: HeaderOccasion[];
}

/**
 * Ready-made looks: a color, a pattern, a font and the rest of the look
 * together. Picking one sets all of them, and the host can change each after.
 */
export const INVITATION_STYLES: InvitationStyle[] = [
  { id: "garden", label: "Garden party", color: "#a0e4d4", pattern: "flowers", font: "classic", look: { opening: "bloom" }, suits: ["wedding", "housewarming"] },
  { id: "confetti", label: "Confetti", color: "#f9eb80", pattern: "confetti", font: "playful", look: { opening: "puff" }, suits: ["birthday", "party"] },
  { id: "sweet", label: "Sweet", color: "#f9b8b9", pattern: "hearts", font: "script", look: { opening: "write" }, suits: ["baby", "wedding"] },
  { id: "starry", label: "Starry night", color: "#d9c8f0", pattern: "dreams", font: "classic", look: { opening: "words", coverMotion: "twinkle" }, suits: ["baby"] },
  { id: "cozy", label: "Cozy winter", color: "#c3e3e8", pattern: "snowflakes", font: "typewriter", look: { opening: "words", coverMotion: "snow" }, suits: ["christmas"] },
  { id: "simple", label: "Simple", color: "#ffd2b3", pattern: "plain", font: "modern", look: { opening: "words" } },
  {
    id: "elegant",
    label: "Elegant",
    color: "#e6dccf",
    pattern: "plain",
    font: "elegant",
    look: { shape: "arch", frame: "double", backdrop: "cream", bodyFont: "elegant", opening: "envelope", coverMotion: "foil" },
    suits: ["wedding"],
  },
  {
    id: "cheers",
    label: "Cheers",
    color: "#f1cd78",
    pattern: "cheers",
    font: "poster",
    look: { frame: "line", backdrop: "butter", opening: "sweep" },
    suits: ["party", "wedding"],
  },
  {
    id: "picnic",
    label: "Picnic",
    color: "#ff9f8a",
    pattern: "gingham",
    font: "handwritten",
    look: { frame: "dashed", backdrop: "cream", bodyFont: "handwritten", opening: "frame" },
    suits: ["food", "party", "outdoors"],
  },
  {
    id: "game-night",
    label: "Game night",
    color: "#a0e4d4",
    pattern: "games",
    font: "poster",
    look: { shape: "square", frame: "dotted", opening: "fold" },
    suits: ["party", "games"],
  },
  {
    id: "dance",
    label: "Dance party",
    color: "#eeb2d1",
    pattern: "music",
    font: "playful",
    look: { shape: "arch", backdrop: "blush", opening: "words", coverMotion: "icon" },
    suits: ["birthday", "party"],
  },
  {
    id: "grad",
    label: "Cap and gown",
    color: "#93c4e8",
    pattern: "grad",
    font: "poster",
    look: { frame: "double", backdrop: "sky", opening: "puff" },
    suits: ["graduation"],
  },
  {
    id: "beach",
    label: "Beach day",
    color: "#93c4e8",
    pattern: "beach",
    font: "handwritten",
    look: { shape: "arch", backdrop: "sand", bodyFont: "handwritten", opening: "write" },
    suits: ["outdoors"],
  },
  {
    id: "spooky",
    label: "Spooky",
    color: "#d9c8f0",
    pattern: "spooky",
    font: "typewriter",
    look: { frame: "dashed", backdrop: "lavender", bodyFont: "typewriter", opening: "words" },
  },
];

/**
 * Each scene as a ready-made design: the scene with no card on it, and the
 * title's font that suits it. The color and pattern are for the card, if the
 * host turns it on.
 */
export const SCENE_DESIGNS: InvitationStyle[] = EVENT_SCENES.map((scene) => ({
  id: scene.id,
  label: scene.label,
  color: scene.color,
  pattern: scene.pattern,
  font: scene.font,
  look: { scene: scene.id, cover: "none", opening: "words" },
  suits: scene.suits,
}));

/** A style's whole look: what it sets, and the defaults for the rest. */
export function styleLook(style: InvitationStyle): StyleLook {
  return {
    backdrop: style.look?.backdrop ?? DEFAULT_DESIGN.backdrop,
    shape: style.look?.shape ?? DEFAULT_DESIGN.shape,
    frame: style.look?.frame ?? DEFAULT_DESIGN.frame,
    bodyFont: style.look?.bodyFont ?? DEFAULT_DESIGN.bodyFont,
    scene: style.look?.scene ?? DEFAULT_DESIGN.scene,
    cover: style.look?.cover ?? DEFAULT_DESIGN.cover,
    opening: style.look?.opening ?? DEFAULT_DESIGN.opening,
    coverMotion: style.look?.coverMotion ?? DEFAULT_DESIGN.coverMotion,
  };
}

/** The design with a style's look, keeping the host's countdown and sections. */
export function withStyle(design: EventDesign, style: InvitationStyle): EventDesign {
  return { ...design, ...styleLook(style) };
}

/**
 * The accent that goes with each ready-made design, for a button with white
 * words. Picked by eye from its picture: a design's own pale color, darkened,
 * comes out gray. A new design needs one here.
 */
export const STYLE_ACCENTS: Record<string, string> = {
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
  "print-cookout": "#b3382c",
  "paper-games": "#1a6e64",
  "paper-pizza": "#b8321f",
  "paper-pool": "#1c6f88",
  "paper-court": "#b0452a",
  "print-stadium": "#1f5f9c",
  "paper-stage": "#a32a5c",
  "print-movies": "#b03a44",
  "painted-campfire": "#a8451c",
  "painted-brunch": "#a8485c",
  "print-cocktails": "#a8432c",
  "painted-books": "#2c6864",
};

export const STYLE_ACCENT_COLORS = new Set(Object.values(STYLE_ACCENTS));

/**
 * The accent that goes with a ready-made design. Picking a design or a scene
 * sets it, whatever the buttons' color was before. The host can change it after.
 */
export function styleAccent(style: InvitationStyle): string {
  return STYLE_ACCENTS[style.id] ?? themeColors(style.color).ink;
}

/** The accent that goes with a scene (an EVENT_SCENES id), or "" for one it doesn't know. */
export function sceneAccent(scene: string): string {
  const style = SCENE_DESIGNS.find((option) => option.id === scene);
  return style ? styleAccent(style) : "";
}

/**
 * The ready-made style the invitation looks like, if it's one of them: the
 * same color, pattern, font and look. What moves on it doesn't count, so an
 * invitation from before that existed still matches its style.
 */
export function matchingStyle(
  value: { color: string; pattern: string; font: string },
  design: EventDesign,
): InvitationStyle | undefined {
  const color = normalizeThemeColor(value.color);
  return [...INVITATION_STYLES, ...SCENE_DESIGNS].find((style) => {
    const look = styleLook(style);
    return (
      color === style.color &&
      value.pattern === style.pattern &&
      value.font === style.font &&
      design.backdrop === look.backdrop &&
      design.shape === look.shape &&
      design.frame === look.frame &&
      design.bodyFont === look.bodyFont &&
      design.scene === look.scene &&
      design.cover === look.cover
    );
  });
}

/** The styles in the order to show for an event: the ones that suit it first. */
export function stylesFor(eventType: string): InvitationStyle[] {
  return stylesForOccasion(eventOccasion(eventType));
}

/** The kind of event for the patterns, styles and scenes that suit it, or null for none of its own. */
export function eventOccasion(eventType: string): HeaderOccasion | null {
  return EVENT_OCCASIONS[eventType] ?? null;
}

/** The styles with the ones that suit an occasion first. A list's designer uses it too (src/lib/list-design.ts). */
export function stylesForOccasion(occasion: HeaderOccasion | null): InvitationStyle[] {
  if (!occasion) return INVITATION_STYLES;
  const suits = INVITATION_STYLES.filter((style) => style.suits?.includes(occasion));
  return [...suits, ...INVITATION_STYLES.filter((style) => !suits.includes(style))];
}

/** The scenes as designs, in the order to show for an event: the ones that suit it first. */
export function sceneDesignsFor(eventType: string): InvitationStyle[] {
  return sceneDesignsForOccasion(eventOccasion(eventType));
}

export function sceneDesignsForOccasion(occasion: HeaderOccasion | null): InvitationStyle[] {
  return scenesFor(occasion).map((scene) => SCENE_DESIGNS.find((style) => style.id === scene.id)!);
}

// ---------------------------------------------------------------------------
// The designer's gallery. Scenes and cards are in it together: to a host, each
// is a design.

/** How many tiles the gallery shows before "See all designs". The last is the host's own photo. */
export const GALLERY_SIZE = 6;

/** The kinds of event designs suit, to narrow all of them down by. */
export const DESIGN_KINDS: { id: HeaderOccasion; label: string }[] = [
  { id: "baby", label: "Baby" },
  { id: "birthday", label: "Birthday" },
  { id: "wedding", label: "Wedding" },
  { id: "christmas", label: "Holidays" },
  { id: "party", label: "Party" },
  { id: "food", label: "Food" },
  { id: "games", label: "Games and sports" },
  { id: "outdoors", label: "Outdoors" },
  { id: "housewarming", label: "New home" },
  { id: "graduation", label: "Graduation" },
];

/**
 * Every ready-made design, the ones that suit the occasion first, and the ones
 * made only for a baby last when it isn't for one. Two scenes, then a card,
 * and so on, so the first few show both.
 */
export function galleryDesigns(occasion: HeaderOccasion | null): InvitationStyle[] {
  const mix = (scenes: InvitationStyle[], cards: InvitationStyle[]) => {
    const mixed: InvitationStyle[] = [];
    for (let i = 0; i * 2 < scenes.length || i < cards.length; i++) {
      mixed.push(...scenes.slice(i * 2, i * 2 + 2), ...cards.slice(i, i + 1));
    }
    return mixed;
  };
  const suits = (style: InvitationStyle) => Boolean(occasion && style.suits?.includes(occasion));
  const onlyBaby = (style: InvitationStyle) => !suits(style) && style.suits?.length === 1 && style.suits[0] === "baby";
  const others = (style: InvitationStyle) => !suits(style) && !onlyBaby(style);
  const scenes = sceneDesignsForOccasion(occasion);
  const cards = stylesForOccasion(occasion);
  return [suits, others, onlyBaby].flatMap((group) => mix(scenes.filter(group), cards.filter(group)));
}

/** The first few designs, with the one that's picked always among them. */
export function firstDesigns(designs: InvitationStyle[], count: number, pickedId: string | null): InvitationStyle[] {
  const first = designs.slice(0, count);
  const picked = designs.find((style) => style.id === pickedId);
  return picked && !first.includes(picked) ? [...first.slice(0, count - 1), picked] : first;
}

/**
 * The ready-made design an invitation has, even after the host changed a few
 * things on it: the one it looks like exactly, the one they just picked, or
 * its scene's. Null for a look of their own.
 */
export function designInUse(
  value: { color: string; pattern: string; font: string },
  design: EventDesign,
  lastPicked: InvitationStyle | null,
): InvitationStyle | null {
  const exact = matchingStyle(value, design);
  if (exact) return exact;
  if (lastPicked && styleLook(lastPicked).scene === design.scene) return lastPicked;
  return SCENE_DESIGNS.find((style) => style.id === design.scene) ?? null;
}

/** The scenes in the order to show for an event: the ones that suit it first. */
export function eventScenesFor(eventType: string): EventScene[] {
  return scenesFor(EVENT_OCCASIONS[eventType] ?? null);
}

/** How many scenes the picker shows before "More scenes". */
export const SCENES_SHOWN = 6;

/** How many styles the picker shows before "More styles". */
export const STYLES_SHOWN = 6;

function choice(list: DesignChoice[], value: unknown, fallback: string): string {
  return typeof value === "string" && list.some((item) => item.id === value) ? value : fallback;
}

/**
 * Every section, in the order saved. Ids it doesn't know are skipped. A
 * section missing from it, such as one added after the host saved, goes
 * right after the section it follows by default, or first.
 */
export function sectionOrder(saved: unknown): InvitationSectionId[] {
  const order: InvitationSectionId[] = [];
  if (Array.isArray(saved)) {
    for (const id of saved) {
      if (SECTION_IDS.includes(id) && !order.includes(id)) order.push(id);
    }
  }
  SECTION_IDS.forEach((id, index) => {
    if (order.includes(id)) return;
    const before = SECTION_IDS.slice(0, index).reverse().find((earlier) => order.includes(earlier));
    order.splice(before ? order.indexOf(before) + 1 : 0, 0, id);
  });
  return order;
}

/** The design to draw, from events.design. Anything missing or unknown is the default. */
export function eventDesign(saved: unknown): EventDesign {
  const raw = saved && typeof saved === "object" && !Array.isArray(saved) ? (saved as Record<string, unknown>) : {};
  return {
    backdrop: choice(BACKDROPS, raw.backdrop, DEFAULT_DESIGN.backdrop),
    shape: choice(CARD_SHAPES, raw.shape, DEFAULT_DESIGN.shape),
    frame: choice(CARD_FRAMES, raw.frame, DEFAULT_DESIGN.frame),
    bodyFont: choice(BODY_FONTS, raw.body_font, DEFAULT_DESIGN.bodyFont),
    countdown: raw.countdown !== false,
    icon: choice(ICON_CHOICES, raw.icon, DEFAULT_DESIGN.icon),
    sectionLayout: choice(SECTION_LAYOUTS, raw.section_layout, DEFAULT_DESIGN.sectionLayout),
    sectionOpacity: readOpacity(raw.section_opacity) ?? DEFAULT_DESIGN.sectionOpacity,
    sectionBorder: choice(SECTION_BORDERS, raw.section_border, DEFAULT_DESIGN.sectionBorder),
    photoPlacement: choice(PHOTO_PLACEMENTS, raw.photo_placement, DEFAULT_DESIGN.photoPlacement) as PhotoPlacement,
    accent: normalizeThemeColor(raw.accent) ?? DEFAULT_DESIGN.accent,
    scene: eventScene(typeof raw.scene === "string" ? raw.scene : null)?.id ?? DEFAULT_DESIGN.scene,
    sceneMotion: raw.scene_motion !== false,
    cover: raw.cover === "none" ? "none" : "card",
    opening: choice(OPENINGS, raw.opening, DEFAULT_DESIGN.opening),
    coverMotion: choice(COVER_MOTIONS, raw.cover_motion, DEFAULT_DESIGN.coverMotion),
    replyEffect: choice(REPLY_EFFECTS, raw.reply_effect, DEFAULT_DESIGN.replyEffect),
    sections: sectionOrder(raw.sections),
  };
}

/** What events.design holds for a design: only what differs from the defaults, or null for none. */
export function storedDesign(design: EventDesign): Record<string, unknown> | null {
  const stored: Record<string, unknown> = {};
  if (design.backdrop !== DEFAULT_DESIGN.backdrop) stored.backdrop = design.backdrop;
  if (design.shape !== DEFAULT_DESIGN.shape) stored.shape = design.shape;
  if (design.frame !== DEFAULT_DESIGN.frame) stored.frame = design.frame;
  if (design.bodyFont !== DEFAULT_DESIGN.bodyFont) stored.body_font = design.bodyFont;
  if (!design.countdown) stored.countdown = false;
  if (design.icon) stored.icon = design.icon;
  if (design.sectionLayout !== DEFAULT_DESIGN.sectionLayout) stored.section_layout = design.sectionLayout;
  if (design.sectionOpacity !== DEFAULT_DESIGN.sectionOpacity) stored.section_opacity = design.sectionOpacity;
  if (design.sectionBorder !== DEFAULT_DESIGN.sectionBorder) stored.section_border = design.sectionBorder;
  if (design.photoPlacement !== DEFAULT_DESIGN.photoPlacement) stored.photo_placement = design.photoPlacement;
  const accent = normalizeThemeColor(design.accent);
  if (accent) stored.accent = accent;
  if (design.scene) stored.scene = design.scene;
  if (!design.sceneMotion) stored.scene_motion = false;
  if (design.cover !== DEFAULT_DESIGN.cover) stored.cover = design.cover;
  if (design.opening !== DEFAULT_DESIGN.opening) stored.opening = design.opening;
  if (design.coverMotion !== DEFAULT_DESIGN.coverMotion) stored.cover_motion = design.coverMotion;
  if (design.replyEffect !== DEFAULT_DESIGN.replyEffect) stored.reply_effect = design.replyEffect;
  if (design.sections.some((id, index) => id !== SECTION_IDS[index])) stored.sections = design.sections;
  return Object.keys(stored).length > 0 ? stored : null;
}

/** What to save from the JSON a form sent: the known choices, or null for the defaults. */
export function readEventDesign(value: unknown): Record<string, unknown> | null {
  let parsed = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      parsed = null;
    }
  }
  return storedDesign(eventDesign(parsed));
}

/** Whether a picture fills the page behind the invitation: a scene, or the host's photo. */
export function hasPictureBehind(
  design: Pick<EventDesign, "scene" | "photoPlacement">,
  imageUrl?: string | null,
): boolean {
  return photoPlacement(design, imageUrl) === "behind" || invitationScene(design, imageUrl) !== null;
}

/** The body font to draw, from what's saved. */
export function bodyFont(id: string | null | undefined): TitleFont {
  return BODY_FONTS.find((f) => f.id === id) ?? BODY_FONTS[0];
}

// The website's 100 shades of each occasion's tint (src/styles/theme.css),
// which an invitation's band uses when the host picked no color.
export const TINT_COLORS: Record<OccasionTint, string> = {
  blush: "#ffdfdf",
  sunshine: "#f7efa9",
  mint: "#cdf6e9",
  teal: "#def1f4",
};

/**
 * Whether the cover is the host's to design: no photo, or a photo in a
 * frame. A photo on top or behind it all takes the cover's place.
 */
export function hasDesignedCover(
  design: Pick<EventDesign, "photoPlacement">,
  imageUrl: string | null | undefined,
): boolean {
  const placement = photoPlacement(design, imageUrl);
  return placement === null || placement === "frame";
}

/**
 * Whether the invitation has a card in its own color. Without one, because a
 * photo takes its place or the host chose no card, the cover's color
 * (events.theme_color) shows nowhere on the invitation.
 */
export function hasColoredCover(
  design: Pick<EventDesign, "photoPlacement"> & Partial<Pick<EventDesign, "cover">>,
  imageUrl: string | null | undefined,
): boolean {
  return design.cover !== "none" && hasDesignedCover(design, imageUrl);
}

/** The host's accent color, or null for Regibee's own. */
export function accentColor(design: Pick<EventDesign, "accent">): string | null {
  return normalizeThemeColor(design.accent);
}

/**
 * The color of the everyone's-wishlists box: the accent, or else the cover's
 * color while the invitation has a colored cover. Null for no fill.
 */
export function giftListsColor(
  design: Pick<EventDesign, "accent" | "photoPlacement"> & Partial<Pick<EventDesign, "cover">>,
  themeColor: string | null | undefined,
  imageUrl: string | null | undefined,
): string | null {
  return accentColor(design) ?? (hasColoredCover(design, imageUrl) ? normalizeThemeColor(themeColor) : null);
}

/**
 * The page behind the invitation, in light and dark mode, or null for the
 * page's own color. "match" follows the cover: the host's color, or the
 * occasion's. With a photo in the cover's place, it follows the accent.
 */
export function eventBackdrop(
  design: Pick<EventDesign, "backdrop"> & Partial<Pick<EventDesign, "accent" | "photoPlacement" | "cover">>,
  themeColor: string | null | undefined,
  eventType: string,
  imageUrl?: string | null,
): BackdropColors | null {
  const option = BACKDROPS.find((b) => b.id === design.backdrop);
  if (!option || option.id === "none") return null;
  const covered = hasColoredCover(
    { photoPlacement: design.photoPlacement ?? DEFAULT_DESIGN.photoPlacement, cover: design.cover },
    imageUrl,
  );
  const match = covered ? normalizeThemeColor(themeColor) : normalizeThemeColor(design.accent);
  const color = option.color ?? match ?? TINT_COLORS[occasionFor(eventType as OccasionId).tint];
  return backdropColors(color);
}

/** The columns of an event its look is worked out from. */
interface LookColumns {
  event_type: string;
  image_url?: string | null;
  theme_color?: string | null;
  header_pattern?: string | null;
  title_font?: string | null;
  design?: unknown;
}

/**
 * The background's color when the host chose no card, since the cover's color
 * then shows nowhere on the invitation. Null when there's a card, a photo in
 * its place, or no background.
 */
export function backdropWithoutCard(event: LookColumns): BackdropColors | null {
  const design = eventDesign(event.design);
  if (design.cover !== "none" || !hasDesignedCover(design, event.image_url)) return null;
  return eventBackdrop(design, event.theme_color, event.event_type, event.image_url);
}

/**
 * An event's look outside its invitation, for its picture on the Events tab and
 * Home (src/components/event-picture.tsx). Older app builds know only the
 * cover's color and pattern.
 */
export interface EventCardLook {
  /** The cover's color (events.theme_color), or null for the occasion's. */
  themeColor?: string | null;
  /** The pattern on the cover (events.header_pattern), or null for dots. */
  headerPattern?: string | null;
  /** The cover's icon (bandIcon), or null for none. Missing from older servers: use the occasion's. */
  icon?: string | null;
  /** The scene behind the invitation (an EVENT_SCENES id), or null for none. Missing from older servers. */
  scene?: string | null;
  /** The background's color when there's no card (backdropWithoutCard). Missing from older servers. */
  backdrop?: BackdropColors | null;
  /** The font of the event's name (events.title_font), or null for the site's own. Missing from older servers. */
  titleFont?: string | null;
  /** Where the event's photo goes on the invitation, or null without one. Missing from older servers: on top. */
  photoPlacement?: PhotoPlacement | null;
}

export function eventCardLook(event: LookColumns): Required<EventCardLook> {
  const design = eventDesign(event.design);
  return {
    themeColor: event.theme_color ?? null,
    headerPattern: event.header_pattern ?? null,
    icon: bandIcon(design, event.event_type),
    scene: invitationScene(design, event.image_url)?.id ?? null,
    backdrop: backdropWithoutCard(event),
    titleFont: event.title_font ?? null,
    photoPlacement: photoPlacement(design, event.image_url),
  };
}

/**
 * What fills the page behind an invitation, for the band at the top of the
 * event's host page and its bar on a list's page: a photo that's behind it
 * all, the scene, or the background's color when there's no card. With none
 * of them, they draw the cover's color and pattern. Older servers send none.
 */
export interface EventBandLook {
  /** The event's photo, when the host put it behind it all. */
  photo?: string | null;
  /** The scene's id (EVENT_SCENES). */
  scene?: string | null;
  backdrop?: BackdropColors | null;
}

export function eventBandLook(event: LookColumns): Required<EventBandLook> {
  const design = eventDesign(event.design);
  return {
    photo: photoPlacement(design, event.image_url) === "behind" ? (event.image_url ?? null) : null,
    scene: invitationScene(design, event.image_url)?.id ?? null,
    backdrop: backdropWithoutCard(event),
  };
}

/**
 * The order with a section moved one place up (-1) or down (1) among the
 * sections the form lists. The form lists only the sections this event can
 * show, so the move skips the rest, which keep their places around them.
 */
export function moveSection(
  order: InvitationSectionId[],
  id: InvitationSectionId,
  direction: -1 | 1,
  listed: InvitationSectionId[],
): InvitationSectionId[] {
  const shown = order.filter((section) => listed.includes(section));
  const from = shown.indexOf(id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= shown.length) return order;
  const other = shown[to];
  return order.map((section) => (section === id ? other : section === other ? id : section));
}

/** What the form needs to know to list the sections this event can show. */
export interface SectionContext {
  hasMessage: boolean;
  /** Editing an event that exists: it can have updates from the host. */
  editing: boolean;
  /** "draw", "everyone", or null with no gift exchange. */
  exchange: string | null;
  hasSignup: boolean;
}

/** The sections the form lists for an event, in the saved order. */
export function listedSections(order: InvitationSectionId[], context: SectionContext): InvitationSectionId[] {
  return order.filter((id) => {
    switch (id) {
      case "message":
        return context.hasMessage;
      case "updates":
        return context.editing;
      case "wishlists":
        return context.exchange === "everyone";
      case "exchange":
        return Boolean(context.exchange) && context.exchange !== "everyone";
      case "signup":
        return context.hasSignup;
      default:
        return true;
    }
  });
}

/** A section's name in the form. */
export function sectionLabel(id: InvitationSectionId): string {
  return INVITATION_SECTIONS.find((section) => section.id === id)?.label ?? id;
}

/**
 * The order with the listed sections put in a new order (after a drag),
 * each in one of the places the listed sections had. The rest keep theirs.
 */
export function reorderListed(order: InvitationSectionId[], listedOrder: InvitationSectionId[]): InvitationSectionId[] {
  const queue = [...listedOrder];
  return order.map((id) => (listedOrder.includes(id) ? (queue.shift() ?? id) : id));
}

/**
 * What a form sends as the design: what was saved, with only the choices the
 * host changed in the form replaced. A choice this version doesn't know, say
 * one a newer website saved, stays as it was unless the host changed it.
 */
export function designToSend(saved: unknown, edited: EventDesign): Record<string, unknown> {
  const raw = saved && typeof saved === "object" && !Array.isArray(saved) ? { ...(saved as Record<string, unknown>) } : {};
  const before = eventDesign(saved);
  const changed = storedDesign(edited) ?? {};
  const keys: [keyof EventDesign, string][] = [
    ["backdrop", "backdrop"],
    ["shape", "shape"],
    ["frame", "frame"],
    ["bodyFont", "body_font"],
    ["countdown", "countdown"],
    ["icon", "icon"],
    ["sectionLayout", "section_layout"],
    ["sectionOpacity", "section_opacity"],
    ["sectionBorder", "section_border"],
    ["photoPlacement", "photo_placement"],
    ["accent", "accent"],
    ["scene", "scene"],
    ["sceneMotion", "scene_motion"],
    ["cover", "cover"],
    ["opening", "opening"],
    ["coverMotion", "cover_motion"],
    ["replyEffect", "reply_effect"],
    ["sections", "sections"],
  ];
  for (const [field, key] of keys) {
    if (JSON.stringify(before[field]) === JSON.stringify(edited[field])) continue;
    if (key in changed) raw[key] = changed[key];
    else delete raw[key];
  }
  return raw;
}
