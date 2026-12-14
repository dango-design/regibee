"use client";

import { useEffect, useId, useState } from "react";
import { Ban, Check, ChevronDown, ChevronLeft, ChevronRight, ImagePlus, Trash2 } from "lucide-react";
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
import { LIST_PICTURE_OPACITY, LIST_SHAPES, defaultAccent, giftsOnSheet, giftsOpacity, listCoverIcon, listHasPictureBehind, styleAccent } from "@/lib/list-design";
import { patternsFor, type HeaderOccasion } from "@/lib/list-headers";
import { cx } from "@/lib/utils/cx";

/**
 * The parts of the invitation, top to bottom, then what moves on it. The
 * designer lists them in this order, and the preview outlines the one that's
 * open (InvitationPreview's `highlight`), or plays it for Motion.
 */
export type InvitationPart = "cover" | "title" | "words" | "background" | "sections" | "motion";

const PARTS: { id: InvitationPart; label: string }[] = [
  { id: "cover", label: "Cover" },
  { id: "title", label: "Title" },
  { id: "words", label: "Words" },
  { id: "background", label: "Background and colors" },
  { id: "sections", label: "Sections" },
  { id: "motion", label: "Motion" },
];

/** What a registry's or a wishlist's page needs from the designer (src/components/list-designer.tsx). */
export interface ListDesignerOptions {
  /** Which designs, scenes and patterns come first (designOccasion in src/lib/list-design.ts). */
  occasion: HeaderOccasion | null;
  /** The list's own icon (listIcon), for a card with none picked. */
  icon: string;
  /** The list has a note, so its font can be picked. */
  hasNote: boolean;
}

// A list's parts by another name. It has no Motion: guests come back to it
// many times, and nobody replies to it.
const LIST_PART_LABELS: Partial<Record<InvitationPart, string>> = { words: "Note", sections: "Gifts" };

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
  selected,
  onPick,
}: {
  style: InvitationStyle;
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
          "relative block w-full overflow-hidden rounded-xl ring-1 transition group-focus-visible:ring-2 group-focus-visible:ring-brand-solid",
          selected ? "ring-2 ring-brand-solid" : "ring-secondary group-hover:ring-primary",
          placement === "behind" ? "" : backdrop ? cx(BACKDROP_FILL, "p-1.5") : placement === "top" ? "bg-secondary p-1.5" : "",
        )}
        style={backdrop && placement !== "behind" ? backdropVars(backdrop) : undefined}
      >
        {placement === "behind" ? (
          <span className="relative flex h-20 items-center justify-center overflow-hidden px-2">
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
          <span className="flex h-20 flex-col items-center justify-center gap-1">
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview or an uploaded picture */}
            <img src={picture!} alt="" className="h-11 w-auto max-w-full rounded-md object-cover" />
            <span className="max-w-full truncate px-1 text-sm font-semibold text-primary" style={titleFontStyle(style.font)}>
              {name}
            </span>
          </span>
        ) : (
          <span
            className={cx("relative flex h-20 items-center justify-center px-2", backdrop && "rounded-lg", HOST_FILL)}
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
                  placement === "frame" ? "line-clamp-1 text-sm" : "line-clamp-2 text-base",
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
      <span className="text-sm font-medium text-primary">{style.label}</span>
    </button>
  );
}

/** One scene as a ready-made design: its picture with the event's name on it. */
function SceneTile({
  style,
  title,
  selected,
  onPick,
}: {
  style: InvitationStyle;
  title: string;
  selected: boolean;
  onPick: () => void;
}) {
  const scene = eventScene(style.id);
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
        <SmallScene scene={scene} title={title} font={style.font} />
        {selected && <PickedMark />}
      </span>
      <span className="text-sm font-medium text-primary">{style.label}</span>
    </button>
  );
}

/** The check in the corner of the design the invitation has. */
function PickedMark() {
  return (
    <span className="absolute top-2 right-2 flex size-5 items-center justify-center rounded-full bg-brand-solid">
      <Check aria-hidden="true" className="size-3 text-primary_on-brand" />
    </span>
  );
}

