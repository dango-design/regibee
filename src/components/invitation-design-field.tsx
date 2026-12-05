"use client";

import { useState } from "react";
import { Ban, Check, ChevronDown } from "lucide-react";
import {
  BACKDROPS,
  BODY_FONTS,
  CARD_FRAMES,
  CARD_SHAPES,
  DEFAULT_EVENT_PATTERN,
  DEFAULT_TITLE_FONT,
  EVENT_ICONS,
  SECTION_BORDERS,
  SECTION_LAYOUTS,
  SECTION_OPACITY_STEP,
  STYLES_SHOWN,
  TITLE_FONTS,
  bandIcon,
  eventBackdrop,
  eventPattern,
  eventPatternsFor,
  matchingStyle,
  stylesFor,
  withStyle,
  type EventDesign,
} from "@/lib/event-design";
import { BACKDROP_FILL, SECTION_CARD, backdropVars, bandFrameLines, bandShapeClass, sectionSurface } from "@/lib/invitation-style";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { eventPatternMaskStyle, eventPatternStyle } from "@/lib/event-band-style";
import { eventTheme, type EventType } from "@/lib/events";
import { eventIconComponent } from "@/lib/event-icons";
import { normalizeThemeColor, themeColors } from "@/lib/event-colors";
import { HOST_FILL, HOST_INK, hostColorVars } from "@/lib/host-colors";
import { bodyFontStyle, titleFontStyle } from "@/app/invitation-fonts";
import { ThemeColorField } from "@/components/theme-color-field";
import { PhotoPlacementField } from "@/components/photo-placement-field";
import { cx } from "@/lib/utils/cx";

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
function isDefault(value: InvitationDesign, design: EventDesign) {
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
    design.sectionBorder === "light"
  );
}

