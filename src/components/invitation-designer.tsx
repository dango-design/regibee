"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Tab, TabList, TabPanel, Tabs } from "react-aria-components";
import { Ban, Check, ChevronDown, ChevronLeft, ImagePlus, Trash2 } from "lucide-react";
import {
  BACKDROPS,
  BODY_FONTS,
  CARD_FRAMES,
  CARD_SHAPES,
  COVERS,
  COVER_MOTIONS,
  DEFAULT_EVENT_PATTERN,
  DEFAULT_TITLE_FONT,
  EVENT_ICONS,
  OPENINGS,
  PHOTO_PLACEMENTS,
  REPLY_EFFECTS,
  SCENES_SHOWN,
  SECTION_BORDERS,
  SECTION_LAYOUTS,
  SECTION_OPACITY_STEP,
  TITLE_FONTS,
  bandIcon,
  eventBackdrop,
  eventPattern,
  eventOccasion,
  hasDesignedCover,
  hasSectionSurface,
  invitationScene,
  matchingStyle,
  minSectionOpacity,
  motionsFor,
  photoPlacement,
  playedCoverMotion,
  playedOpening,
  accentColor,
  hasColoredCover,
  sceneDesignsForOccasion,
  sectionOpacity,
  stylesForOccasion,
  styleLook,
  titleFont,
  withScene,
  withStyle,
  type EventDesign,
  type InvitationStyle,
  type MotionChoice,
  type PhotoPlacement,
} from "@/lib/event-design";
import { SCENE_STYLES, eventScene, scenePicture, scenesFor } from "@/lib/event-scenes";
import { BACKDROP_FILL, backdropVars } from "@/lib/invitation-style";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { LayoutIcon, ShapeIcon, SmallScene, isDefaultDesign, type InvitationDesign } from "@/components/invitation-design-field";
import { eventPatternMaskStyle, eventPatternStyle } from "@/lib/event-band-style";
import { eventIconComponent } from "@/lib/event-icons";
import { THEME_COLOR_PRESETS, normalizeThemeColor, themeColors } from "@/lib/event-colors";
import { HOST_FILL, HOST_INK, hostColorVars } from "@/lib/host-colors";
import { eventTheme, type EventType } from "@/lib/events";
import { bodyFontStyle, titleFontStyle } from "@/app/invitation-fonts";
import { ThemeColorField } from "@/components/theme-color-field";
import { PhotoPlacementField } from "@/components/photo-placement-field";
import { LIST_PICTURE_OPACITY, LIST_SHAPES, accentWithStyle, giftsOnSheet, giftsOpacity, listCoverIcon, listHasPictureBehind, styleAccent } from "@/lib/list-design";
import { patternsFor, type HeaderOccasion } from "@/lib/list-headers";
import { cx } from "@/lib/utils/cx";

/** The parts of the invitation the preview can outline while the host changes them (InvitationPreview's `highlight`). */
export type InvitationPart = "cover" | "title" | "words" | "background" | "sections" | "motion";

type TabId = "design" | "words" | "sections" | "motion";

const TABS: { id: TabId; label: string }[] = [
  { id: "design", label: "Design" },
  { id: "words", label: "Words" },
  { id: "sections", label: "Sections" },
  { id: "motion", label: "Motion" },
];

// A list's page has no sections to arrange and nothing that plays, and its
// words are edited in its settings. Only their fonts are picked here.
const LIST_TABS: { id: TabId; label: string }[] = [
  { id: "design", label: "Design" },
  { id: "words", label: "Fonts" },
];

/** What can be changed on a design, under the gallery. */
type LookRowId = "photo" | "background" | "card" | "button" | "boxes";

// What the preview outlines for each.
const ROW_PARTS: Record<LookRowId, InvitationPart | null> = {
  photo: "cover",
  background: "background",
  card: "cover",
  button: null,
  boxes: "sections",
};

/** How many tiles the gallery shows before "All designs", with the photo last. */
const GALLERY_SIZE = 6;

/** How many patterns a card shows before "More patterns". */
const PATTERNS_SHOWN = 12;

// The kinds of event the designs suit, to narrow them down by.
const KINDS: { id: HeaderOccasion; label: string }[] = [
  { id: "baby", label: "Baby" },
  { id: "birthday", label: "Birthday" },
  { id: "wedding", label: "Wedding" },
  { id: "christmas", label: "Holidays" },
  { id: "party", label: "Party" },
  { id: "food", label: "Food" },
  { id: "housewarming", label: "New home" },
  { id: "graduation", label: "Graduation" },
];

/** Scenes and cards in one gallery: two scenes, a card, and so on, so the first few show both. */
function mixedDesigns(occasion: HeaderOccasion | null): InvitationStyle[] {
  const suits = (style: InvitationStyle) => Boolean(occasion && style.suits?.includes(occasion));
  const mix = (scenes: InvitationStyle[], cards: InvitationStyle[]) => {
    const mixed: InvitationStyle[] = [];
    for (let s = 0, c = 0; s < scenes.length || c < cards.length; ) {
      mixed.push(...scenes.slice(s, s + 2), ...cards.slice(c, c + 1));
      s += 2;
      c += 1;
    }
    return mixed;
  };
  const scenes = sceneDesignsForOccasion(occasion);
  const cards = stylesForOccasion(occasion);
  return [...mix(scenes.filter(suits), cards.filter(suits)), ...mix(scenes.filter((x) => !suits(x)), cards.filter((x) => !suits(x)))];
}

/** What a registry's or a wishlist's page needs from the designer (src/components/list-designer.tsx). */
export interface ListDesignerOptions {
  /** Which designs, scenes and patterns come first (designOccasion in src/lib/list-design.ts). */
  occasion: HeaderOccasion | null;
  /** The list's own icon (listIcon), for a card with none picked. */
  icon: string;
  /** The list has a note, so its font can be picked. */
  hasNote: boolean;
}