/** One part of the invitation in the list: its name and what it's set to, opening to its choices. */
function PartRow({
  label,
  summary,
  open,
  onToggle,
  children,
}: {
  label: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-label={label}
      className={cx("overflow-hidden rounded-xl ring-1", open ? "ring-2 ring-brand-solid" : "ring-secondary")}
    >
      <h4>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={onToggle}
          className={cx(
            "flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left outline-none focus-visible:bg-secondary",
            open ? "bg-brand-primary" : "hover:bg-secondary",
          )}
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-semibold text-primary">{label}</span>
            <span className="sr-only">: </span>
            <span className="truncate text-sm text-tertiary">{summary}</span>
          </span>
          <ChevronDown aria-hidden="true" className={cx("size-5 shrink-0 text-tertiary transition-transform", open && "rotate-180")} />
        </button>
      </h4>
      {open && (
        <div id={id} className="flex flex-col gap-5 border-t border-secondary px-4 pt-4 pb-5">
          {children}
        </div>
      )}
    </section>
  );
}

/**
 * The invitation designer's controls. It opens on ready-made designs, with the
 * photo first: one click and the invitation is done. "Change anything" opens
 * the invitation's parts in order, top to bottom (Cover, Title, Words,
 * Background and colors, Sections), then Motion. Each says what it's set to,
 * and the open one is outlined in the preview (onPartChange).
 *
 * The event form holds the values and the fields it shares with the rest of
 * the form (the name, who's hosting, the message and the section order), and
 * passes those in.
 *
 * With `list`, it designs a registry's or a wishlist's page instead: the same
 * designs and parts, without what only an invitation has.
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
  wordsSummary,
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
  /** A line for the Words row, such as "Hosted by Aunt Linda". */
  wordsSummary: string;
  /** The order of the sections, and which show. */
  sectionsField: React.ReactNode;
  /** The part that's open, for the preview to outline, or null for none. */
  onPartChange?: (part: InvitationPart | null) => void;
  /** Play the opening or the reply effect in the preview, after the host picks one. */
  onPlay?: (what: "opening" | "reply") => void;
  /** The support pages: open on the parts, all of them open, to look at. */
  readOnly?: boolean;
}) {
  const chosenStyle = matchingStyle(value, design);
  // A design of the host's own opens on its parts, so they see what they picked.
  const [view, setView] = useState<"designs" | "parts">(() =>
    readOnly || (!list && !chosenStyle && !isDefaultDesign(value, design)) ? "parts" : "designs",
  );
  const [open, setOpen] = useState<InvitationPart | null>("cover");
  const [allScenes, setAllScenes] = useState(false);
  const part = view === "parts" && !readOnly ? open : null;
  useEffect(() => {
    onPartChange?.(part);
  }, [part, onPartChange]);

  const color = normalizeThemeColor(value.color);
  const fill = color ? hostColorVars(themeColors(color)) : undefined;
  const theme = eventTheme(eventType);
  const band = color ? HOST_FILL : theme.bg;
  const ink = color ? HOST_INK : theme.icon;
  const iconId = list ? listCoverIcon(design, list.icon) : bandIcon(design, eventType);
  const occasion = list ? list.occasion : eventOccasion(eventType);
  const set = (next: Partial<EventDesign>) => onDesignChange({ ...design, ...next });
  const pick = (style: InvitationStyle) => {
    onChange({ color: style.color, pattern: style.pattern, font: style.font });
    onDesignChange(withStyle(design, style));
    onPlay?.("opening");
  };

  const colorName = color ? (THEME_COLOR_PRESETS.find((p) => p.color === color)?.label ?? "Your color") : "Default color";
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
  // With none picked, a list's accent is its scene's or its card's own. An invitation's is Regibee's teal.
  const ownAccent = list ? defaultAccent({ ...value, design }) : null;
  const accentName = accent ? (THEME_COLOR_PRESETS.find((p) => p.color === accent)?.label ?? "Your color") : null;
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
  const summaries: Record<InvitationPart, string> = {
    cover: [
      picture ? `Your photo · ${placementLabel}` : null,
      canDropCard && design.cover === "none" ? "No card" : picture ? null : `${colorName} · ${patternName}`,
    ]
      .filter(Boolean)
      .join(" · "),
    title: `${title.trim() || "Your event"} · ${titleFont(value.font).label}`,
    words: wordsSummary,
    background: [
      placement === "behind" ? "Your photo" : scene ? scene.label : backdrop.id === "none" ? "No background" : backdropLabel(backdrop.id, backdrop.label),
      accentName ? `${accentName} accent` : null,
    ]
      .filter(Boolean)
      .join(" · "),
    sections: onBackground
      ? hasBoxes
        ? `${boxesLabel(list ? "sheet" : design.sectionLayout)} · ${fillPercent}% fill`
        : boxesLabel(design.sectionLayout)
      : list
        ? "On the page"
        : "Order and what shows",
    motion:
      [
        opening === "none" ? null : motionLabel(OPENINGS, opening),
        coverMotion === "none" ? null : motionLabel(COVER_MOTIONS, coverMotion),
        design.replyEffect === "none" ? null : "Replies",
      ]
        .filter(Boolean)
        .join(" · ") || "Nothing moves",
  };

  const photo = (
    <PhotoSlot picture={picture} onAdd={onAddPicture} onDrop={onDropPicture} onRemove={onRemovePicture} />
  );

  // The scenes that suit the event, and the rest behind a button. One picked
  // from the rest still shows.
  const moreScenes = (
    <button type="button" onClick={() => setAllScenes(true)} className={cx(link, "self-start")}>
      More scenes
      <ChevronDown aria-hidden="true" className="size-4" />
    </button>
  );
  const shownScenes = <T extends { id: string }>(scenes: T[]) =>
    allScenes || readOnly ? scenes : scenes.filter((s, i) => i < SCENES_SHOWN || s.id === design.scene);

  if (view === "designs") {
    const styles = stylesForOccasion(occasion);
    return (
      <div className="flex flex-col gap-6">
        {photo}
        <div className="flex flex-col gap-3">
          <div>
            <h3 className="text-md font-semibold text-primary">Pick a design</h3>
            <p className="text-sm text-tertiary">You can change any part after.</p>
          </div>
          {/* A photo behind it all takes the scene's place. */}
          {placement !== "behind" && (
            <>
              <h4 className="text-sm font-medium text-secondary">Scenes</h4>
              <div role="group" aria-label="Scenes" className="grid grid-cols-2 gap-3">
                {shownScenes(sceneDesignsForOccasion(occasion)).map((style) => (
                  <SceneTile
                    key={style.id}
                    style={style}
                    title={title}
                    selected={chosenStyle?.id === style.id}
                    onPick={() => pick(style)}
                  />
                ))}
              </div>
              {!allScenes && moreScenes}
              <h4 className="mt-3 text-sm font-medium text-secondary">Cards</h4>
            </>
          )}
          <div role="group" aria-label="Cards" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {styles.map((style) => (
              <DesignTile
                key={style.id}
                style={style}
                eventType={eventType}
                title={title}
                picture={picture}
                placement={placement}
                accent={design.accent || (list ? styleAccent(style) : "")}
                selected={chosenStyle?.id === style.id}
                onPick={() => pick(style)}
              />
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setView("parts")}
          className="flex cursor-pointer items-center justify-between gap-3 rounded-xl px-4 py-3.5 text-left ring-1 ring-secondary transition outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-brand-solid"
        >
          <span className="flex flex-col">
            <span className="font-semibold text-primary">Change anything</span>
            <span className="text-sm text-tertiary">
              {list
                ? `Cover, title, ${list.hasNote ? "note, " : ""}background and colors, gifts`
                : "Cover, title, words, background and colors, sections, motion"}
            </span>
          </span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-tertiary" />
        </button>
      </div>
    );
  }

  const isOpen = (id: InvitationPart) => readOnly || open === id;
  const toggle = (id: InvitationPart) => setOpen((was) => (was === id ? null : id));
  const patterns = patternsFor(occasion);

  const bodies: Record<InvitationPart, React.ReactNode> = {
    cover: (
      <>
        {photo}
        {picture && (
          <PhotoPlacementField
            label="Where it goes"
            value={design.photoPlacement}
            onChange={(photoPlacement) => set({ photoPlacement })}
            picture={picture}
          />
        )}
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
            <ChoiceGroup label="Pattern" className="grid grid-cols-4 sm:grid-cols-6">
              {patterns.map((option) => {
                const selected = (value.pattern || DEFAULT_EVENT_PATTERN) === option.id;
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
        {!list && (
          <Checkbox
            isSelected={design.countdown}
            onChange={(next) => set({ countdown: next })}
            label={<span className="font-normal">Show a countdown</span>}
          />
        )}
      </>
    ),
    title: (
      <>
        {titleField}
        <ChoiceGroup label="Font">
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
      </>
    ),
    words: (
      <>
        {wordsFields}
        <ChoiceGroup label="Font">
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
      </>
    ),
    background: (
      <>
      {placement === "behind" ? (
      <p className="text-sm text-tertiary">Your photo fills the background.</p>
    ) : (
      <>
      <div className="flex flex-col gap-3">
        <ChoiceGroup label="Scene" className="grid grid-cols-3 sm:grid-cols-4">
          <button
            type="button"
            aria-pressed={!scene}
            onClick={() => set(withScene(design, ""))}
            className={cx(chip, "flex flex-col items-center gap-1.5 p-1.5 pb-2", !scene ? on : off)}
          >
            <span aria-hidden="true" className="flex aspect-[1.6] w-full items-center justify-center rounded-lg bg-secondary">
              <Ban className="size-5 text-quaternary" />
            </span>
            <span className="text-center text-xs leading-tight font-medium text-secondary">None</span>
          </button>
          {shownScenes(scenesFor(occasion)).map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={scene?.id === option.id}
              title={SCENE_STYLES.find((s) => s.id === option.style)?.label}
              onClick={() => set(withScene(design, option.id))}
              className={cx(chip, "flex flex-col items-center gap-1.5 p-1.5 pb-2", scene?.id === option.id ? on : off)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- a small picture, already the right size */}
              <img src={scenePicture(option.id, "small")} alt="" loading="lazy" className="aspect-[1.6] w-full rounded-lg object-cover" />
              <span className="text-center text-xs leading-tight font-medium text-secondary">{option.label}</span>
            </button>
          ))}
        </ChoiceGroup>
        {!allScenes && !readOnly && moreScenes}
      </div>
      {/* A scene takes the plain background's place. */}
      {!scene && <ChoiceGroup label="Background" className="grid grid-cols-4 sm:grid-cols-6">
        {BACKDROPS.map((option) => {
          const selected = design.backdrop === option.id;
          const colors = eventBackdrop({ ...design, accent: accent ?? ownAccent ?? "", backdrop: option.id }, value.color, eventType, picture);
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={selected}
              onClick={() => set({ backdrop: option.id })}
              className={cx(chip, "flex flex-col items-center gap-1.5 p-1.5 pb-2", selected ? on : off)}
            >
              <span
                aria-hidden="true"
                className={cx("block aspect-square w-full rounded-lg ring-1 ring-secondary ring-inset", colors ? BACKDROP_FILL : "bg-primary")}
                style={colors ? backdropVars(colors) : undefined}
              />
              <span className="text-center text-xs leading-tight font-medium text-secondary">
                {backdropLabel(option.id, option.label)}
              </span>
            </button>
          );
        })}
      </ChoiceGroup>}
      </>
      )}
      <ThemeColorField
        label="Accent"
        noneLabel="Default"
        hint={list ? "The buttons and the progress bar." : "The RSVP buttons and countdown."}
        noneColor={ownAccent}
        value={design.accent}
        onChange={(next) => set({ accent: next })}
      />
      </>
    ),
    sections: (
      <>
        {sectionsField}
        {onBackground ? (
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
        ) : (
          <p className="text-sm text-tertiary">Pick a background to change how the boxes look.</p>
        )}
      </>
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

  return (
    <div className="flex flex-col gap-4">
      {!readOnly && (
        <div className="flex items-center justify-between gap-3">
          <button type="button" onClick={() => setView("designs")} className={cx(link, "-ml-1 pr-2")}>
            <ChevronLeft aria-hidden="true" className="size-4" />
            Designs
          </button>
          {chosenStyle && <span className="text-sm text-tertiary">{chosenStyle.label}</span>}
        </div>
      )}
      <h3 className="sr-only">{list ? "Parts of the page" : "Parts of the invitation"}</h3>
      {PARTS.filter((p) => !list || (p.id !== "motion" && (p.id !== "words" || list.hasNote))).map((p) => (
        <PartRow key={p.id} label={(list && LIST_PART_LABELS[p.id]) ?? p.label} summary={summaries[p.id]} open={isOpen(p.id)} onToggle={() => toggle(p.id)}>
          {bodies[p.id]}
        </PartRow>
      ))}
    </div>
  );
}
