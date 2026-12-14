"use client";

import {
  DEFAULT_EVENT_PATTERN,
  DEFAULT_TITLE_FONT,
  bandIcon,
  eventBackdrop,
  eventPattern,
  invitationScene,
  type EventDesign,
} from "@/lib/event-design";
import { scenePicture, type EventScene } from "@/lib/event-scenes";
import {
  BACKDROP_FILL,
  SCENE_INK,
  SECTION_CARD,
  backdropVars,
  bandFrameLines,
  bandShapeClass,
  sceneInkVars,
  sectionSurface,
} from "@/lib/invitation-style";
import { eventPatternStyle } from "@/lib/event-band-style";
import { eventTheme, type EventType } from "@/lib/events";
import { eventIconComponent } from "@/lib/event-icons";
import { normalizeThemeColor, themeColors } from "@/lib/event-colors";
import { HOST_FILL, HOST_INK, hostColorVars } from "@/lib/host-colors";
import { titleFontStyle } from "@/app/invitation-fonts";
import { cx } from "@/lib/utils/cx";

// The invitation's top drawn small, and the small pictures the invitation
// designer (src/components/invitation-designer.tsx) uses on its choices.

export interface InvitationDesign {
  /** The band's color: "" for the occasion's, or "#rrggbb". */
  color: string;
  /** A pattern id from src/lib/list-headers.ts. */
  pattern: string;
  /** A font id from src/lib/event-design.ts. */
  font: string;
}

const chip =
  "cursor-pointer rounded-xl ring-1 transition outline-none focus-visible:ring-2 focus-visible:ring-brand-solid";

/** Nothing picked yet: the occasion's color, dots and the site's font, and none of the rest. */
export function isDefaultDesign(value: InvitationDesign, design: EventDesign) {
  return (
    !normalizeThemeColor(value.color) &&
    (value.pattern || DEFAULT_EVENT_PATTERN) === DEFAULT_EVENT_PATTERN &&
    (value.font || DEFAULT_TITLE_FONT) === DEFAULT_TITLE_FONT &&
    design.backdrop === "none" &&
    design.shape === "rounded" &&
    design.frame === "none" &&
    design.bodyFont === DEFAULT_TITLE_FONT &&
    design.countdown &&
    !design.icon &&
    design.sectionLayout === "cards" &&
    design.sectionOpacity === 55 &&
    design.sectionBorder === "light" &&
    !design.accent &&
    !design.scene &&
    design.cover === "card" &&
    design.opening === "none" &&
    design.coverMotion === "none"
  );
}

