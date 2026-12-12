// The fonts to pick from for an invitation's name (src/lib/event-design.ts)
// and a list's title (src/lib/list-headers.ts). The website draws them from
// src/app/invitation-fonts.ts, and the phone app with the closest font the
// phone has (mobile/src/lib/title-fonts.ts). No imports, so the app can share it.

export interface TitleFont {
  id: string;
  label: string;
}

/** The fonts to pick from, in the order the picker shows them. */
export const TITLE_FONTS: TitleFont[] = [
  { id: "modern", label: "Modern" },
  { id: "classic", label: "Classic" },
  { id: "script", label: "Script" },
  { id: "playful", label: "Playful" },
  { id: "typewriter", label: "Typewriter" },
  { id: "elegant", label: "Elegant" },
  { id: "poster", label: "Poster" },
  { id: "handwritten", label: "Handwritten" },
];

export const DEFAULT_TITLE_FONT = "modern";

/** The font to draw, from what's saved. */
export function titleFont(id: string | null | undefined): TitleFont {
  return TITLE_FONTS.find((f) => f.id === id) ?? TITLE_FONTS[0];
}

/** What to save from a value a form sent: a known id, or null for the default. */
export function readTitleFont(value: unknown): string | null {
  return typeof value === "string" && value !== DEFAULT_TITLE_FONT && TITLE_FONTS.some((f) => f.id === value)
    ? value
    : null;
}
