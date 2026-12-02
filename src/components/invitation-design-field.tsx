"use client";

import { useState } from "react";
import { Check, ChevronDown, CookingPot, PartyPopper } from "lucide-react";
import {
  DEFAULT_EVENT_PATTERN,
  DEFAULT_TITLE_FONT,
  INVITATION_STYLES,
  TITLE_FONTS,
  eventPattern,
  eventPatternsFor,
} from "@/lib/event-design";
import { eventPatternMaskStyle, eventPatternStyle } from "@/lib/event-band-style";
import { eventTheme, eventTypeLabel, type EventType } from "@/lib/events";
import { normalizeThemeColor, themeColors } from "@/lib/event-colors";
import { HOST_FILL, HOST_INK, hostColorVars } from "@/lib/host-colors";
import { titleFontStyle } from "@/app/invitation-fonts";
import { ThemeColorField } from "@/components/theme-color-field";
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

/** The ready-made style the design is, if it's one of them. */
function styleOf(value: InvitationDesign) {
  return INVITATION_STYLES.find(
    (style) => value.color === style.color && value.pattern === style.pattern && value.font === style.font,
  );
}

/** Nothing picked yet: the occasion's color, dots and the site's font. */
function isDefault(value: InvitationDesign) {
  return (
    !normalizeThemeColor(value.color) &&
    (value.pattern || DEFAULT_EVENT_PATTERN) === DEFAULT_EVENT_PATTERN &&
    (value.font || DEFAULT_TITLE_FONT) === DEFAULT_TITLE_FONT
  );
}

/**
 * The invitation's look in the event form, as one section: a preview of the
 * invitation's top, ready-made styles, and Customize, which opens the color,
 * the pattern on the band and the font of the name. A style sets all three.
 * The phone app's version is mobile/src/components/event/invitation-design-field.tsx.
 */
export function InvitationDesignField({
  eventType,
  title,
  value,
  onChange,
  hasPicture,
}: {
  eventType: EventType;
  /** The event's name, for the preview. */
  title: string;
  value: InvitationDesign;
  onChange: (value: InvitationDesign) => void;
  /** The host uploaded a picture, which shows instead of the band. */
  hasPicture: boolean;
}) {
  // A design of the host's own starts with Customize open, so they see what they picked.
  const [customizing, setCustomizing] = useState(() => !styleOf(value) && !isDefault(value));
  const color = normalizeThemeColor(value.color);
  const fill = color ? hostColorVars(themeColors(color)) : undefined;
  const theme = eventTheme(eventType);
  const band = color ? HOST_FILL : theme.bg;
  const ink = color ? HOST_INK : theme.icon;
  const patterns = eventPatternsFor(eventType);
  const pattern = eventPatternStyle(eventPattern(value.pattern).id);
  const BandIcon = eventType === "meal_train" ? CookingPot : PartyPopper;

  return (
    <div role="group" aria-labelledby="invitation-look-label" className="flex flex-col gap-4">
      <div>
        <p id="invitation-look-label" className="text-sm font-medium text-secondary">
          Look
        </p>
        {hasPicture && <p className="text-sm text-tertiary">Guests see your picture instead of this top.</p>}
      </div>

      {/* The invitation's top, drawn like the band on the invitation (src/components/event-invitation.tsx). */}
      <div
        role="img"
        aria-label="Preview of the invitation's top"
        className={cx("relative overflow-hidden rounded-xl px-4 py-7 text-center", band)}
        style={fill}
      >
        {pattern && <span aria-hidden="true" className="absolute inset-0 opacity-70 dark:opacity-10" style={pattern} />}
        <span className="relative flex flex-col items-center gap-2">
          <span className="flex size-10 items-center justify-center rounded-full bg-primary shadow-xs">
            <BandIcon aria-hidden="true" className={cx("size-5", ink)} style={fill} />
          </span>
          <span className={cx("text-xs font-semibold tracking-wide uppercase", color ? HOST_INK : theme.text)} style={fill}>
            {eventTypeLabel(eventType)}
          </span>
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

      <div role="group" aria-label="Style" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {INVITATION_STYLES.map((style) => {
          const selected = styleOf(value)?.id === style.id;
          const stylePattern = eventPatternStyle(style.pattern, 0.6);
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
        </div>
      )}
    </div>
  );
}
