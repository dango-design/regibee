import { Dancing_Script, Fredoka, Playfair_Display, Special_Elite } from "next/font/google";
import type { CSSProperties } from "react";

// The fonts a host can pick for their invitation's name (src/lib/event-design.ts).
// Only the invitation's title uses them, so none preload: each loads when
// an invitation in it shows. They're in their own file, not src/app/fonts.ts,
// so adding one doesn't change every page and every Storybook story.

const classic = Playfair_Display({ subsets: ["latin"], weight: ["600", "700"], preload: false });
const script = Dancing_Script({ subsets: ["latin"], weight: ["600", "700"], preload: false });
const playful = Fredoka({ subsets: ["latin"], weight: ["600"], preload: false });
const typewriter = Special_Elite({ subsets: ["latin"], weight: "400", preload: false });

const FONTS: Record<string, { style: CSSProperties }> = { classic, script, playful, typewriter };

/** The style for an invitation's name in this font, or nothing for the site's own. */
export function titleFontStyle(id: string | null | undefined): CSSProperties | undefined {
  return id ? FONTS[id]?.style : undefined;
}
