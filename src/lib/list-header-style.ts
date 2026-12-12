import type { CSSProperties } from "react";
import { patternTile, patternTileSvg, type ListHeader } from "./list-headers";

// A list's band on the website, in light and dark mode. Put
// listHeaderVars(header) on the band, with HEADER_BAND for its color and
// pattern and HEADER_INK for small labels on it. The phone app draws its own
// band from list-headers.ts, so this stays out of that file.

export const HEADER_BAND =
  "bg-(--header-bg) [background-image:var(--header-image)] [background-size:var(--header-size)] dark:bg-(--header-bg-dark) dark:[background-image:var(--header-image-dark)]";
export const HEADER_INK = "text-(--header-ink) dark:text-(--header-ink-dark)";
export const HEADER_TINT = "bg-(--header-tint) dark:bg-(--header-tint-dark)";

/** A pattern tile as a CSS background image, or none for Plain. */
function tileImage(patternId: string, color: string, scale: number): { image: string; size: string } {
  // Dots stay a CSS gradient, exactly as the band drew them before.
  if (patternId === "dots") {
    const step = 20 * scale;
    return { image: `radial-gradient(${color} 1.4px, transparent 1.4px)`, size: `${step}px ${step}px` };
  }
  const tile = patternTile(patternId, color);
  if (!tile) return { image: "none", size: "auto" };
  const size = tile.size * scale;
  return {
    image: `url("data:image/svg+xml,${encodeURIComponent(patternTileSvg(tile))}")`,
    size: `${size}px ${size}px`,
  };
}

/**
 * The band's CSS variables. `scale` draws the pattern smaller, for a small
 * copy of the band such as a list's swatch in a menu.
 */
export function listHeaderVars({ color, pattern }: ListHeader, scale = 1): CSSProperties {
  const light = tileImage(pattern.id, color.light.pattern, scale);
  const dark = tileImage(pattern.id, color.dark.pattern, scale);
  return {
    "--header-bg": color.light.bg,
    "--header-bg-dark": color.dark.bg,
    "--header-image": light.image,
    "--header-image-dark": dark.image,
    // Both modes use the same tile, so one size does.
    "--header-size": light.size,
    // The pattern's color on its own, for a fill on or beside the band.
    "--header-tint": color.light.pattern,
    "--header-tint-dark": color.dark.pattern,
    "--header-ink": color.light.ink,
    "--header-ink-dark": color.dark.ink,
  } as CSSProperties;
}