/** A small picture of a band shape, for its chip. */
function ShapeIcon({ shape, frame = "none" }: { shape: string; frame?: string }) {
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
function LayoutIcon({ layout }: { layout: string }) {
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
 * two sample sections. The design field and the event form's Invitation
 * section show it.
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

/**
 * The invitation's look in the event form, as one section: a preview of the
 * invitation's top, ready-made styles, and Customize, which opens the color,
 * the pattern, the fonts, the band's shape and frame, the background and the
 * countdown. A style sets all of them but the countdown.
 * The phone app's version is mobile/src/components/event/invitation-design-field.tsx.
 */
export function InvitationDesignField({
  eventType,
  title,
  value,
  onChange,
  design,
  onDesignChange,
  hasPicture,
  picture = null,
  previewClassName,
  hideLabel = false,
}: {
  eventType: EventType;
  /** The event's name, for the preview. */
  title: string;
  value: InvitationDesign;
  onChange: (value: InvitationDesign) => void;
  /** The rest of the design: the backdrop, the band's shape and frame, the font of its other words and the countdown. */
  design: EventDesign;
  onDesignChange: (design: EventDesign) => void;
  /** The host uploaded a picture. */
  hasPicture: boolean;
  /** The picture itself, for the small pictures of where it goes. */
  picture?: string | null;
  /** On the small preview of the invitation's top. The invitation designer hides it where it shows the whole invitation. */
  previewClassName?: string;
  /** For screen readers only, under a heading that already says it. */
  hideLabel?: boolean;
}) {
  // A design of the host's own starts with Customize open, so they see what they picked.
  const chosenStyle = matchingStyle(value, design);
  const [customizing, setCustomizing] = useState(() => !chosenStyle && !isDefault(value, design));
  // The styles that suit the event come first. The rest wait behind "More
  // styles", unless the chosen one is among them.
  const styles = stylesFor(eventType);
  const [allStyles, setAllStyles] = useState(
    () => Boolean(chosenStyle) && styles.indexOf(chosenStyle!) >= STYLES_SHOWN,
  );
  const shownStyles = allStyles ? styles : styles.slice(0, STYLES_SHOWN);
  const color = normalizeThemeColor(value.color);
  const fill = color ? hostColorVars(themeColors(color)) : undefined;
  const theme = eventTheme(eventType);
  const band = color ? HOST_FILL : theme.bg;
  const ink = color ? HOST_INK : theme.icon;
  const patterns = eventPatternsFor(eventType);
  const iconId = bandIcon(design, eventType);
  const set = (next: Partial<EventDesign>) => onDesignChange({ ...design, ...next });

  return (
    <div role="group" aria-labelledby="invitation-look-label" className="flex flex-col gap-4">
      {/* With the label hidden and no line under it, this box takes no room. */}
      <div className={cx(hideLabel && "contents")}>
        <p id="invitation-look-label" className={cx("text-sm font-medium text-secondary", hideLabel && "sr-only")}>
          Look
        </p>
      </div>

      {/* With a photo: on top in place of this top, behind it all, or in a frame on it. */}
      {hasPicture && (
        <PhotoPlacementField
          value={design.photoPlacement}
          onChange={(photoPlacement) => set({ photoPlacement })}
          picture={picture}
        />
      )}

      {/* The invitation's top, drawn like the band on the invitation
          (src/components/event-invitation.tsx), on its backdrop. */}
      <InvitationTopPreview
        eventType={eventType}
        title={title}
        value={value}
        design={design}
        className={previewClassName}
      />

      <div role="group" aria-label="Style" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {shownStyles.map((style) => {
          const selected = chosenStyle?.id === style.id;
          const stylePattern = eventPatternStyle(style.pattern, 0.6);
          return (
            <button
              key={style.id}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                onChange({ color: style.color, pattern: style.pattern, font: style.font });
                onDesignChange(withStyle(design, style));
              }}
              className={cx(chip, "relative overflow-hidden", selected ? "ring-2 ring-brand-solid" : "ring-secondary hover:ring-primary")}
            >
              <span
                className={cx("relative flex h-16 items-center justify-center", HOST_FILL)}
                style={hostColorVars(themeColors(style.color))}
              >
                {stylePattern && (
                  <span aria-hidden="true" className="absolute inset-0 opacity-70 dark:opacity-10" style={stylePattern} />
                )}
                <span className="relative transform-gpu text-lg font-semibold text-primary" style={titleFontStyle(style.font)}>
                  {style.label}
                </span>
              </span>
              {selected && (
                <span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-brand-solid">
                  <Check aria-hidden="true" className="size-3 text-primary_on-brand" />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {styles.length > STYLES_SHOWN && (
        <button
          type="button"
          onClick={() => setAllStyles((all) => !all)}
          className="-mt-2 inline-flex cursor-pointer items-center gap-1 self-start rounded-md text-sm font-semibold text-brand-tertiary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:min-h-11"
        >
          {allStyles ? "Fewer styles" : "More styles"}
        </button>
      )}

      <button
        type="button"
        aria-expanded={customizing}
        aria-controls="invitation-customize"
        onClick={() => setCustomizing((open) => !open)}
        className="inline-flex cursor-pointer items-center gap-1 self-start rounded-md text-sm font-semibold text-brand-tertiary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:min-h-11"
      >
        Customize
        <ChevronDown aria-hidden="true" className={cx("size-4 transition-transform", customizing && "rotate-180")} />
      </button>

      {customizing && (
        <div id="invitation-customize" className="flex flex-col gap-5 rounded-xl border border-secondary p-4">
          <ThemeColorField value={value.color} onChange={(next) => onChange({ ...value, color: next })} />

          <div role="group" aria-labelledby="invitation-icon-label" className="flex flex-col gap-2">
            <p id="invitation-icon-label" className="text-sm font-medium text-secondary">
              Icon
            </p>
            <div className="flex flex-wrap gap-2">
              {[{ id: "none", label: "None" }, ...EVENT_ICONS].map((option) => {
                const selected = (iconId ?? "none") === option.id;
                const OptionIcon = option.id === "none" ? Ban : eventIconComponent(option.id);
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    aria-label={option.label}
                    title={option.label}
                    onClick={() => set({ icon: option.id })}
                    className={cx(
                      chip,
                      "flex size-11 items-center justify-center",
                      selected ? "bg-brand-primary ring-2 ring-brand-solid" : "ring-secondary hover:ring-primary",
                    )}
                  >
                    <OptionIcon
                      aria-hidden="true"
                      className={cx("size-5", option.id === "none" ? "text-quaternary" : ink)}
                      style={option.id === "none" ? undefined : fill}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <div role="group" aria-labelledby="invitation-pattern-label" className="flex flex-col gap-2">
            <p id="invitation-pattern-label" className="text-sm font-medium text-secondary">
              Pattern
            </p>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {patterns.map((option) => {
                const selected = (value.pattern || DEFAULT_EVENT_PATTERN) === option.id;
                // The shapes in the band's ink, so they show on any color.
                // The preview above shows them as guests will see them.
                const mask = eventPatternMaskStyle(option.id, 0.7);
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onChange({ ...value, pattern: option.id })}
                    className={cx(
                      chip,
                      "flex flex-col items-center gap-1.5 p-1.5 pb-2",
                      selected ? "bg-brand-primary ring-2 ring-brand-solid" : "ring-secondary hover:ring-primary",
                    )}
                  >
                    <span aria-hidden="true" className={cx("relative block aspect-square w-full overflow-hidden rounded-lg", band)} style={fill}>
                      {mask && <span className={cx("absolute inset-0 bg-current opacity-60", ink)} style={{ ...fill, ...mask }} />}
                    </span>
                    <span className="text-center text-xs leading-tight font-medium text-secondary">{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div role="group" aria-labelledby="invitation-font-label" className="flex flex-col gap-2">
            <p id="invitation-font-label" className="text-sm font-medium text-secondary">
              Font for the name
            </p>
            <div className="flex flex-wrap gap-2">
              {TITLE_FONTS.map((font) => {
                const selected = (value.font || DEFAULT_TITLE_FONT) === font.id;
                return (
                  <button
                    key={font.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onChange({ ...value, font: font.id })}
                    className={cx(
                      chip,
                      "px-3.5 py-2 text-lg font-semibold max-sm:min-h-11",
                      font.id === DEFAULT_TITLE_FONT && "font-display",
                      selected ? "bg-brand-primary text-primary ring-2 ring-brand-solid" : "text-secondary ring-secondary hover:ring-primary",
                    )}
                    style={titleFontStyle(font.id)}
                  >
                    {font.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div role="group" aria-labelledby="invitation-body-font-label" className="flex flex-col gap-2">
            <p id="invitation-body-font-label" className="text-sm font-medium text-secondary">
              Font for the other words
            </p>
            <div className="flex flex-wrap gap-2">
              {BODY_FONTS.map((font) => {
                const selected = design.bodyFont === font.id;
                return (
                  <button
                    key={font.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => set({ bodyFont: font.id })}
                    className={cx(
                      chip,
                      "px-3.5 py-2 text-base max-sm:min-h-11",
                      selected ? "bg-brand-primary text-primary ring-2 ring-brand-solid" : "text-secondary ring-secondary hover:ring-primary",
                    )}
                    style={bodyFontStyle(font.id)}
                  >
                    {font.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-5">
            <div role="group" aria-labelledby="invitation-shape-label" className="flex flex-col gap-2">
              <p id="invitation-shape-label" className="text-sm font-medium text-secondary">
                Shape
              </p>
              <div className="flex flex-wrap gap-2">
                {CARD_SHAPES.map((shape) => {
                  const selected = design.shape === shape.id;
                  return (
                    <button
                      key={shape.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => set({ shape: shape.id })}
                      className={cx(
                        chip,
                        "flex items-center gap-2 px-3 py-1.5 text-sm font-medium max-sm:min-h-11",
                        selected ? "bg-brand-primary text-primary ring-2 ring-brand-solid" : "text-secondary ring-secondary hover:ring-primary",
                      )}
                    >
                      <span className={ink} style={fill}>
                        <ShapeIcon shape={shape.id} />
                      </span>
                      {shape.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div role="group" aria-labelledby="invitation-frame-label" className="flex flex-col gap-2">
              <p id="invitation-frame-label" className="text-sm font-medium text-secondary">
                Frame
              </p>
              <div className="flex flex-wrap gap-2">
                {CARD_FRAMES.map((frame) => {
                  const selected = design.frame === frame.id;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => set({ frame: frame.id })}
                      className={cx(
                        chip,
                        "flex items-center gap-2 px-3 py-1.5 text-sm font-medium max-sm:min-h-11",
                        selected ? "bg-brand-primary text-primary ring-2 ring-brand-solid" : "text-secondary ring-secondary hover:ring-primary",
                      )}
                    >
                      <span className={ink} style={fill}>
                        <ShapeIcon shape="rounded" frame={frame.id} />
                      </span>
                      {frame.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div role="group" aria-labelledby="invitation-backdrop-label" className="flex flex-col gap-2">
            <p id="invitation-backdrop-label" className="text-sm font-medium text-secondary">
              Background
            </p>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {BACKDROPS.map((option) => {
                const selected = design.backdrop === option.id;
                const colors = eventBackdrop({ backdrop: option.id }, value.color, eventType);
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => set({ backdrop: option.id })}
                    className={cx(
                      chip,
                      "flex flex-col items-center gap-1.5 p-1.5 pb-2",
                      selected ? "bg-brand-primary ring-2 ring-brand-solid" : "ring-secondary hover:ring-primary",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cx(
                        "block aspect-square w-full rounded-lg ring-1 ring-secondary ring-inset",
                        colors ? BACKDROP_FILL : "bg-primary",
                      )}
                      style={colors ? backdropVars(colors) : undefined}
                    />
                    <span className="text-center text-xs leading-tight font-medium text-secondary">{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {design.backdrop !== "none" && (
            <div className="flex flex-col gap-5 rounded-lg bg-secondary p-3">
              <div className="grid gap-5 sm:grid-cols-2">
                <div role="group" aria-labelledby="invitation-layout-label" className="flex flex-col gap-2">
                  <p id="invitation-layout-label" className="text-sm font-medium text-secondary">
                    Sections
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {SECTION_LAYOUTS.map((layout) => {
                      const selected = design.sectionLayout === layout.id;
                      return (
                        <button
                          key={layout.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => set({ sectionLayout: layout.id })}
                          className={cx(
                            chip,
                            "flex items-center gap-2 bg-primary px-3 py-1.5 text-sm font-medium max-sm:min-h-11",
                            selected ? "bg-brand-primary text-primary ring-2 ring-brand-solid" : "text-secondary ring-secondary hover:ring-primary",
                          )}
                        >
                          <span className={ink} style={fill}>
                            <LayoutIcon layout={layout.id} />
                          </span>
                          {layout.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div role="group" aria-labelledby="invitation-border-label" className="flex flex-col gap-2">
                  <p id="invitation-border-label" className="text-sm font-medium text-secondary">
                    Border
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {SECTION_BORDERS.map((border) => {
                      const selected = design.sectionBorder === border.id;
                      return (
                        <button
                          key={border.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => set({ sectionBorder: border.id })}
                          className={cx(
                            chip,
                            "bg-primary px-3 py-1.5 text-sm font-medium max-sm:min-h-11",
                            selected ? "bg-brand-primary text-primary ring-2 ring-brand-solid" : "text-secondary ring-secondary hover:ring-primary",
                          )}
                        >
                          {border.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="invitation-opacity" className="text-sm font-medium text-secondary">
                    Opacity
                  </label>
                  <span className="text-sm text-tertiary tabular-nums">{design.sectionOpacity}%</span>
                </div>
                <input
                  id="invitation-opacity"
                  type="range"
                  min={0}
                  max={100}
                  step={SECTION_OPACITY_STEP}
                  value={design.sectionOpacity}
                  onChange={(event) => set({ sectionOpacity: Number(event.target.value) })}
                  className="h-11 w-full cursor-pointer accent-brand-600 dark:accent-brand-300"
                />
              </div>
            </div>
          )}

          <Checkbox
            isSelected={design.countdown}
            onChange={(on) => set({ countdown: on })}
            label={<span className="font-normal">Show a countdown</span>}
          />
        </div>
      )}
    </div>
  );
}
