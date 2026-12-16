import type { CSSProperties } from "react";
import type { BackdropColors } from "./event-colors";
import { hasSectionSurface, sectionOpacity, type EventDesign } from "./event-design";
import type { EventScene } from "./event-scenes";

// The parts of an invitation's design (src/lib/event-design.ts) that the
// website draws with classes: the page behind it, and the band's shape and
// frame. The phone app draws its own (mobile/src/components/invitation/details.tsx).

/** Put on the element behind the invitation, with BACKDROP_FILL. */
export function backdropVars(colors: BackdropColors): CSSProperties {
  return { "--backdrop": colors.light, "--backdrop-dark": colors.dark } as CSSProperties;
}

/** The page under a scene that stands at the top of it (SceneStage): the picture's ground, dimmed in dark mode as the picture is. */
export function sceneGround(scene: Pick<EventScene, "ground">): BackdropColors {
  return { light: scene.ground, dark: `color-mix(in srgb, ${scene.ground} 58%, black)` };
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

// ---------------------------------------------------------------------------
// The sections on a background (SECTION_LAYOUTS and SECTION_BORDERS in
// src/lib/event-design.ts). Each section's outer box has the class
// SECTION_CARD, and the RSVP's box, which can hold more than one, has
// SECTION_GROUP. Those classes draw nothing on their own. On a background,
// the element around the sections takes sectionSurface's classes, which give
// every SECTION_CARD inside it the host's fill, border and padding, over the
// section's own look. So a new section on the invitation needs SECTION_CARD
// on its outer box.

export const SECTION_CARD = "invitation-card";

// The host's accent color (design.accent). EventInvitation puts
// accentScope's class and colors on its outer box when the host picked an
// accent. A button inside it, such as the RSVP form's Send RSVP, adds
// ACCENT_BUTTON to take the accent; outside an invitation with one, it keeps
// its own look. So the RSVP form needs no prop for it.
const ACCENT_SCOPE = "invitation-accent";

export function accentScope(accent: { solid: string; onSolid: string } | null): {
  className?: string;
  style?: CSSProperties;
} {
  if (!accent) return {};
  return {
    className: ACCENT_SCOPE,
    style: { "--invitation-accent": accent.solid, "--invitation-on-accent": accent.onSolid } as CSSProperties,
  };
}

export const ACCENT_BUTTON =
  "in-[.invitation-accent]:!bg-(--invitation-accent) in-[.invitation-accent]:!text-(--invitation-on-accent) in-[.invitation-accent]:hover:brightness-95";
export const SECTION_GROUP = "invitation-group";

const CARDS =
  "flex flex-col gap-6 [&_.invitation-card]:rounded-2xl [&_.invitation-card]:border [&_.invitation-card]:border-(--section-line) [&_.invitation-card]:bg-(--section-fill) [&_.invitation-card]:p-4 [&_.invitation-card]:shadow-(--section-shadow) sm:[&_.invitation-card]:p-5";

// The sheet clips the line above its first section (-mt-px inside overflow-hidden).
const SHEET_OUTER =
  "overflow-hidden rounded-2xl border border-(--section-line) bg-(--section-fill) shadow-(--section-shadow)";
const SHEET_INNER =
  "-mt-px flex flex-col [&_.invitation-card]:rounded-none [&_.invitation-card]:border-x-0 [&_.invitation-card]:border-t [&_.invitation-card]:border-b-0 [&_.invitation-card]:border-secondary [&_.invitation-card]:bg-transparent [&_.invitation-card]:p-4 [&_.invitation-card]:shadow-none sm:[&_.invitation-card]:p-5 [&_.invitation-group]:gap-0";

const LINES: Record<string, string> = {
  light: "[--section-line:rgb(255_255_255/0.8)] dark:[--section-line:rgb(255_255_255/0.1)]",
  gray: "[--section-line:var(--color-border-secondary)]",
};
const SHADOW = "[--section-shadow:0_1px_3px_rgb(16_24_40/0.1),0_1px_2px_rgb(16_24_40/0.06)]";

export interface SectionSurface {
  /** On the element around the sections, or the sheet. */
  outer: string;
  /** Inside the sheet, around the sections. Empty for cards. */
  inner: string;
  style: CSSProperties;
}

/**
 * The classes that draw the sections in the host's layout, opacity and
 * border. Null without a background, a scene or a photo behind the
 * invitation: the sections keep their own look. On a scene or a photo, the
 * fill is more solid (sectionOpacity in src/lib/event-design.ts).
 */
export function sectionSurface(
  design: Pick<EventDesign, "backdrop" | "scene" | "photoPlacement" | "sectionLayout" | "sectionOpacity" | "sectionBorder">,
  imageUrl?: string | null,
): SectionSurface | null {
  if (!hasSectionSurface(design, imageUrl)) return null;
  const line = LINES[design.sectionBorder] ?? "[--section-line:transparent]";
  const shadow = design.sectionBorder === "shadow" ? SHADOW : "[--section-shadow:0_0_#0000]";
  const vars = `${line} ${shadow}`;
  const style = {
    "--section-fill": `color-mix(in srgb, var(--color-bg-primary) ${sectionOpacity(design, imageUrl)}%, transparent)`,
  } as CSSProperties;
  return design.sectionLayout === "sheet"
    ? { outer: `${SHEET_OUTER} ${vars}`, inner: SHEET_INNER, style }
    : { outer: `${CARDS} ${vars}`, inner: "", style };
}

// ---------------------------------------------------------------------------
// Words straight on a scene (src/lib/event-scenes.ts), with no card under
// them: the scene's ink, with a soft shade of the picture's own color behind.
// In dark mode the picture is dimmed, so the words are always white.

/** Put on the words' box, with sceneInkVars. */
export const SCENE_INK =
  "[--scene-ink:var(--scene-ink-light)] [--scene-wash:var(--scene-wash-light)] dark:[--scene-ink:#fff] dark:[--scene-wash:#05070f] text-(--scene-ink) [text-shadow:0_0_26px_var(--scene-wash),0_0_10px_var(--scene-wash)] dark:[text-shadow:0_1px_12px_rgb(5_7_15/0.7)]";

/** The shade behind the words, for an element behind them. */
export const SCENE_WASH =
  "pointer-events-none absolute -inset-x-10 -inset-y-14 -z-10 bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--scene-wash)_58%,transparent),transparent)] dark:opacity-50";

export function sceneInkVars(scene: Pick<EventScene, "ink" | "wash">): CSSProperties {
  return {
    "--scene-ink-light": scene.ink === "light" ? "#fff" : "rgb(35 27 24)",
    "--scene-wash-light": scene.wash,
  } as CSSProperties;
}
