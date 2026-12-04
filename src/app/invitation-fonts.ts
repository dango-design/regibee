import type { CSSProperties } from "react";
import { bebasNeue, caveat, cormorantGaramond, dancingScript, fredoka, playfairDisplay, specialElite } from "./invitation-font-faces";

// The fonts a host can pick for their invitation's name and for its other
// words (src/lib/event-design.ts). Only invitations use them, so none
// preload: each loads when an invitation in it shows. They're in their own
// files, not src/app/fonts.ts, so adding one doesn't change every page and
// every Storybook story. The files are kept in the repository (src/assets/fonts).

const FONTS: Record<string, CSSProperties> = {
  classic: playfairDisplay,
  script: dancingScript,
  playful: fredoka,
  typewriter: specialElite,
  elegant: cormorantGaramond,
  poster: bebasNeue,
  handwritten: caveat,
};

/** The style for an invitation's name in this font, or nothing for the site's own. */
export function titleFontStyle(id: string | null | undefined): CSSProperties | undefined {
  return id ? FONTS[id] : undefined;
}

/**
 * The style for the invitation's other words (the occasion, who's hosting,
 * the host's message) in this font, or nothing for the site's own. "modern"
 * is the site's body font, as before.
 */
export function bodyFontStyle(id: string | null | undefined): CSSProperties | undefined {
  if (!id || id === "script" || id === "poster") return undefined;
  // Handwritten's small letters are short, so small text in it reads tiny.
  // font-size-adjust draws it at the x-height of the site's own font.
  if (id === "handwritten") return { ...FONTS[id], fontSizeAdjust: "0.53" };
  return FONTS[id];
}
