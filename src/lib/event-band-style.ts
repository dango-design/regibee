import type { CSSProperties } from "react";
import { patternTile, patternTileSvg } from "./list-headers";

// The pattern on an invitation's band (events.header_pattern), on the
// website. It's drawn in white over the band's color, at the opacity the
// band's dots always had, so it works on any color the host picks, in light
// and dark mode. The phone app draws its own band.

/**
 * The CSS for the pattern layer, or null for Plain. `scale` draws it smaller,
 * so a small swatch in the picker shows more than one shape.
 */
export function eventPatternStyle(patternId: string, scale = 1): CSSProperties | null {
  if (patternId === "dots") {
    return { backgroundImage: "radial-gradient(white 1.4px, transparent 1.4px)", backgroundSize: `${20 * scale}px ${20 * scale}px` };
  }
  const tile = patternTile(patternId, "#ffffff");
  if (!tile) return null;
  return {
    backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(patternTileSvg(tile))}")`,
    backgroundSize: `${tile.size * scale}px ${tile.size * scale}px`,
  };
}