/** The words for SECTION_LAYOUTS here: Cards and Sheet don't say what they do. */
function boxesLabel(layout: string) {
  return layout === "sheet" ? "One sheet" : "Separate cards";
}

const chip =
  "cursor-pointer rounded-xl ring-1 transition outline-none focus-visible:ring-2 focus-visible:ring-brand-solid";
const on = "bg-brand-primary text-primary ring-2 ring-brand-solid";
const off = "text-secondary ring-secondary hover:ring-primary";
const link =
  "inline-flex cursor-pointer items-center gap-1 rounded-md text-sm font-semibold text-brand-tertiary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:min-h-11";

/** A labelled group of choices. */
function ChoiceGroup({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-2">
      <p id={id} className="text-sm font-medium text-secondary">
        {label}
      </p>
      <div className={cx("flex flex-wrap gap-2", className)}>{children}</div>
    </div>
  );
}

/** A choice drawn as a word in a pill, such as a font or a shape. */
function WordChoice({
  selected,
  onPress,
  children,
  style,
  className,
}: {
  selected: boolean;
  onPress: () => void;
  children: React.ReactNode;
  style?: React.CSSProperties;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onPress}
      style={style}
      className={cx(chip, "flex items-center gap-2 px-3.5 py-2 text-sm font-medium max-sm:min-h-11", selected ? on : off, className)}
    >
      {children}
    </button>
  );
}

/** The choices of one kind of motion. Picking one plays it in the preview. */
function MotionChoices({
  label,
  choices,
  value,
  onPick,
}: {
  label: string;
  choices: MotionChoice[];
  value: string;
  onPick: (id: string) => void;
}) {
  return (
    <ChoiceGroup label={label}>
      {choices.map((choice) => (
        <WordChoice key={choice.id} selected={value === choice.id} onPress={() => onPick(choice.id)}>
          {choice.label}
        </WordChoice>
      ))}
    </ChoiceGroup>
  );
}

/**
 * The photo, first in the designer: a button to add one, or the photo with
 * Change and Remove. Remove asks first, right there. Where it goes (on top,
 * behind it all or in a frame) is picked under it, in the Cover row.
 */
function PhotoSlot({
  picture,
  onAdd,
  onDrop,
  onRemove,
}: {
  picture: string | null;
  onAdd: () => void;
  onDrop: (file: File | undefined) => void;
  onRemove: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  if (!picture) {
    return (
      <button
        type="button"
        onClick={onAdd}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          onDrop(e.dataTransfer.files?.[0]);
        }}
        className="flex w-full cursor-pointer items-center gap-4 rounded-xl border-2 border-dashed border-secondary px-4 py-4 text-left transition outline-none hover:border-brand-solid hover:bg-brand-primary focus-visible:ring-2 focus-visible:ring-brand-solid"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-primary">
          <ImagePlus aria-hidden="true" className="size-5 text-brand-tertiary" />
        </span>
        <span className="flex flex-col">
          <span className="font-semibold text-primary">Add a photo</span>
          <span className="text-sm text-tertiary">Optional</span>
        </span>
      </button>
    );
  }
  return (
    <div className="flex items-center gap-4 rounded-xl bg-secondary p-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- a local preview or an uploaded picture */}
      <img src={picture} alt="Your photo" className="h-16 w-auto max-w-24 shrink-0 rounded-lg object-cover ring-1 ring-black/5" />
      <div className="flex min-w-0 flex-col gap-1">
        {confirming ? (
          <>
            <p className="text-sm text-primary">Remove the photo?</p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setConfirming(false);
                  onRemove();
                }}
                className={cx(link, "text-error-primary")}
              >
                <Trash2 aria-hidden="true" className="size-4" />
                Remove
              </button>
              <button type="button" onClick={() => setConfirming(false)} className={cx(link, "text-tertiary")}>
                Keep it
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-secondary">Your photo</p>
            <div className="flex gap-3">
              <button type="button" onClick={onAdd} className={link}>
                <ImagePlus aria-hidden="true" className="size-4" />
                Change
              </button>
              <button type="button" onClick={() => setConfirming(true)} className={cx(link, "text-tertiary")}>
                <Trash2 aria-hidden="true" className="size-4" />
                Remove
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * One ready-made design, drawn small: the top in its color and pattern with the
 * event's name in its font, on its background. With a photo, it follows
 * where the photo goes: on top, the photo on its background in place of the
 * top; behind it all, the photo with the name on it; in a frame, the top
 * with the photo in a circle.
 */
function DesignTile({
  style,
  eventType,
  title,
  picture,
  placement,
  accent,
  small,
  selected,
  onPick,
}: {
  style: InvitationStyle;
  /** Three across, in the gallery. */
  small: boolean;
  eventType: EventType;
  title: string;
  picture: string | null;
  /** Where the photo goes (photoPlacement), or null without one. */
  placement: PhotoPlacement | null;
  /** The host's accent color, which a "Match" background follows when a photo takes the cover's place. */
  accent: string;
  selected: boolean;
  onPick: () => void;
}) {
  const look = styleLook(style);
  const backdrop = eventBackdrop(
    { backdrop: look.backdrop, accent, photoPlacement: placement ?? "top" },
    style.color,
    eventType,
    picture,
  );
  const pattern = eventPatternStyle(style.pattern, 0.6);
  const name = title.trim() || "Your event";
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={style.label}
      onClick={onPick}
      className="group flex cursor-pointer flex-col gap-1.5 rounded-xl text-left outline-none"
    >
      <span
        className={cx(
          "relative block aspect-[1.6] w-full overflow-hidden rounded-xl ring-1 transition group-focus-visible:ring-2 group-focus-visible:ring-brand-solid",
          selected ? "ring-2 ring-brand-solid" : "ring-secondary group-hover:ring-primary",
          placement === "behind" ? "" : backdrop ? cx(BACKDROP_FILL, "p-1.5") : placement === "top" ? "bg-secondary p-1.5" : "",
        )}
        style={backdrop && placement !== "behind" ? backdropVars(backdrop) : undefined}
      >
        {placement === "behind" ? (
          <span className="relative flex h-full items-center justify-center overflow-hidden px-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview or an uploaded picture */}
            <img src={picture!} alt="" className="absolute inset-0 size-full object-cover" />
            <span aria-hidden="true" className="absolute inset-0 bg-black/40" />
            <span
              className="relative line-clamp-2 transform-gpu text-center text-base leading-tight font-semibold text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.5)]"
              style={titleFontStyle(style.font)}
            >
              {name}
            </span>
          </span>
        ) : placement === "top" ? (
          <span className="flex h-full flex-col items-center justify-center gap-1">
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview or an uploaded picture */}
            <img src={picture!} alt="" className={cx("w-auto max-w-full rounded-md object-cover", small ? "h-9" : "h-16")} />
            <span className="max-w-full truncate px-1 text-sm font-semibold text-primary" style={titleFontStyle(style.font)}>
              {name}
            </span>
          </span>
        ) : (
          <span
            className={cx("relative flex h-full items-center justify-center px-2", backdrop && "rounded-lg", HOST_FILL)}
            style={hostColorVars(themeColors(style.color))}
          >
            {pattern && <span aria-hidden="true" className="absolute inset-0 opacity-70 dark:opacity-10" style={pattern} />}
            <span className="relative flex min-w-0 flex-col items-center gap-1">
              {placement === "frame" && (
                // eslint-disable-next-line @next/next/no-img-element -- a local preview or an uploaded picture
                <img src={picture!} alt="" className="size-8 rounded-full object-cover ring-2 ring-white dark:ring-gray-900" />
              )}
              <span
                className={cx(
                  "transform-gpu text-center leading-tight font-semibold text-primary",
                  placement === "frame" ? "line-clamp-1 text-sm" : small ? "line-clamp-2 text-sm" : "line-clamp-2 text-lg",
                )}
                style={titleFontStyle(style.font)}
              >
                {name}
              </span>
            </span>
          </span>
        )}
        {selected && <PickedMark />}
      </span>
      <span className="truncate text-sm font-medium text-primary">{style.label}</span>
    </button>
  );
}

