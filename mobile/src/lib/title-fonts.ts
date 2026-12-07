// The font of an invitation's name, as the phone draws it. The host picks a
// font id from TITLE_FONTS (src/lib/event-design.ts). The website loads a web
// font for each (src/app/invitation-fonts.ts). The app uses the closest font
// the phone already has, so no new native build is needed.
//
// "modern" is the app's own heading font, Bricolage Grotesque.

import { Platform, type TextStyle } from "react-native";

import { bodyFont, titleFont } from "@shared/event-design";

import { fonts } from "@/lib/theme";

const IOS: Record<string, string> = {
  classic: "Georgia",
  script: "Snell Roundhand",
  playful: "Chalkboard SE",
  typewriter: "American Typewriter",
  elegant: "Didot",
  poster: "Futura-CondensedExtraBold",
  handwritten: "Noteworthy",
};

// Android has fewer fonts, so a few share one. Weight and capitals tell them
// apart (titleFontStyle).
const ANDROID: Record<string, string> = {
  classic: "serif",
  script: "cursive",
  playful: "casual",
  typewriter: "monospace",
  elegant: "serif",
  poster: "sans-serif-condensed",
  handwritten: "casual",
};

/** Fonts drawn in their regular weight: their bold faces are hard to read, or the font is bold already. */
const REGULAR = new Set(["script", "elegant", "handwritten"]);

/**
 * The style for an invitation's name in the host's font. Null for the
 * default (modern), so the text keeps its own heading style.
 */
export function titleFontStyle(id: string | null | undefined): TextStyle | null {
  const font = titleFont(id);
  if (font.id === "modern") return null;
  const family = Platform.OS === "ios" ? IOS[font.id] : ANDROID[font.id];
  if (!family) return null;
  // iPhone picks the bold face of the family from fontWeight.
  // Futura-CondensedExtraBold names its face, so it needs no weight.
  if (font.id === "poster") {
    return {
      fontFamily: family,
      fontWeight: Platform.OS === "ios" ? "normal" : "bold",
      textTransform: "uppercase",
      letterSpacing: 0.5,
    };
  }
  return {
    fontFamily: family,
    fontWeight: REGULAR.has(font.id) ? "normal" : "bold",
    letterSpacing: 0,
  };
}

/** The style for a font's name in the picker, in that font. */
export function titleFontPreviewStyle(id: string): TextStyle {
  return titleFontStyle(id) ?? { fontFamily: fonts.display };
}

const BODY_IOS: Record<string, string> = {
  classic: "Georgia",
  playful: "Chalkboard SE",
  typewriter: "American Typewriter",
  elegant: "Didot",
  handwritten: "Noteworthy",
};

/**
 * The style for the invitation's other words (the occasion, who's hosting
 * and the host's message) in the host's body font (BODY_FONTS in
 * src/lib/event-design.ts). Null for the default, the system font.
 */
export function bodyFontStyle(id: string | null | undefined): TextStyle | null {
  const font = bodyFont(id);
  if (font.id === "modern") return null;
  const family = Platform.OS === "ios" ? BODY_IOS[font.id] : ANDROID[font.id];
  return family ? { fontFamily: family } : null;
}
