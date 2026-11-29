// The invitation's design: the pattern on its band (events.header_pattern)
// and the font of its name (events.title_font). The band's color is
// events.theme_color (src/lib/event-colors.ts).
//
// The patterns are the ones a list's header uses (src/lib/list-headers.ts),
// drawn in white over the band's color. An unknown id, say one a newer
// version saved, falls back to the default.
//
// The website draws the fonts from src/app/invitation-fonts.ts. The phone app
// draws each with the closest font the phone has (mobile/src/lib/title-fonts.ts).
// Only shared files here, so the phone app can share it (@shared/event-design).

import { HEADER_PATTERNS, patternsFor, type HeaderOccasion, type HeaderPattern } from "./list-headers";

export interface TitleFont {
  id: string;
  label: string;
}

/** The fonts to pick from for the invitation's name, in the order the picker shows them. */
export const TITLE_FONTS: TitleFont[] = [
  { id: "modern", label: "Modern" },
  { id: "classic", label: "Classic" },
  { id: "script", label: "Script" },
  { id: "playful", label: "Playful" },
  { id: "typewriter", label: "Typewriter" },
];

export const DEFAULT_TITLE_FONT = "modern";
export const DEFAULT_EVENT_PATTERN = "dots";

/** The font to draw, from what's saved. */
export function titleFont(id: string | null | undefined): TitleFont {
  return TITLE_FONTS.find((f) => f.id === id) ?? TITLE_FONTS[0];
}

/** The pattern to draw, from what's saved. */
export function eventPattern(id: string | null | undefined): HeaderPattern {
  return HEADER_PATTERNS.find((p) => p.id === id) ?? HEADER_PATTERNS.find((p) => p.id === DEFAULT_EVENT_PATTERN)!;
}

/** What to save from a value a form sent: a known id, or null for the default. */
export function readTitleFont(value: unknown): string | null {
  return typeof value === "string" && value !== DEFAULT_TITLE_FONT && TITLE_FONTS.some((f) => f.id === value)
    ? value
    : null;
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
};

/** The patterns in the order to show for an occasion: the ones that suit it first. */
export function eventPatternsFor(eventType: string): HeaderPattern[] {
  return patternsFor(EVENT_OCCASIONS[eventType] ?? null);
}

/**
 * Ready-made looks: a color, a pattern and a font together. Picking one sets
 * all three, and the host can change each after.
 */
export const INVITATION_STYLES: { id: string; label: string; color: string; pattern: string; font: string }[] = [
  { id: "garden", label: "Garden party", color: "#a0e4d4", pattern: "flowers", font: "classic" },
  { id: "confetti", label: "Confetti", color: "#f9eb80", pattern: "confetti", font: "playful" },
  { id: "sweet", label: "Sweet", color: "#f9b8b9", pattern: "hearts", font: "script" },
  { id: "starry", label: "Starry night", color: "#d9c8f0", pattern: "dreams", font: "classic" },
  { id: "cozy", label: "Cozy winter", color: "#c3e3e8", pattern: "snowflakes", font: "typewriter" },
  { id: "simple", label: "Simple", color: "#ffd2b3", pattern: "plain", font: "modern" },
];
