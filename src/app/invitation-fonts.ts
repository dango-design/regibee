import type { CSSProperties } from "react";
import { dancingScript, fredoka, playfairDisplay, specialElite } from "./invitation-font-faces";

// The fonts a host can pick for their invitation's name (src/lib/event-design.ts).
// Only the invitation's title uses them, so none preload: each loads when
// an invitation in it shows. They're in their own files, not src/app/fonts.ts,
// so adding one doesn't change every page and every Storybook story. The
// files are kept in the repository (src/assets/fonts).

const FONTS: Record<string, CSSProperties> = {
  classic: playfairDisplay,
  script: dancingScript,
  playful: fredoka,
  typewriter: specialElite,
};

/** The style for an invitation's name in this font, or nothing for the site's own. */
export function titleFontStyle(id: string | null | undefined): CSSProperties | undefined {
  return id ? FONTS[id] : undefined;
}