/** One scene as a ready-made design: its picture with the event's name on it. */
function SceneTile({
  style,
  title,
  small,
  selected,
  onPick,
}: {
  style: InvitationStyle;
  title: string;
  /** Three across, in the gallery. */
  small: boolean;
  selected: boolean;
  onPick: () => void;
}) {
  const scene = eventScene(style.look?.scene);
  if (!scene) return null;
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={style.label}
      onClick={onPick}
      className="group flex cursor-pointer flex-col gap-1.5 rounded-xl text-left outline-none"
    >
      <span
        className={cx(
          "relative block w-full overflow-hidden rounded-xl ring-1 transition group-focus-visible:ring-2 group-focus-visible:ring-brand-solid",
          selected ? "ring-2 ring-brand-solid" : "ring-secondary group-hover:ring-primary",
        )}
      >
        <SmallScene scene={scene} title={title} font={style.font} textClass={small ? "text-sm" : undefined} />
        {selected && <PickedMark />}
      </span>
      <span className="truncate text-sm font-medium text-primary">{style.label}</span>
    </button>
  );
}

/** The host's own photo as a design: it fills the page behind the words. Without a photo yet, it asks for one. */
function PhotoTile({
  picture,
  title,
  font,
  selected,
  onPick,
}: {
  picture: string | null;
  title: string;
  font: string;
  selected: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label="Your photo"
      onClick={onPick}
      className="group flex cursor-pointer flex-col gap-1.5 rounded-xl text-left outline-none"
    >
      <span
        className={cx(
          "relative flex aspect-[1.6] w-full items-center justify-center overflow-hidden rounded-xl transition group-focus-visible:ring-2 group-focus-visible:ring-brand-solid",
          selected
            ? "ring-2 ring-brand-solid"
            : picture
              ? "ring-1 ring-secondary group-hover:ring-primary"
              : "border-2 border-dashed border-secondary group-hover:border-brand-solid group-hover:bg-brand-primary",
        )}
      >
        {picture ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview or an uploaded picture */}
            <img src={picture} alt="" className="absolute inset-0 size-full object-cover" />
            <span aria-hidden="true" className="absolute inset-0 bg-black/40" />
            <span
              className="relative line-clamp-2 transform-gpu px-2 text-center text-sm leading-tight font-semibold text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.5)]"
              style={titleFontStyle(font)}
            >
              {title.trim() || "Your event"}
            </span>
          </>
        ) : (
          <ImagePlus aria-hidden="true" className="size-5 text-brand-tertiary" />
        )}
        {selected && <PickedMark />}
      </span>
      <span className="truncate text-sm font-medium text-primary">Your photo</span>
    </button>
  );
}

/** The check in the corner of the design the invitation has. */
function PickedMark() {
  return (
    <span className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-brand-solid">
      <Check aria-hidden="true" className="size-3 text-primary_on-brand" />
    </span>
  );
}

/** One thing to change on the design: a small picture of it, its name and what it's set to, opening to its choices. */
function LookRow({
  label,
  summary,
  swatch,
  open,
  onToggle,
  children,
}: {
  label: string;
  summary: string;
  swatch: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <section aria-label={label} className="border-b border-secondary last:border-b-0">
      <h4>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={onToggle}
          className="flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left transition outline-none hover:bg-secondary focus-visible:bg-secondary"
        >
          <span aria-hidden="true" className="relative flex h-9 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg ring-1 ring-secondary">
            {swatch}
          </span>
          <span className="w-24 shrink-0 text-sm font-semibold text-primary">{label}</span>
          <span className="sr-only">: </span>
          <span className="min-w-0 flex-1 truncate text-right text-sm text-tertiary">{summary}</span>
          <ChevronDown aria-hidden="true" className={cx("size-4 shrink-0 text-tertiary transition-transform", open && "rotate-180")} />
        </button>
      </h4>
      {open && (
        <div id={id} className="flex flex-col gap-5 px-3 pt-2 pb-5">
          {children}
        </div>
      )}
    </section>
  );
}