/** A scene drawn small with the event's name on it, for the designs and the form's summary. */
export function SmallScene({
  scene,
  title,
  font,
  className,
  textClass = "text-lg",
}: {
  scene: EventScene;
  /** Left out, only the picture shows. */
  title?: string;
  font?: string;
  className?: string;
  textClass?: string;
}) {
  return (
    <span className={cx("relative flex aspect-[1.6] w-full items-center justify-center overflow-hidden", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small picture, already the right size */}
      <img
        src={scenePicture(scene.id, "small")}
        alt=""
        loading="lazy"
        className="absolute inset-0 size-full object-cover dark:brightness-[0.58]"
      />
      {title !== undefined && (
        // The shade is a filter out here, since the two-line cutoff clips a text shadow into a rectangle.
        <span
          className={cx(
            "relative isolate mb-[14%] px-3 text-center [filter:drop-shadow(0_0_3px_var(--scene-wash))_drop-shadow(0_0_7px_var(--scene-wash))]",
            SCENE_INK,
          )}
          style={sceneInkVars(scene)}
        >
          <span
            className={cx("-mx-1 line-clamp-2 transform-gpu px-1 leading-tight font-bold text-balance text-shadow-none dark:text-shadow-none", textClass)}
            style={titleFontStyle(font)}
          >
            {title.trim() || "Your event"}
          </span>
        </span>
      )}
    </span>
  );
}

/** A small picture of a band shape, for its chip. */
export function ShapeIcon({ shape, frame = "none" }: { shape: string; frame?: string }) {
  // A list's cover across the whole page (LIST_SHAPES in src/lib/list-design.ts).
  if (shape === "band") return <span aria-hidden="true" className="block h-4 w-8 bg-current opacity-60" />;
  const corners =
    shape === "square" ? "rounded-none" : shape === "arch" ? "rounded-t-full rounded-b-sm" : "rounded-md";
  const style = frame === "dashed" ? "border-dashed" : frame === "dotted" ? "border-2 border-dotted" : "";
  return (
    <span aria-hidden="true" className={cx("relative block h-7 w-6 bg-current opacity-60", corners)}>
      {frame !== "none" && <span className={cx("absolute inset-1 border border-white", style, corners)} />}
      {frame === "double" && <span className={cx("absolute inset-[7px] border border-white", corners)} />}
    </span>
  );
}

/** A small picture of the sections' layout, for its chip: two cards, or one sheet with a line. */
export function LayoutIcon({ layout }: { layout: string }) {
  if (layout === "sheet") {
    return (
      <span aria-hidden="true" className="flex h-7 w-6 flex-col justify-center rounded-md bg-current/60">
        <span className="block h-px w-full bg-white" />
      </span>
    );
  }
  return (
    <span aria-hidden="true" className="flex h-7 w-6 flex-col gap-1">
      <span className="block flex-1 rounded-sm bg-current/60" />
      <span className="block flex-1 rounded-sm bg-current/60" />
    </span>
  );
}

/** Two sections with placeholder lines, drawn in the host's layout, for the preview. */
function PreviewSections({ design }: { design: EventDesign }) {
  const surface = sectionSurface(design);
  if (!surface) return null;
  const card = (key: string, widths: string[]) => (
    <span key={key} className={cx(SECTION_CARD, "flex flex-col gap-1.5 rounded-xl")}>
      {widths.map((w) => (
        <span key={w} className={cx("block h-1.5 rounded-full bg-quaternary", w)} />
      ))}
    </span>
  );
  return (
    <span className={cx("mt-3 [&_.invitation-card]:p-3! sm:[&_.invitation-card]:p-3!", surface.inner && "block", surface.outer, "gap-3!")} style={surface.style}>
      <span className={surface.inner || "contents"}>
        {card("a", ["w-2/3", "w-1/2"])}
        {card("b", ["w-1/2", "w-3/4"])}
      </span>
    </span>
  );
}

/**
 * A small picture of the invitation's top: the band in the host's color,
 * pattern, shape and frame, with the icon and the name, on the backdrop with
 * two sample sections. The event form's Invitation section shows it.
 */
export function InvitationTopPreview({
  eventType,
  title,
  value,
  design,
  className,
}: {
  eventType: EventType;
  title: string;
  value: InvitationDesign;
  design: EventDesign;
  className?: string;
}) {
  const color = normalizeThemeColor(value.color);
  const fill = color ? hostColorVars(themeColors(color)) : undefined;
  const theme = eventTheme(eventType);
  const band = color ? HOST_FILL : theme.bg;
  const ink = color ? HOST_INK : theme.icon;
  const pattern = eventPatternStyle(eventPattern(value.pattern).id);
  const iconId = bandIcon(design, eventType);
  const BandIcon = iconId ? eventIconComponent(iconId) : null;
  const backdrop = eventBackdrop(design, value.color, eventType);
  const scene = invitationScene(design);
  if (scene) {
    return (
      <div role="img" aria-label="Preview of the invitation's top" className={cx("overflow-hidden rounded-xl", className)}>
        <SmallScene scene={scene} title={title} font={value.font} textClass="text-2xl" />
      </div>
    );
  }
  return (
    <div
      role="img"
      aria-label="Preview of the invitation's top"
      className={cx("rounded-xl", backdrop ? cx(BACKDROP_FILL, "p-4 ring-1 ring-secondary") : "", className)}
      style={backdrop ? backdropVars(backdrop) : undefined}
    >
      <div
        className={cx(
          "relative overflow-hidden px-4 py-7 text-center",
          design.shape === "rounded" ? "rounded-xl" : bandShapeClass(design.shape),
          design.shape === "arch" && "pt-14",
          band,
        )}
        style={fill}
      >
        {pattern && <span aria-hidden="true" className="absolute inset-0 opacity-70 dark:opacity-10" style={pattern} />}
        {bandFrameLines(design.frame, design.shape).map((line) => (
          <span key={line} aria-hidden="true" className={cx(line, ink)} style={fill} />
        ))}
        <span className="relative flex flex-col items-center gap-2">
          {BandIcon && (
            <span className="flex size-10 items-center justify-center rounded-full bg-primary shadow-xs">
              <BandIcon aria-hidden="true" className={cx("size-5", ink)} style={fill} />
            </span>
          )}
          {/* transform-gpu draws the name in its own layer, apart from the
              see-through pattern under it, so screenshots match from run to run. */}
          <span
            className={cx(
              "transform-gpu font-display text-2xl leading-tight font-bold text-balance text-primary",
              !titleFontStyle(value.font) && "tracking-tight",
            )}
            style={titleFontStyle(value.font)}
          >
            {title.trim() || "Your event"}
          </span>
        </span>
      </div>
      {backdrop && <PreviewSections design={design} />}
    </div>
  );
}
