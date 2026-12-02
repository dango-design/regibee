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

/**
 * The pattern as a mask, for a picture of it in the picker: put it on an
 * element with a background color, such as `bg-current`, and the shapes show
 * in that color. Unlike eventPatternStyle, the color can come from a CSS
 * class, so it follows dark mode. Null for Plain.
 */
export function eventPatternMaskStyle(patternId: string, scale = 1): CSSProperties | null {
  if (patternId === "dots") {
    const size = `${20 * scale}px ${20 * scale}px`;
    const image = "radial-gradient(black 1.6px, transparent 1.6px)";
    return { maskImage: image, WebkitMaskImage: image, maskSize: size, WebkitMaskSize: size };
  }
  const tile = patternTile(patternId, "#000000");
  if (!tile) return null;
  const image = `url("data:image/svg+xml,${encodeURIComponent(patternTileSvg(tile))}")`;
  const size = `${tile.size * scale}px ${tile.size * scale}px`;
  return { maskImage: image, WebkitMaskImage: image, maskSize: size, WebkitMaskSize: size };
}