/**
 * The invitation designer's controls, in tabs. Design is first: a gallery of
 * ready-made designs, scenes and cards together, with the host's own photo as
 * one of them. Picking one is enough. Right under it is what that design is
 * made of: the photo, the background, the card, the buttons' color and the
 * boxes. Those change what each other can be, so they sit together.
 *
 * Words, Sections and Motion don't depend on the design, so each has a tab.
 * The preview outlines what the host is changing (onPartChange).
 *
 * The event form holds the values and the fields it shares with the rest of
 * the form (the name, who's hosting, the message and the section order), and
 * passes those in.
 *
 * With `list`, it designs a registry's or a wishlist's page instead: the same
 * designs, without what only an invitation has.
 */
export function InvitationDesigner({
  eventType,
  title,
  value,
  onChange,
  design,
  onDesignChange,
  picture,
  onAddPicture,
  onDropPicture,
  onRemovePicture,
  titleField,
  wordsFields,
  sectionsField,
  onPartChange,
  onPlay,
  readOnly = false,
  list,
}: {
  /** For a registry or a wishlist. `eventType` is then "other". */
  list?: ListDesignerOptions;
  eventType: EventType;
  /** The event's name, for the designs and the summaries. */
  title: string;
  value: InvitationDesign;
  onChange: (value: InvitationDesign) => void;
  design: EventDesign;
  onDesignChange: (design: EventDesign) => void;
  /** The photo, uploaded or picked and not yet saved, or null. */
  picture: string | null;
  /** Opens the file picker. */
  onAddPicture: () => void;
  /** A file dropped on the photo slot. */
  onDropPicture: (file: File | undefined) => void;
  onRemovePicture: () => void;
  /** The event's name field. */
  titleField: React.ReactNode;
  /** Who's hosting and the message. */
  wordsFields: React.ReactNode;
  /** The order of the sections, and which show. */
  sectionsField: React.ReactNode;
  /** The part being changed, for the preview to outline, or null for none. */
  onPartChange?: (part: InvitationPart | null) => void;
  /** Play the opening or the reply effect in the preview, after the host picks one. */
  onPlay?: (what: "opening" | "reply") => void;
  /** The support pages: everything open, with no tabs or gallery, to look at. */
  readOnly?: boolean;
}) {
  const [tab, setTab] = useState<TabId>("design");
  const [browsing, setBrowsing] = useState(false);
  const [open, setOpen] = useState<LookRowId | null>(null);
  // Which words are being changed, for the outline.
  const [words, setWords] = useState<"title" | "words" | null>(null);
  const [allScenes, setAllScenes] = useState(false);
  const [allPatterns, setAllPatterns] = useState(false);
  // What it looked like when the designer opened, to go back to after trying others.
  const [start] = useState(() => ({ value, design }));
  const [lastPicked, setLastPicked] = useState<InvitationStyle | null>(null);
  // "Your photo" in the gallery asked for a photo, so the photo goes behind it all once it's here.
  const photoAsDesign = useRef(false);

  const part = readOnly ? null : tab === "design" ? (open && !browsing ? ROW_PARTS[open] : null) : tab === "words" ? words : tab;
  useEffect(() => {
    onPartChange?.(part);
  }, [part, onPartChange]);

  useEffect(() => {
    if (!picture || !photoAsDesign.current) return;
    photoAsDesign.current = false;
    onDesignChange({ ...design, photoPlacement: "behind" });
  }, [picture, design, onDesignChange]);

  const color = normalizeThemeColor(value.color);
  const fill = color ? hostColorVars(themeColors(color)) : undefined;
  const theme = eventTheme(eventType);
  const band = color ? HOST_FILL : theme.bg;
  const ink = color ? HOST_INK : theme.icon;
  const iconId = list ? listCoverIcon(design, list.icon) : bandIcon(design, eventType);
  const occasion = list ? list.occasion : eventOccasion(eventType);
  const set = (next: Partial<EventDesign>) => onDesignChange({ ...design, ...next });
  // Where a photo goes when it isn't the design itself.
  const photoHome: PhotoPlacement = list ? "frame" : "top";
  const pick = (style: InvitationStyle) => {
    setLastPicked(style);
    onChange({ color: style.color, pattern: style.pattern, font: style.font });
    const next = withStyle(design, style);
    // A photo behind it all would cover the design just picked, so it moves.
    if (next.photoPlacement === "behind") next.photoPlacement = photoHome;
    onDesignChange(list ? { ...next, accent: accentWithStyle(design.accent, style) } : next);
    onPlay?.("opening");
  };

  const colorName = color ? (THEME_COLOR_PRESETS.find((p) => p.color === color)?.label ?? "Custom color") : "Default color";
  const patternName = eventPattern(value.pattern || DEFAULT_EVENT_PATTERN).label;
  const backdrop = BACKDROPS.find((b) => b.id === design.backdrop) ?? BACKDROPS[0];
  // Where the photo goes, or null without one. Behind it all there's no
  // designed top, and the photo is the background. In a frame, the top stays.
  // Without a designed top there's nothing in the cover's color, so the Cover
  // has no Color, and a "Match" background follows the accent instead.
  const placement = photoPlacement(design, picture);
  const designedTop = hasColoredCover(design, picture);
  const backdropLabel = (id: string, label: string) => (id === "match" ? (designedTop ? "Match cover" : "Match accent") : label);
  const accent = accentColor(design);
  const accentName = accent ? (THEME_COLOR_PRESETS.find((p) => p.color === accent)?.label ?? "Custom color") : null;
  const placementLabel = PHOTO_PLACEMENTS.find((p) => p.id === placement)?.label;
  // The scene behind it all, and whether the host can choose a card or none.
  const scene = invitationScene(design, picture);
  const canDropCard = hasDesignedCover(design, picture);
  const opening = playedOpening(design, value.pattern, picture);
  const coverMotion = playedCoverMotion(design, value.pattern, picture);
  const motionLabel = (choices: MotionChoice[], id: string) => choices.find((c) => c.id === id)?.label ?? "";
  const onBackground = hasSectionSurface(design, picture);
  const fillPercent = list ? giftsOpacity(design, picture) : sectionOpacity(design, picture);
  // A list's gifts always sit on one sheet on a picture. On a plain
  // background its managers choose, and only a sheet has a fill and an edge.
  const pickBoxes = !list || !listHasPictureBehind(design, picture);
  const hasBoxes = !list || giftsOnSheet(design, picture);
  // A photo across a list's cover takes the cover's shape and frame.
  const hasShape = designedTop || Boolean(list && placement === "top");

  // Which tile the invitation is: the design it opened with, the photo, or a
  // ready-made one. One with a few things changed still counts as that design.
  const chosenStyle = matchingStyle(value, design);
  const startStyle = matchingStyle(start.value, start.design);
  const hasStart = !startStyle && start.design.photoPlacement !== "behind" && (Boolean(list) || !isDefaultDesign(start.value, start.design));
  const onStart = hasStart && JSON.stringify([value, design]) === JSON.stringify([start.value, start.design]);
  const designs = mixedDesigns(occasion);
  const basedOn =
    chosenStyle ??
    (lastPicked && styleLook(lastPicked).scene === design.scene ? lastPicked : null) ??
    designs.find((style) => design.scene && style.id === design.scene) ??
    null;
  const pickedId = placement === "behind" ? "photo" : onStart ? "start" : (basedOn?.id ?? null);
  const edited = pickedId !== "photo" && !onStart && basedOn !== null && !chosenStyle;

  const tile = (style: InvitationStyle, small: boolean, selected = pickedId === style.id, onPick = () => pick(style)) =>
    style.look?.scene ? (
      <SceneTile key={style.id} style={style} title={title} small={small} selected={selected} onPick={onPick} />
    ) : (
      <DesignTile
        key={style.id}
        style={style}
        eventType={eventType}
        title={title}
        picture={picture}
        placement={placement === "behind" ? photoHome : placement}
        accent={design.accent}
        small={small}
        selected={selected}
        onPick={onPick}
      />
    );

  // The scenes that suit the event, and the rest behind a button. One picked
  // from the rest still shows.
  const shownScenes = scenesFor(occasion).filter((s, i) => allScenes || readOnly || i < SCENES_SHOWN || s.id === design.scene);
  const patterns = patternsFor(occasion);
  const patternId = value.pattern || DEFAULT_EVENT_PATTERN;
  const shownPatterns = patterns.filter((p, i) => allPatterns || readOnly || i < PATTERNS_SHOWN || p.id === patternId);

  // The background is one choice: the photo, a scene or a plain color. Picking
  // a scene or a color moves a photo that's behind it all out of the way.
  const photoBehind = placement === "behind";
  const pickBackground = (next: EventDesign) => onDesignChange(photoBehind ? { ...next, photoPlacement: photoHome } : next);
  const plainColors = eventBackdrop(design, value.color, eventType, picture);

  const rows: { id: LookRowId; label: string; summary: string; swatch: React.ReactNode; body: React.ReactNode }[] = [];
  rows.push({
    id: "background",
    label: "Background",
    summary: photoBehind ? "Your photo" : scene ? scene.label : backdropLabel(backdrop.id, backdrop.label),
    swatch: photoBehind ? (
      // eslint-disable-next-line @next/next/no-img-element -- a local preview or an uploaded picture
      <img src={picture!} alt="" className="size-full object-cover" />
    ) : scene ? (
      // eslint-disable-next-line @next/next/no-img-element -- a small picture, already the right size
      <img src={scenePicture(scene.id, "small")} alt="" className="size-full object-cover" />
    ) : (
      <span className={cx("block size-full", plainColors ? BACKDROP_FILL : "bg-primary")} style={plainColors ? backdropVars(plainColors) : undefined} />
    ),
    body: (
      <>
        <ChoiceGroup label="Plain" className="grid grid-cols-6">
          {BACKDROPS.map((option) => {
            const selected = !photoBehind && !scene && design.backdrop === option.id;
            const colors = eventBackdrop({ ...design, cover: design.scene ? "card" : design.cover, backdrop: option.id }, value.color, eventType, picture);
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={selected}
                onClick={() => pickBackground({ ...(design.scene ? withScene(design, "") : design), backdrop: option.id })}
                className={cx(chip, "flex flex-col items-center gap-1 p-1 pb-1.5", selected ? on : off)}
              >
                <span
                  aria-hidden="true"
                  className={cx("block aspect-[1.6] w-full rounded-lg ring-1 ring-secondary ring-inset", colors ? BACKDROP_FILL : "bg-primary")}
                  style={colors ? backdropVars(colors) : undefined}
                />
                <span className="text-center text-xs leading-tight font-medium text-secondary">{option.label}</span>
              </button>
            );
          })}
        </ChoiceGroup>
        <div className="flex flex-col gap-3">
          <ChoiceGroup label="Scene" className="grid grid-cols-3">
            {picture && (
              <button
                type="button"
                aria-pressed={photoBehind}
                onClick={() => set({ photoPlacement: "behind" })}
                className={cx(chip, "flex flex-col items-center gap-1.5 p-1.5 pb-2", photoBehind ? on : off)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- a local preview or an uploaded picture */}
                <img src={picture} alt="" className="aspect-[1.6] w-full rounded-lg object-cover" />
                <span className="text-center text-xs leading-tight font-medium text-secondary">Your photo</span>
              </button>
            )}
            {shownScenes.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={scene?.id === option.id}
                title={SCENE_STYLES.find((s) => s.id === option.style)?.label}
                onClick={() => pickBackground(withScene(design, option.id))}
                className={cx(chip, "flex flex-col items-center gap-1.5 p-1.5 pb-2", scene?.id === option.id ? on : off)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- a small picture, already the right size */}
                <img src={scenePicture(option.id, "small")} alt="" loading="lazy" className="aspect-[1.6] w-full rounded-lg object-cover" />
                <span className="text-center text-xs leading-tight font-medium text-secondary">{option.label}</span>
              </button>
            ))}
          </ChoiceGroup>
          {!allScenes && !readOnly && (
            <button type="button" onClick={() => setAllScenes(true)} className={cx(link, "self-start")}>
              More scenes
              <ChevronDown aria-hidden="true" className="size-4" />
            </button>
          )}
        </div>
      </>
    ),
  });
  // A photo on top or behind it all takes the card's place.
  if (canDropCard || hasShape) {
    const CardIcon = iconId ? eventIconComponent(iconId) : null;
    const cardPattern = eventPatternMaskStyle(patternId, 0.4);
    rows.push({
      id: "card",
      label: "Card",
      summary: designedTop ? `${colorName} · ${patternName}` : canDropCard ? "No card" : "Your photo",
      swatch: designedTop ? (
        <span className={cx("relative flex size-full items-center justify-center", band)} style={fill}>
          {cardPattern && <span className={cx("absolute inset-0 bg-current opacity-40", ink)} style={{ ...fill, ...cardPattern }} />}
          {CardIcon && !picture && <CardIcon className={cx("relative size-4", ink)} style={fill} />}
        </span>
      ) : (
        <Ban className="size-4 text-quaternary" />
      ),
      body: (
        <>
        {canDropCard && (
          <ChoiceGroup label="Card">
            {COVERS.map((cover) => (
              <WordChoice key={cover.id} selected={design.cover === cover.id} onPress={() => set({ cover: cover.id })}>
                {cover.label}
                {scene && cover.id === "none" && (
                  <span className="rounded-full bg-mint-100 px-2 py-0.5 text-xs font-medium text-mint-900 dark:bg-mint-500/15 dark:text-mint-200">
                    Recommended
                  </span>
                )}
              </WordChoice>
            ))}
            {scene && design.cover === "card" && (
              <p className="w-full text-sm text-tertiary">A card covers much of the scene, most of all on a phone.</p>
            )}
          </ChoiceGroup>
        )}
        {designedTop && (
          <>
            <ThemeColorField
              value={value.color}
              onChange={(next) => onChange({ ...value, color: next })}
              noneLabel={list ? null : undefined}
            />
            <div className="flex flex-col gap-3">
            <ChoiceGroup label="Pattern" className="grid grid-cols-4 sm:grid-cols-6">
              {shownPatterns.map((option) => {
                const selected = patternId === option.id;
                const mask = eventPatternMaskStyle(option.id, 0.7);
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onChange({ ...value, pattern: option.id })}
                    className={cx(chip, "flex flex-col items-center gap-1.5 p-1.5 pb-2", selected ? on : off)}
                  >
                    <span aria-hidden="true" className={cx("relative block aspect-square w-full overflow-hidden rounded-lg", band)} style={fill}>
                      {mask && <span className={cx("absolute inset-0 bg-current opacity-60", ink)} style={{ ...fill, ...mask }} />}
                    </span>
                    <span className="text-center text-xs leading-tight font-medium text-secondary">{option.label}</span>
                  </button>
                );
              })}
            </ChoiceGroup>
            {!allPatterns && !readOnly && shownPatterns.length < patterns.length && (
              <button type="button" onClick={() => setAllPatterns(true)} className={cx(link, "self-start")}>
                More patterns
                <ChevronDown aria-hidden="true" className="size-4" />
              </button>
            )}
            </div>
            {/* In a frame, the photo takes the icon's place. */}
            {!picture && <ChoiceGroup label="Icon">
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
                    className={cx(chip, "flex size-11 items-center justify-center", selected ? on : off)}
                  >
                    <OptionIcon
                      aria-hidden="true"
                      className={cx("size-5", option.id === "none" ? "text-quaternary" : ink)}
                      style={option.id === "none" ? undefined : fill}
                    />
                  </button>
                );
              })}
            </ChoiceGroup>}
          </>
        )}
        {hasShape && (
          <>
            <ChoiceGroup label="Shape">
              {(list ? LIST_SHAPES : CARD_SHAPES).map((shape) => (
                <WordChoice key={shape.id} selected={design.shape === shape.id} onPress={() => set({ shape: shape.id })}>
                  <span className={ink} style={fill}>
                    <ShapeIcon shape={shape.id} />
                  </span>
                  {shape.label}
                </WordChoice>
              ))}
            </ChoiceGroup>
            {/* Nothing to frame on a cover across the whole page. */}
            {design.shape !== "band" && <ChoiceGroup label="Frame">
              {CARD_FRAMES.map((frame) => (
                <WordChoice key={frame.id} selected={design.frame === frame.id} onPress={() => set({ frame: frame.id })}>
                  <span className={ink} style={fill}>
                    <ShapeIcon shape="rounded" frame={frame.id} />
                  </span>
                  {frame.label}
                </WordChoice>
              ))}
            </ChoiceGroup>}
          </>
        )}
        </>
      ),
    });
  }
  rows.push({
    id: "photo",
    label: "Photo",
    summary: picture ? (placementLabel ?? "") : "None",
    swatch: picture ? (
      // eslint-disable-next-line @next/next/no-img-element -- a local preview or an uploaded picture
      <img src={picture} alt="" className="size-full object-cover" />
    ) : (
      <ImagePlus className="size-4 text-quaternary" />
    ),
    body: (
      <>
        <PhotoSlot picture={picture} onAdd={onAddPicture} onDrop={onDropPicture} onRemove={onRemovePicture} />
        {picture && (
          <PhotoPlacementField
            label="Where it goes"
            value={design.photoPlacement}
            onChange={(next) => set({ photoPlacement: next })}
            picture={picture}
          />
        )}
      </>
    ),
  });
  rows.push({
    id: "button",
    label: "Buttons",
    // A list's design comes with its own.
    summary: list && basedOn && accent === styleAccent(basedOn) ? "Match the design" : (accentName ?? "Regibee teal"),
    swatch: <span className="block h-4 w-8 rounded-full bg-brand-solid" style={accent ? { backgroundColor: accent } : undefined} />,
    body: (
      <ThemeColorField
        label="Button color"
        noneLabel="Default"
        hint={list ? "The progress bar too." : "The countdown too."}
        value={design.accent}
        onChange={(next) => set({ accent: next })}
      />
    ),
  });
  if (onBackground) {
    rows.push({
      id: "boxes",
      label: list ? "Gifts" : "Boxes",
      summary: hasBoxes ? `${boxesLabel(list ? "sheet" : design.sectionLayout)} · ${fillPercent}% fill` : boxesLabel(design.sectionLayout),
      swatch: (
        <span className={ink} style={fill}>
          <LayoutIcon layout={list ? "sheet" : design.sectionLayout} />
        </span>
      ),
      body: (
        <>
            {pickBoxes && <ChoiceGroup label="Boxes">
              {SECTION_LAYOUTS.map((layout) => (
                <WordChoice
                  key={layout.id}
                  selected={design.sectionLayout === layout.id}
                  onPress={() => set({ sectionLayout: layout.id })}
                >
                  <span className={ink} style={fill}>
                    <LayoutIcon layout={layout.id} />
                  </span>
                  {boxesLabel(layout.id)}
                </WordChoice>
              ))}
            </ChoiceGroup>}
            {hasBoxes && <>
            <ChoiceGroup label="Edge">
              {SECTION_BORDERS.map((border) => (
                <WordChoice key={border.id} selected={design.sectionBorder === border.id} onPress={() => set({ sectionBorder: border.id })}>
                  {border.id === "light" ? "White line" : border.id === "gray" ? "Gray line" : border.label}
                </WordChoice>
              ))}
            </ChoiceGroup>
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <label htmlFor="invitation-opacity" className="text-sm font-medium text-secondary">
                  Fill
                </label>
                <span className="text-sm text-tertiary tabular-nums">{fillPercent}%</span>
              </div>
              {/* On a scene or a photo behind it all, the fill stays nearly solid so the sections read (sectionOpacity). */}
              <input
                id="invitation-opacity"
                type="range"
                min={list && !pickBoxes ? LIST_PICTURE_OPACITY : minSectionOpacity(design, picture)}
                max={100}
                step={SECTION_OPACITY_STEP}
                value={fillPercent}
                onChange={(event) => set({ sectionOpacity: Number(event.target.value) })}
                className="h-11 w-full cursor-pointer accent-brand-600 dark:accent-brand-300"
              />
            </div>
            </>}
        </>
      ),
    });
  }

  const look = (
    <div className="overflow-hidden rounded-xl ring-1 ring-secondary">
      {rows.map((row) => (
        <LookRow
          key={row.id}
          label={row.label}
          summary={row.summary}
          swatch={row.swatch}
          open={readOnly || open === row.id}
          onToggle={() => setOpen((was) => (was === row.id ? null : row.id))}
        >
          {row.body}
        </LookRow>
      ))}
    </div>
  );

  // The gallery: the first few, with the one that's picked always among them, and the photo last.
  const shownCount = GALLERY_SIZE - 1 - (hasStart ? 1 : 0);
  const first = designs.slice(0, shownCount);
  const away = basedOn && pickedId === basedOn.id && !first.some((style) => style.id === basedOn.id);
  const gallery = away ? [...first.slice(0, shownCount - 1), basedOn] : first;

  const bodies: Record<TabId, React.ReactNode> = {
    design: readOnly ? (
      look
    ) : browsing ? (
      <AllDesigns designs={designs} occasion={occasion} tile={(style) => tile(style, false)} onBack={() => setBrowsing(false)} />
    ) : (
      <div className="flex flex-col gap-7">
        <div className="flex flex-col gap-3">
          <h3 className="text-md font-semibold text-primary">Pick a design</h3>
          <div role="group" aria-label="Designs" className="grid grid-cols-3 gap-3">
            {hasStart &&
              tile(
                { id: "start", label: "Current design", ...start.value, look: start.design },
                true,
                pickedId === "start",
                () => {
                  onChange(start.value);
                  onDesignChange(start.design);
                },
              )}
            {gallery.map((style) => tile(style, true))}
            <PhotoTile
              picture={picture}
              title={title}
              font={value.font}
              selected={pickedId === "photo"}
              onPick={() => {
                if (picture) return set({ photoPlacement: "behind" });
                photoAsDesign.current = true;
                onAddPicture();
              }}
            />
          </div>
          <Button type="button" variant="outline" onClick={() => setBrowsing(true)} className="w-full">
            See all {designs.length} designs
          </Button>
        </div>
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-md font-semibold text-primary">Make it yours</h3>
            {edited && (
              <button type="button" onClick={() => pick(basedOn)} className={cx(link, "-my-2 max-sm:min-h-9")}>
                Reset
              </button>
            )}
          </div>
          {look}
        </div>
      </div>
    ),
    words: (
      <div className="flex flex-col gap-7">
        <div className="flex flex-col gap-5" onFocus={() => setWords("title")}>
          {titleField}
        <ChoiceGroup label={list ? "Title" : "Font"}>
          {TITLE_FONTS.map((font) => (
            <WordChoice
              key={font.id}
              selected={(value.font || DEFAULT_TITLE_FONT) === font.id}
              onPress={() => onChange({ ...value, font: font.id })}
              style={titleFontStyle(font.id)}
              className={cx("text-lg font-semibold", font.id === DEFAULT_TITLE_FONT && "font-display")}
            >
              {font.label}
            </WordChoice>
          ))}
        </ChoiceGroup>
        </div>
        {(!list || list.hasNote) && (
          <div className="flex flex-col gap-5" onFocus={() => setWords("words")}>
            {wordsFields}
        <ChoiceGroup label={list ? "Note" : "Font"}>
          {BODY_FONTS.map((font) => (
            <WordChoice
              key={font.id}
              selected={design.bodyFont === font.id}
              onPress={() => set({ bodyFont: font.id })}
              style={bodyFontStyle(font.id)}
              className="text-base font-normal"
            >
              {font.label}
            </WordChoice>
          ))}
        </ChoiceGroup>
          </div>
        )}
      </div>
    ),
    sections: (
      <div className="flex flex-col gap-5">
        {sectionsField}
        {!list && (
          <Checkbox
            isSelected={design.countdown}
            onChange={(next) => set({ countdown: next })}
            label={<span className="font-normal">Show a countdown</span>}
          />
        )}
      </div>
    ),
    motion: (
      <>
        <MotionChoices
          label="When a guest opens it"
          choices={motionsFor(OPENINGS, design, value.pattern, picture)}
          value={opening}
          onPick={(id) => {
            set({ opening: id });
            onPlay?.("opening");
          }}
        />
        <MotionChoices
          label={designedTop ? "On the card" : "On the title"}
          choices={motionsFor(COVER_MOTIONS, design, value.pattern, picture)}
          value={coverMotion}
          onPick={(id) => set({ coverMotion: id })}
        />
        <MotionChoices
          label="After Going or Maybe"
          choices={motionsFor(REPLY_EFFECTS, design, value.pattern, picture)}
          value={design.replyEffect === "scene" && !scene ? "confetti" : design.replyEffect}
          onPick={(id) => {
            set({ replyEffect: id });
            if (id !== "none") onPlay?.("reply");
          }}
        />
        <p className="text-sm text-tertiary">Guests whose device asks for less motion see none of this.</p>
      </>
    ),
  };

  const tabs = list ? LIST_TABS : TABS;
  if (readOnly) {
    return (
      <div className="flex flex-col gap-8">
        {tabs.map((t) => (
          <section key={t.id} aria-label={t.label} className="flex flex-col gap-3">
            <h3 className="text-md font-semibold text-primary">{t.label}</h3>
            {bodies[t.id]}
          </section>
        ))}
      </div>
    );
  }
  return (
    <Tabs
      selectedKey={tab}
      onSelectionChange={(key) => {
        setTab(key as TabId);
        setWords(null);
      }}
      className="flex flex-col gap-5"
    >
      {/* Stays at the top of the designer's controls, which scroll under it. -5 is their own padding (InvitationStudio). */}
      <TabList
        aria-label={list ? "Design" : "Invitation"}
        className="sticky -top-5 z-10 -mx-4 -mt-5 flex gap-5 border-b border-secondary bg-primary px-4 sm:-mx-6 sm:px-6"
      >
        {tabs.map((t) => (
          <Tab
            key={t.id}
            id={t.id}
            className="-mb-px cursor-pointer border-b-2 border-transparent py-3 text-sm font-semibold text-tertiary transition outline-none hover:text-secondary focus-visible:ring-2 focus-visible:ring-brand-solid selected:border-brand-solid selected:text-primary"
          >
            {t.label}
          </Tab>
        ))}
      </TabList>
      <TabPanel id={tab} className="flex flex-col gap-5 outline-none">
        {bodies[tab]}
      </TabPanel>
    </Tabs>
  );
}

