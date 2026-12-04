import type { CSSProperties } from "react";
import type { BackdropColors } from "./event-colors";

// The parts of an invitation's design (src/lib/event-design.ts) that the
// website draws with classes: the page behind it, and the band's shape and
// frame. The phone app draws its own (mobile/src/components/invitation/details.tsx).

/** Put on the element behind the invitation, with BACKDROP_FILL. */
export function backdropVars(colors: BackdropColors): CSSProperties {
  return { "--backdrop": colors.light, "--backdrop-dark": colors.dark } as CSSProperties;
}

export const BACKDROP_FILL = "bg-(--backdrop) dark:bg-(--backdrop-dark)";

/**
 * The band's corners. An arch rounds the top into half an ellipse, so the
 * band needs more room at the top (BAND_ARCH_PADDING).
 */
export function bandShapeClass(shape: string): string {
  if (shape === "square") return "rounded-none";
  if (shape === "arch") return "rounded-tl-[50%_30%] rounded-tr-[50%_30%] rounded-b-2xl";
  return "rounded-2xl";
}

export const BAND_ARCH_PADDING = "pt-20 sm:pt-24";

/** The frame's lines, from the outside in, each a class for an element inside the band. */
export function bandFrameLines(frame: string, shape: string): string[] {
  const corners =
    shape === "square"
      ? "rounded-none"
      : shape === "arch"
        ? "rounded-tl-[50%_30%] rounded-tr-[50%_30%] rounded-b-xl"
        : "rounded-xl";
  const line = `pointer-events-none absolute border-current opacity-45 dark:opacity-35 ${corners}`;
  if (frame === "line") return [`${line} inset-3 border-[1.5px]`];
  if (frame === "double") return [`${line} inset-3 border-[1.5px]`, `${line} inset-[18px] border`];
  if (frame === "dashed") return [`${line} inset-3 border-[1.5px] border-dashed`];
  // Dots need a wider border to read as dots.
  if (frame === "dotted") return [`${line} inset-3 border-[2.5px] border-dotted`];
  return [];
}
