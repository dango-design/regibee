// The invitation designer's controls. It opens on ready-made designs, with the
// photo first: one tap and the invitation is done. "Change anything" opens
// the invitation's parts in order, top to bottom (Cover, Title, Words,
// Background and colors, Sections), then Motion. Each says what it's set to, and the open one is
// outlined in the preview (onPartChange, and InvitationPreview's highlight).
// The website's InvitationDesigner (src/components/invitation-designer.tsx),
// with the same choices (@shared/event-design), words and order.
//
// The event form holds the values and the fields it shares with the rest of
// the form (the name, who's hosting, the message and the section order), and
// passes those in.
//
// With `list`, it designs a registry's or a wishlist's page instead
// (../list-designer.tsx): the same designs and parts, without what only an
// invitation has. The website's `list` option works the same.

import { Image } from "expo-image";
import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { normalizeThemeColor, THEME_COLOR_PRESETS } from "@shared/event-colors";
import {
  BACKDROPS,
  bandIcon,
  BODY_FONTS,
  CARD_FRAMES,
  CARD_SHAPES,
  COVER_MOTIONS,
  COVERS,
  DEFAULT_EVENT_PATTERN,
  DEFAULT_TITLE_FONT,
  EVENT_ICONS,
  eventBackdrop,
  eventPattern,
  eventOccasion,
  hasDesignedCover,
  hasSectionSurface,
  invitationScene,
  matchingStyle,
  minSectionOpacity,
  motionsFor,
  OPENINGS,
  PHOTO_PLACEMENTS,
  photoPlacement,
  playedCoverMotion,
  playedOpening,
  REPLY_EFFECTS,
  sceneDesignsForOccasion,
  SCENES_SHOWN,
  accentColor,
  hasColoredCover,
  sectionOpacity,
  SECTION_BORDERS,
  SECTION_LAYOUTS,
  SECTION_OPACITY_STEP,
  styleLook,
  stylesForOccasion,
  TITLE_FONTS,
  titleFont,
  withScene,
  withStyle,
  type DesignChoice,
  type EventDesign,
  type InvitationStyle,
  type PhotoPlacement,
} from "@shared/event-design";
import { eventScene, scenePicture, scenesFor } from "@shared/event-scenes";
import type { EventType } from "@shared/events";
import {
  defaultAccent,
  giftsOnSheet,
  giftsOpacity,
  LIST_PICTURE_OPACITY,
  LIST_SHAPES,
  listCoverIcon,
  listHasPictureBehind,
  styleAccent,
} from "@shared/list-design";
import { patternsFor, type HeaderOccasion } from "@shared/list-headers";

import { BandPattern } from "@/components/band-pattern";
import { isDefaultDesign, SmallScene, type InvitationDesign } from "@/components/event/invitation-design-field";
import { useStudioScrollToTop } from "@/components/event/invitation-studio";
import { PhotoPlacementField } from "@/components/event/photo-placement-field";
import { ThemeColorField } from "@/components/event/theme-color-field";
import { Icon } from "@/components/icon";
import { BandCard, backdropFor } from "@/components/invitation/band-card";
import { useInvitationColors } from "@/components/invitation/colors";
import { eventIconName } from "@/components/invitation/event-icon";
import type { InvitationPart } from "@/components/invitation/part-outline";
import { haptic, SwitchRow, Text } from "@/components/ui";
import { SITE_URL } from "@/lib/supabase";
import { radius, spacing, useTheme } from "@/lib/theme";
import { bodyFontStyle, titleFontPreviewStyle, titleFontStyle } from "@/lib/title-fonts";

const PARTS: { id: InvitationPart; label: string }[] = [
  { id: "cover", label: "Cover" },
  { id: "title", label: "Title" },
  { id: "words", label: "Words" },
  { id: "background", label: "Background and colors" },
  { id: "sections", label: "Sections" },
  { id: "motion", label: "Motion" },
];

/** What a registry's or a wishlist's page needs from the designer. */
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

/** The words for SECTION_BORDERS here, as on the website. */
function edgeLabel(border: DesignChoice) {
  return border.id === "light" ? "White line" : border.id === "gray" ? "Gray line" : border.label;
}

/** A labelled group of choices. */
function ChoiceGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ gap: spacing.sm }}>
      <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
        {label}
      </Text>
      {children}
    </View>
  );
}

