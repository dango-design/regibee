"use client";

import { Check } from "lucide-react";
import {
  DEFAULT_EVENT_PATTERN,
  DEFAULT_TITLE_FONT,
  INVITATION_STYLES,
  TITLE_FONTS,
  eventPatternsFor,
} from "@/lib/event-design";
import { eventPatternStyle } from "@/lib/event-band-style";
import { eventTheme, type EventType } from "@/lib/events";
import { normalizeThemeColor, themeColors } from "@/lib/event-colors";
import { HOST_FILL, hostColorVars } from "@/lib/host-colors";
import { titleFontStyle } from "@/app/invitation-fonts";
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

/**
 * The invitation's design in the event form: a ready-made style, then the
 * pattern on its band and the font of its name. The color is its own field
 * (ThemeColorField). Each swatch shows the band in the chosen color.
 */
export function InvitationDesignField({
  eventType,
  value,
  onChange,
  hasPicture,
}: {
  eventType: EventType;
  value: InvitationDesign;
  onChange: (value: InvitationDesign) => void;
  /** The host uploaded a picture, which shows instead of the band. */
  hasPicture: boolean;
}) {
  const color = normalizeThemeColor(value.color);
  const fill = color ? hostColorVars(themeColors(color)) : undefined;
  const band = color ? HOST_FILL : eventTheme(eventType).bg;
  const patterns = eventPatternsFor(eventType);

  return (
    <div className="flex flex-col gap-5">
      <div role="group" aria-labelledby="invitation-style-label" className="flex flex-col gap-2">
        <p id="invitation-style-label" className="text-sm font-medium text-secondary">
          Style
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {INVITATION_STYLES.map((style) => {
            const selected = value.color === style.color && value.pattern === style.pattern && value.font === style.font;
            const pattern = eventPatternStyle(style.pattern, 0.6);
            return (
              <button
                key={style.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onChange({ color: style.color, pattern: style.pattern, font: style.font })}
                className={cx(chip, "relative overflow-hidden", selected ? "ring-2 ring-brand-solid" : "ring-secondary hover:ring-primary")}
              >
                <span
                  className={cx("relative flex h-16 items-center justify-center", HOST_FILL)}
                  style={hostColorVars(themeColors(style.color))}
                >
                  {pattern && <span aria-hidden="true" className="absolute inset-0 opacity-70 dark:opacity-10" style={pattern} />}
                  {/* transform-gpu draws the name in its own layer, apart from
                      the see-through pattern under it. Drawn on top of the
                      pattern, its letters came out slightly different from one
                      screenshot run to the next. */}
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
      </div>

      <div role="group" aria-labelledby="invitation-pattern-label" className="flex flex-col gap-2">
        <div>
          <p id="invitation-pattern-label" className="text-sm font-medium text-secondary">
            Pattern
          </p>
          {hasPicture && <p className="text-sm text-tertiary">Shows when there&apos;s no picture.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {patterns.map((pattern) => {
            const selected = (value.pattern || DEFAULT_EVENT_PATTERN) === pattern.id;
            const style = eventPatternStyle(pattern.id, 0.5);
            return (
              <button
                key={pattern.id}
                type="button"
                aria-pressed={selected}
                aria-label={pattern.label}
                title={pattern.label}
                onClick={() => onChange({ ...value, pattern: pattern.id })}
                className={cx(chip, "relative size-14 overflow-hidden", band, selected ? "ring-2 ring-brand-solid" : "ring-secondary hover:ring-primary")}
                style={fill}
              >
                {style && <span aria-hidden="true" className="absolute inset-0 opacity-90 dark:opacity-20" style={style} />}
                {pattern.id === "plain" && <span className="relative text-xs font-medium text-secondary">Plain</span>}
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
    </div>
  );
}