/** Every design, two across, narrowed down by kind of event. Picking one shows it in the preview and stays here. */
function AllDesigns({
  designs,
  occasion,
  tile,
  onBack,
}: {
  designs: InvitationStyle[];
  /** The event's own kind, which it starts on. */
  occasion: HeaderOccasion | null;
  tile: (style: InvitationStyle) => React.ReactNode;
  onBack: () => void;
}) {
  const [kind, setKind] = useState<HeaderOccasion | null>(occasion);
  // The event's own kind goes first.
  const kinds = [...KINDS.filter((k) => k.id === occasion), ...KINDS.filter((k) => k.id !== occasion)];
  const shown = kind ? designs.filter((style) => style.suits?.includes(kind)) : designs;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-md font-semibold text-primary">All designs</h3>
        <button type="button" onClick={onBack} className={link}>
          <ChevronLeft aria-hidden="true" className="size-4" />
          Back
        </button>
      </div>
      <div role="group" aria-label="Show designs for" className="flex flex-wrap gap-2">
        {[{ id: null, label: "All" }, ...kinds].map((k) => (
          <button
            key={k.id ?? "all"}
            type="button"
            aria-pressed={kind === k.id}
            onClick={() => setKind(k.id)}
            className={cx(
              "cursor-pointer rounded-full px-3 py-1.5 text-sm font-medium ring-1 transition outline-none focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:min-h-10",
              kind === k.id ? "bg-brand-solid text-primary_on-brand ring-brand-solid" : "text-secondary ring-secondary hover:ring-primary",
            )}
          >
            {k.label}
          </button>
        ))}
      </div>
      <div role="group" aria-label="Designs" className="grid grid-cols-2 gap-x-3 gap-y-4">
        {shown.map((style) => tile(style))}
      </div>
    </div>
  );
}