/** A row of choices as chips with words, like the fonts. */
function ChoiceChips({
  choices,
  selected,
  onSelect,
  label = (choice) => choice.label,
  textStyle,
}: {
  choices: DesignChoice[];
  selected: string;
  onSelect: (id: string) => void;
  /** A choice's words, when they differ from its label. */
  label?: (choice: DesignChoice) => string;
  /** A choice's words in its own font, for the fonts. */
  textStyle?: (id: string) => object | null;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {choices.map((option) => {
        const on = selected === option.id;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="button"
            accessibilityLabel={label(option)}
            accessibilityState={{ selected: on }}
            onPress={() => {
              haptic();
              onSelect(option.id);
            }}
            style={({ pressed }) => ({
              minHeight: 44,
              justifyContent: "center",
              paddingHorizontal: spacing.md,
              borderRadius: radius.md,
              borderWidth: on ? 2 : 1,
              borderColor: on ? theme.tint : theme.border,
              backgroundColor: on ? theme.tintSoft : theme.surface,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Text variant="callout" style={[{ color: on ? theme.text : theme.textSecondary, fontWeight: "500" }, textStyle?.(option.id)]}>
              {label(option)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A check in the corner of the chosen design. */
function Chosen() {
  const theme = useTheme();
  return (
    <View style={[styles.check, { backgroundColor: theme.tint }]}>
      <Icon name="check" size={11} color={theme.onTint} weight="bold" />
    </View>
  );
}

/** The fill in steps, with minus and plus buttons. React Native has no slider of its own. */
function FillStepper({ value, onChange, min = 0 }: { value: number; onChange: (value: number) => void; min?: number }) {
  const theme = useTheme();
  const step = (by: number) => {
    const next = Math.min(100, Math.max(min, value + by));
    if (next === value) return;
    haptic();
    onChange(next);
  };
  const button = (icon: "minus" | "add", label: string, by: number, disabled: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => step(by)}
      style={({ pressed }) => [
        styles.stepButton,
        { borderColor: theme.border, backgroundColor: theme.surface, opacity: disabled ? 0.4 : pressed ? 0.8 : 1 },
      ]}
    >
      <Icon name={icon} size={18} color={theme.text} />
    </Pressable>
  );
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
        Fill
      </Text>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Fill"
        accessibilityValue={{ min, max: 100, now: value, text: `${value}%` }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(event) => step(event.nativeEvent.actionName === "increment" ? SECTION_OPACITY_STEP : -SECTION_OPACITY_STEP)}
        style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}
      >
        {button("minus", "Less fill", -SECTION_OPACITY_STEP, value <= min)}
        <Text variant="headline" style={{ minWidth: 56, textAlign: "center", fontVariant: ["tabular-nums"] }}>
          {value}%
        </Text>
        {button("add", "More fill", SECTION_OPACITY_STEP, value >= 100)}
      </View>
    </View>
  );
}

/**
 * The photo, first in the designer: a button to add one, or the photo with
 * Change and Remove. Where it goes (on top, behind it all or in a frame) is
 * picked under it, in the Cover row.
 */
function PhotoSlot({
  picture,
  uploading,
  error,
  onAdd,
  onRemove,
}: {
  picture: string | null;
  uploading: boolean;
  error: string;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const theme = useTheme();
  const link = (icon: "imageAdd" | "trash", label: string, onPress: () => void, tone: "tint" | "tertiary") => (
    <Pressable
      accessibilityRole="button"
      disabled={uploading}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [styles.link, { opacity: uploading ? 0.4 : pressed ? 0.6 : 1 }]}
    >
      <Icon name={icon} size={16} color={tone === "tint" ? theme.tint : theme.textTertiary} />
      <Text variant="callout" tone={tone} style={{ fontWeight: "600" }}>
        {label}
      </Text>
    </Pressable>
  );
  return (
    <View style={{ gap: spacing.sm }}>
      {picture ? (
        <View style={[styles.photo, { backgroundColor: theme.surfaceAlt }]}>
          <View>
            <Image
              source={{ uri: picture }}
              style={styles.photoThumb}
              contentFit="cover"
              transition={150}
              accessibilityLabel="Your photo"
              accessibilityIgnoresInvertColors
            />
            {uploading ? (
              <View style={[StyleSheet.absoluteFill, styles.photoBusy]}>
                <ActivityIndicator color="#FFFFFF" />
              </View>
            ) : null}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="footnote" tone="secondary">
              Your photo
            </Text>
            <View style={{ flexDirection: "row", gap: spacing.lg }}>
              {link("imageAdd", "Change", onAdd, "tint")}
              {link("trash", "Remove", onRemove, "tertiary")}
            </View>
          </View>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a photo"
          accessibilityHint="Optional"
          disabled={uploading}
          onPress={() => {
            haptic();
            onAdd();
          }}
          style={({ pressed }) => [
            styles.addPhoto,
            { borderColor: pressed ? theme.tint : theme.border, backgroundColor: pressed ? theme.tintSoft : "transparent" },
          ]}
        >
          <View style={[styles.addPhotoIcon, { backgroundColor: theme.tintSoft }]}>
            {uploading ? <ActivityIndicator color={theme.tint} /> : <Icon name="imageAdd" size={20} color={theme.tint} />}
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="callout" style={{ fontWeight: "600" }}>
              Add a photo
            </Text>
            <Text variant="footnote" tone="tertiary">
              Optional
            </Text>
          </View>
        </Pressable>
      )}
      {error ? (
        <Text variant="footnote" tone="danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * One ready-made design, drawn small: the cover in its color and pattern with
 * the event's name in its font, on its background. With a photo, it follows
 * where the photo goes: on top, the photo on its background in place of the
 * cover; behind it all, the photo with the name on it; in a frame, the cover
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
  const theme = useTheme();
  const look = styleLook(style);
  const colors = useInvitationColors(style.color, eventType);
  const backdrop = backdropFor(
    eventBackdrop({ backdrop: look.backdrop, accent, photoPlacement: placement ?? "top" }, style.color, eventType, picture),
    theme.dark,
  );
  const name = title.trim() || "Your event";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={style.label}
      accessibilityState={{ selected }}
      onPress={() => {
        haptic();
        onPick();
      }}
      style={({ pressed }) => [styles.lookTile, { opacity: pressed ? 0.8 : 1 }]}
    >
      <View
        style={[
          styles.lookFrame,
          {
            borderWidth: selected ? 2 : 1,
            borderColor: selected ? theme.tint : theme.border,
            backgroundColor: placement === "behind" ? "#111827" : (backdrop ?? (placement === "top" ? theme.surfaceAlt : theme.background)),
            padding: placement === "behind" ? 0 : backdrop || placement === "top" ? 6 : 0,
          },
        ]}
      >
        {placement === "behind" ? (
          <View style={styles.lookInner}>
            <Image source={{ uri: picture! }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityIgnoresInvertColors />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0, 0, 0, 0.4)" }]} />
            <Text
              variant="headline"
              numberOfLines={2}
              style={[
                { textAlign: "center", fontSize: 17, color: "#FFFFFF", textShadowColor: "rgba(0, 0, 0, 0.5)", textShadowRadius: 4 },
                titleFontPreviewStyle(style.font),
              ]}
            >
              {name}
            </Text>
          </View>
        ) : placement === "top" ? (
          <View style={styles.lookInner}>
            <Image source={{ uri: picture! }} style={styles.lookPhoto} contentFit="cover" accessibilityIgnoresInvertColors />
            <Text variant="callout" numberOfLines={1} style={[{ fontWeight: "600" }, titleFontStyle(style.font)]}>
              {name}
            </Text>
          </View>
        ) : (
          <BandCard
            fill={colors.fill}
            ink={colors.ink}
            patternId={eventPattern(style.pattern).id}
            shape="rounded"
            frame="none"
            cornerRadius={backdrop ? radius.sm : 0}
            style={styles.lookInner}
          >
            {placement === "frame" ? (
              <Image
                source={{ uri: picture! }}
                style={{ width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: theme.surface }}
                contentFit="cover"
                accessibilityIgnoresInvertColors
              />
            ) : null}
            <Text
              variant="headline"
              numberOfLines={placement === "frame" ? 1 : 2}
              style={[{ textAlign: "center", fontSize: placement === "frame" ? 15 : 17 }, titleFontPreviewStyle(style.font)]}
            >
              {name}
            </Text>
          </BandCard>
        )}
        {selected ? <Chosen /> : null}
      </View>
      <Text variant="footnote" style={{ fontWeight: "500" }}>
        {style.label}
      </Text>
    </Pressable>
  );
}

/** One scene as a ready-made design: its picture with the event's name on it. */
function SceneTile({ style, title, selected, onPick }: { style: InvitationStyle; title: string; selected: boolean; onPick: () => void }) {
  const theme = useTheme();
  const scene = eventScene(style.id);
  if (!scene) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={style.label}
      accessibilityState={{ selected }}
      onPress={() => {
        haptic();
        onPick();
      }}
      style={({ pressed }) => [styles.lookTile, { opacity: pressed ? 0.8 : 1 }]}
    >
      <View style={[styles.lookFrame, { borderWidth: selected ? 2 : 1, borderColor: selected ? theme.tint : theme.border, padding: 0 }]}>
        <SmallScene scene={scene} title={title} font={style.font} />
        {selected ? <Chosen /> : null}
      </View>
      <Text variant="footnote" style={{ fontWeight: "500" }}>
        {style.label}
      </Text>
    </Pressable>
  );
}

/** Shows the scenes that don't suit the event so well. */
function MoreScenes({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [styles.link, { alignSelf: "flex-start", opacity: pressed ? 0.6 : 1 }]}
    >
      <Text variant="callout" tone="tint" style={{ fontWeight: "600" }}>
        More scenes
      </Text>
      <Icon name="chevronDown" size={14} color={theme.tint} />
    </Pressable>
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
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.part, { borderWidth: open ? 2 : StyleSheet.hairlineWidth, borderColor: open ? theme.tint : theme.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${summary}`}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          haptic();
          onToggle();
        }}
        style={({ pressed }) => [
          styles.partHeader,
          { backgroundColor: open ? theme.tintSoft : pressed ? theme.surfaceAlt : theme.surface },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text variant="callout" style={{ fontWeight: "600" }}>
            {label}
          </Text>
          <Text variant="footnote" tone="tertiary" numberOfLines={1}>
            {summary}
          </Text>
        </View>
        <Icon name={open ? "chevronUp" : "chevronDown"} size={16} color={theme.textTertiary} />
      </Pressable>
      {open ? <View style={[styles.partBody, { borderTopColor: theme.border }]}>{children}</View> : null}
    </View>
  );
}

/** A grid of square tiles, four to a row, like the patterns and backgrounds. */
function TileGrid<T extends { id: string }>({ items, renderItem }: { items: T[]; renderItem: (item: T) => ReactNode }) {
  return (
    <View style={{ gap: spacing.sm }}>
      {rowsOf(items, 4).map((row) => (
        <View key={row.map((item) => item.id).join()} style={{ flexDirection: "row", gap: spacing.sm }}>
          {row.map(renderItem)}
          {/* Keeps the last row's tiles the same width as the others. */}
          {Array.from({ length: 4 - row.length }, (_, i) => (
            <View key={i} style={{ flex: 1 }} />
          ))}
        </View>
      ))}
    </View>
  );
}

/** A square tile with its label under it. */
function Tile({ label, selected, onPress, children }: { label: string; selected: boolean; onPress: () => void; children: ReactNode }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [
        styles.tile,
        {
          borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
          borderColor: selected ? theme.tint : theme.border,
          backgroundColor: selected ? theme.tintSoft : "transparent",
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      {children}
      <Text
        variant="caption"
        tone={selected ? "primary" : "secondary"}
        numberOfLines={2}
        style={{ textAlign: "center", fontWeight: selected ? "700" : "500" }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function InvitationDesigner({
  eventType,
  title,
  value,
  onChange,
  design,
  onDesignChange,
  picture,
  uploading,
  pictureError,
  onAddPicture,
  onRemovePicture,
  titleField,
  wordsFields,
  wordsSummary,
  sectionsField,
  onPartChange,
  onPlay,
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
  /** The photo is being uploaded or removed. */
  uploading: boolean;
  /** Why the photo couldn't be saved, or "". */
  pictureError: string;
  /** Opens the photo picker. */
  onAddPicture: () => void;
  onRemovePicture: () => void;
  /** The event's name field. */
  titleField: ReactNode;
  /** Who's hosting and the message. */
  wordsFields: ReactNode;
  /** A line for the Words row, such as "Hosted by Aunt Linda". */
  wordsSummary: string;
  /** The order of the sections, and which show. */
  sectionsField: ReactNode;
  /** The part that's open, for the preview to outline, or null for none. */
  onPartChange?: (part: InvitationPart | null) => void;
  /** Play the opening or the reply effect in the preview, after the host picks one. */
  onPlay?: (what: "opening" | "reply") => void;
}) {
  const theme = useTheme();
  const chosenStyle = matchingStyle(value, design);
  // A design of the host's own opens on its parts, so they see what they picked.
  const [view, setViewState] = useState<"designs" | "parts">(() =>
    !list && !chosenStyle && !isDefaultDesign(value, design) ? "parts" : "designs",
  );
  // The other screen starts at its top, not where this one was scrolled to.
  const scrollToTop = useStudioScrollToTop();
  const setView = (next: "designs" | "parts") => {
    setViewState(next);
    requestAnimationFrame(scrollToTop);
  };
  const [open, setOpen] = useState<InvitationPart | null>("cover");
  const [allScenes, setAllScenes] = useState(false);
  const part = view === "parts" ? open : null;
  useEffect(() => {
    onPartChange?.(part);
  }, [part, onPartChange]);

  const colors = useInvitationColors(value.color, eventType);
  const iconId = list ? listCoverIcon(design, list.icon) : bandIcon(design, eventType);
  const occasion = list ? list.occasion : eventOccasion(eventType);
  const set = (next: Partial<EventDesign>) => onDesignChange({ ...design, ...next });
  const pick = (style: InvitationStyle) => {
    onChange({ color: style.color, pattern: style.pattern, font: style.font });
    onDesignChange(withStyle(design, style));
    onPlay?.("opening");
  };

  const color = normalizeThemeColor(value.color);
  const colorName = color ? (THEME_COLOR_PRESETS.find((p) => p.color === color)?.label ?? "Your color") : "Default color";
  const patternName = eventPattern(value.pattern || DEFAULT_EVENT_PATTERN).label;
  const backdrop = BACKDROPS.find((b) => b.id === design.backdrop) ?? BACKDROPS[0];
  // Where the photo goes, or null without one. Behind it all there's no
  // designed cover, and the photo is the background. In a frame, the cover stays.
  // Without a designed cover there's nothing in the cover's color, so the Cover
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
  const labelOf = (choices: DesignChoice[], id: string) => choices.find((c) => c.id === id)?.label ?? "";
  // The scenes that suit the event, and the rest behind a button. One picked from the rest still shows.
  const shownScenes = <T extends { id: string }>(scenes: T[]) =>
    allScenes ? scenes : scenes.filter((s, i) => i < SCENES_SHOWN || s.id === design.scene);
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
        opening === "none" ? null : labelOf(OPENINGS, opening),
        coverMotion === "none" ? null : labelOf(COVER_MOTIONS, coverMotion),
        design.replyEffect === "none" ? null : "Replies",
      ]
        .filter(Boolean)
        .join(" · ") || "Nothing moves",
  };

  const photo = (
    <PhotoSlot picture={picture} uploading={uploading} error={pictureError} onAdd={onAddPicture} onRemove={onRemovePicture} />
  );

  if (view === "designs") {
    const designs = stylesForOccasion(occasion);
    return (
      <View style={{ gap: spacing.xl }}>
        {photo}
        <View style={{ gap: spacing.md }}>
          <View>
            <Text variant="headline" accessibilityRole="header">
              Pick a design
            </Text>
            <Text variant="footnote" tone="tertiary">
              You can change any part after.
            </Text>
          </View>
          {/* A photo behind it all takes the scene's place. */}
          {placement !== "behind" ? (
            <>
              <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
                Scenes
              </Text>
              <View accessibilityLabel="Scenes" style={{ gap: spacing.md }}>
                {rowsOf(shownScenes(sceneDesignsForOccasion(occasion)), 2).map((row) => (
                  <View key={row.map((style) => style.id).join()} style={{ flexDirection: "row", gap: spacing.md }}>
                    {row.map((style) => (
                      <SceneTile key={style.id} style={style} title={title} selected={chosenStyle?.id === style.id} onPick={() => pick(style)} />
                    ))}
                    {row.length < 2 ? <View style={{ flex: 1 }} /> : null}
                  </View>
                ))}
              </View>
              {allScenes ? null : <MoreScenes onPress={() => setAllScenes(true)} />}
              <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
                Cards
              </Text>
            </>
          ) : null}
          <View accessibilityLabel="Cards" style={{ gap: spacing.md }}>
            {rowsOf(designs, 2).map((row) => (
              <View key={row.map((style) => style.id).join()} style={{ flexDirection: "row", gap: spacing.md }}>
                {row.map((style) => (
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
                {row.length < 2 ? <View style={{ flex: 1 }} /> : null}
              </View>
            ))}
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            haptic();
            setView("parts");
          }}
          style={({ pressed }) => [
            styles.changeAnything,
            { borderColor: theme.border, backgroundColor: pressed ? theme.surfaceAlt : theme.surface },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text variant="callout" style={{ fontWeight: "600" }}>
              Change anything
            </Text>
            <Text variant="footnote" tone="tertiary">
              {list
                ? `Cover, title, ${list.hasNote ? "note, " : ""}background and colors, gifts`
                : "Cover, title, words, background and colors, sections, motion"}
            </Text>
          </View>
          <Icon name="chevronRight" size={16} color={theme.textTertiary} />
        </Pressable>
      </View>
    );
  }

  const patterns = patternsFor(occasion);
  const bodies: Record<InvitationPart, ReactNode> = {
    cover: (
      <>
        {photo}
        {picture ? (
          <ChoiceGroup label="Where it goes">
            <PhotoPlacementField value={design.photoPlacement} onChange={(next) => set({ photoPlacement: next })} picture={picture} />
          </ChoiceGroup>
        ) : null}
        {canDropCard ? (
          <ChoiceGroup label="Card">
            <ChoiceChips
              choices={COVERS}
              selected={design.cover}
              onSelect={(id) => set({ cover: id === "none" ? "none" : "card" })}
              label={(choice) => (scene && choice.id === "none" ? `${choice.label} (recommended)` : choice.label)}
            />
            {scene && design.cover === "card" ? (
              <Text variant="footnote" tone="tertiary">
                A card covers much of the scene, most of all on a phone.
              </Text>
            ) : null}
          </ChoiceGroup>
        ) : null}
        {!designedTop ? null : (
          <>
            <ThemeColorField value={value.color} onChange={(next) => onChange({ ...value, color: next })} noneLabel={list ? null : undefined} />
            <ChoiceGroup label="Pattern">
              <TileGrid
                items={patterns}
                renderItem={(option) => (
                  <Tile
                    key={option.id}
                    label={option.label}
                    selected={(value.pattern || DEFAULT_EVENT_PATTERN) === option.id}
                    onPress={() => onChange({ ...value, pattern: option.id })}
                  >
                    <View style={[styles.tileSwatch, { backgroundColor: colors.fill }]}>
                      <View style={[StyleSheet.absoluteFill, { opacity: 0.6 }]}>
                        <BandPattern patternId={option.id} color={colors.ink} />
                      </View>
                    </View>
                  </Tile>
                )}
              />
            </ChoiceGroup>
            {/* In a frame, the photo takes the icon's place. */}
            {picture ? null : <ChoiceGroup label="Icon">
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                {[{ id: "none", label: "None" }, ...EVENT_ICONS].map((option) => {
                  const selected = (iconId ?? "none") === option.id;
                  return (
                    <Pressable
                      key={option.id}
                      accessibilityRole="button"
                      accessibilityLabel={option.label}
                      accessibilityState={{ selected }}
                      onPress={() => {
                        haptic();
                        set({ icon: option.id });
                      }}
                      style={({ pressed }) => [
                        styles.iconOption,
                        {
                          borderWidth: selected ? 2 : 1,
                          borderColor: selected ? theme.tint : theme.border,
                          backgroundColor: selected ? theme.tintSoft : theme.surface,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                    >
                      <Icon
                        name={option.id === "none" ? "block" : eventIconName(option.id)}
                        size={20}
                        color={option.id === "none" ? theme.textTertiary : colors.ink}
                      />
                    </Pressable>
                  );
                })}
              </View>
            </ChoiceGroup>}
          </>
        )}
        {hasShape ? (
          <>
            <ChoiceGroup label="Shape">
              <ChoiceChips choices={list ? LIST_SHAPES : CARD_SHAPES} selected={design.shape} onSelect={(id) => set({ shape: id })} />
            </ChoiceGroup>
            {/* Nothing to frame on a cover across the whole page. */}
            {design.shape === "band" ? null : (
              <ChoiceGroup label="Frame">
                <ChoiceChips choices={CARD_FRAMES} selected={design.frame} onSelect={(id) => set({ frame: id })} />
              </ChoiceGroup>
            )}
          </>
        ) : null}
        {list ? null : <SwitchRow label="Show a countdown" value={design.countdown} onValueChange={(on) => set({ countdown: on })} />}
      </>
    ),
    title: (
      <>
        {titleField}
        <ChoiceGroup label="Font">
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {TITLE_FONTS.map((font) => {
              const selected = (value.font || DEFAULT_TITLE_FONT) === font.id;
              return (
                <Pressable
                  key={font.id}
                  accessibilityRole="button"
                  accessibilityLabel={font.label}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    haptic();
                    onChange({ ...value, font: font.id });
                  }}
                  style={({ pressed }) => ({
                    minHeight: 44,
                    justifyContent: "center",
                    paddingHorizontal: spacing.md,
                    borderRadius: radius.md,
                    borderWidth: selected ? 2 : 1,
                    borderColor: selected ? theme.tint : theme.border,
                    backgroundColor: selected ? theme.tintSoft : theme.surface,
                    opacity: pressed ? 0.8 : 1,
                  })}
                >
                  <Text
                    variant="headline"
                    style={[{ fontSize: 18, color: selected ? theme.text : theme.textSecondary }, titleFontPreviewStyle(font.id)]}
                  >
                    {font.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ChoiceGroup>
      </>
    ),
    words: (
      <>
        {wordsFields}
        <ChoiceGroup label="Font">
          <ChoiceChips choices={BODY_FONTS} selected={design.bodyFont} onSelect={(id) => set({ bodyFont: id })} textStyle={bodyFontStyle} />
        </ChoiceGroup>
      </>
    ),
    background: (
      <>
      {placement === "behind" ? (
      <Text variant="footnote" tone="tertiary">
        Your photo fills the background.
      </Text>
    ) : (
      <>
      <ChoiceGroup label="Scene">
        <TileGrid
          items={[{ id: "none", label: "None" }, ...shownScenes(scenesFor(occasion))]}
          renderItem={(option) => (
            <Tile
              key={option.id}
              label={option.label}
              selected={option.id === (scene?.id ?? "none")}
              onPress={() => set(withScene(design, option.id === "none" ? "" : option.id))}
            >
              {option.id === "none" ? (
                <View style={[styles.tileSwatch, { backgroundColor: theme.surfaceAlt, alignItems: "center", justifyContent: "center" }]}>
                  <Icon name="block" size={18} color={theme.textTertiary} />
                </View>
              ) : (
                <Image
                  source={{ uri: `${SITE_URL}${scenePicture(option.id, "small")}` }}
                  style={styles.tileSwatch}
                  contentFit="cover"
                  accessible={false}
                  accessibilityIgnoresInvertColors
                />
              )}
            </Tile>
          )}
        />
        {allScenes ? null : <MoreScenes onPress={() => setAllScenes(true)} />}
      </ChoiceGroup>
      {/* A scene takes the plain background's place. */}
      {scene ? null : <ChoiceGroup label="Background">
        <TileGrid
          items={BACKDROPS}
          renderItem={(option) => {
            const swatch =
              backdropFor(eventBackdrop({ ...design, accent: accent ?? ownAccent ?? "", backdrop: option.id }, value.color, eventType, picture), theme.dark) ??
              theme.background;
            return (
              <Tile
                key={option.id}
                label={backdropLabel(option.id, option.label)}
                selected={design.backdrop === option.id}
                onPress={() => set({ backdrop: option.id })}
              >
                <View
                  style={[styles.tileSwatch, { backgroundColor: swatch, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border }]}
                />
              </Tile>
            );
          }}
        />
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
            {pickBoxes ? (
                <ChoiceGroup label="Boxes">
                  <ChoiceChips
                    choices={SECTION_LAYOUTS}
                    selected={design.sectionLayout}
                    onSelect={(id) => set({ sectionLayout: id })}
                    label={(choice) => boxesLabel(choice.id)}
                  />
                </ChoiceGroup>
            ) : null}
            {hasBoxes ? (
              <>
                <ChoiceGroup label="Edge">
                  <ChoiceChips
                    choices={SECTION_BORDERS}
                    selected={design.sectionBorder}
                    onSelect={(id) => set({ sectionBorder: id })}
                    label={edgeLabel}
                  />
                </ChoiceGroup>
                {/* On a scene or a photo behind it all, the fill stays nearly solid so the sections read (sectionOpacity). */}
                <FillStepper
                  value={fillPercent}
                  min={list && !pickBoxes ? LIST_PICTURE_OPACITY : minSectionOpacity(design, picture)}
                  onChange={(next) => set({ sectionOpacity: next })}
                />
              </>
            ) : null}
          </>
        ) : (
          <Text variant="footnote" tone="tertiary">
            Pick a background to change how the boxes look.
          </Text>
        )}
      </>
    ),
    motion: (
      <>
        <ChoiceGroup label="When a guest opens it">
          <ChoiceChips
            choices={motionsFor(OPENINGS, design, value.pattern, picture)}
            selected={opening}
            onSelect={(id) => {
              set({ opening: id });
              onPlay?.("opening");
            }}
          />
        </ChoiceGroup>
        <ChoiceGroup label={designedTop ? "On the card" : "On the title"}>
          <ChoiceChips
            choices={motionsFor(COVER_MOTIONS, design, value.pattern, picture)}
            selected={coverMotion}
            onSelect={(id) => set({ coverMotion: id })}
          />
        </ChoiceGroup>
        <ChoiceGroup label="After Going or Maybe">
          <ChoiceChips
            choices={motionsFor(REPLY_EFFECTS, design, value.pattern, picture)}
            selected={design.replyEffect === "scene" && !scene ? "confetti" : design.replyEffect}
            onSelect={(id) => {
              set({ replyEffect: id });
              if (id !== "none") onPlay?.("reply");
            }}
          />
        </ChoiceGroup>
        <Text variant="footnote" tone="tertiary">
          Guests whose device asks for less motion see none of this. Some look simpler in the app than on the website.
        </Text>
      </>
    ),
  };

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md }}>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            haptic();
            setView("designs");
          }}
          style={({ pressed }) => [styles.link, { marginLeft: -4, opacity: pressed ? 0.6 : 1 }]}
        >
          <Icon name="chevronLeft" size={14} color={theme.tint} />
          <Text variant="callout" tone="tint" style={{ fontWeight: "600" }}>
            Designs
          </Text>
        </Pressable>
        {chosenStyle ? (
          <Text variant="footnote" tone="tertiary">
            {chosenStyle.label}
          </Text>
        ) : null}
      </View>
      {PARTS.filter((p) => !list || (p.id !== "motion" && (p.id !== "words" || list.hasNote))).map((p) => (
        <PartRow
          key={p.id}
          label={(list && LIST_PART_LABELS[p.id]) ?? p.label}
          summary={summaries[p.id]}
          open={open === p.id}
          onToggle={() => setOpen((was) => (was === p.id ? null : p.id))}
        >
          {bodies[p.id]}
        </PartRow>
      ))}
    </View>
  );
}

/** A list in rows of `size`. */
function rowsOf<T>(items: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size) rows.push(items.slice(i, i + size));
  return rows;
}

const styles = StyleSheet.create({
  link: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44 },
  photo: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: radius.lg, padding: spacing.md },
  photoThumb: { width: 64, height: 64, borderRadius: radius.sm },
  photoBusy: { alignItems: "center", justifyContent: "center", borderRadius: radius.sm, backgroundColor: "rgba(0,0,0,0.25)" },
  addPhoto: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderStyle: "dashed",
  },
  addPhotoIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  lookTile: { flex: 1, gap: 6 },
  // The same height with a background's margin or without, so the rows line up.
  lookFrame: { height: 92, borderRadius: radius.lg, overflow: "hidden" },
  lookInner: { flex: 1, alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: spacing.sm },
  lookPhoto: { height: 44, width: 64, borderRadius: radius.sm },
  check: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  changeAnything: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  part: { borderRadius: radius.lg, overflow: "hidden" },
  partHeader: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  partBody: { gap: spacing.lg, padding: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth },
  stepButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  iconOption: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  tile: { flex: 1, alignItems: "center", gap: 6, padding: 6, borderRadius: radius.md },
  tileSwatch: { width: "100%", aspectRatio: 1, borderRadius: radius.sm, overflow: "hidden" },
});
