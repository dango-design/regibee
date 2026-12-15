// The invitation designer's controls, in tabs. Design is first: a gallery of
// ready-made designs, scenes and cards together, with the host's own photo as
// one of them. Picking one is enough. Right under it is what that design is
// made of: the background, the card, the photo, the buttons' color and the
// boxes. Those change what each other can be, so they sit together. Words,
// Sections and Animation each have a tab. The preview outlines what the host is
// changing (onPartChange, and InvitationPreview's highlight).
// The website's InvitationDesigner (src/components/invitation-designer.tsx),
// with the same choices (@shared/event-design), words and order.
//
// The event form holds the values and the fields it shares with the rest of
// the form (the name, who's hosting, the message and the section order), and
// passes those in.
//
// With `list`, it designs a registry's or a wishlist's page instead
// (../list-designer.tsx): the same designs, without what only an invitation
// has. The website's `list` option works the same.

import { Image } from "expo-image";
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { normalizeThemeColor, THEME_COLOR_PRESETS } from "@shared/event-colors";
import {
  accentColor,
  BACKDROPS,
  bandIcon,
  BODY_FONTS,
  CARD_FRAMES,
  CARD_SHAPES,
  COVER_MOTIONS,
  COVERS,
  DEFAULT_EVENT_PATTERN,
  DEFAULT_TITLE_FONT,
  DESIGN_KINDS,
  designInUse,
  EVENT_ICONS,
  eventBackdrop,
  eventOccasion,
  eventPattern,
  firstDesigns,
  GALLERY_SIZE,
  galleryDesigns,
  hasColoredCover,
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
  SCENE_MOTIONS,
  sceneAccent,
  SCENES_SHOWN,
  SECTION_BORDERS,
  SECTION_LAYOUTS,
  SECTION_OPACITY_STEP,
  sectionOpacity,
  styleAccent,
  styleLook,
  TITLE_FONTS,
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
import { Button, Chip, haptic, SwitchRow, Text } from "@/components/ui";
import { SITE_URL } from "@/lib/supabase";
import { radius, spacing, useTheme } from "@/lib/theme";
import { bodyFontStyle, titleFontPreviewStyle, titleFontStyle } from "@/lib/title-fonts";

type TabId = "design" | "words" | "sections" | "motion";

const TABS: { id: TabId; label: string }[] = [
  { id: "design", label: "Design" },
  { id: "words", label: "Words" },
  { id: "sections", label: "Sections" },
  { id: "motion", label: "Animation" },
];

// A list's page has no sections to arrange and nothing that plays, and its
// words are edited in its settings. Only their fonts are picked here.
const LIST_TABS: { id: TabId; label: string }[] = [
  { id: "design", label: "Design" },
  { id: "words", label: "Fonts" },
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

/** How many patterns a card shows before "More patterns". */
const PATTERNS_SHOWN = 12;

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
 * The photo, in its row: a button to add one, or the photo with Change and
 * Remove. Where it goes (on top, behind it all or in a frame) is picked under
 * it.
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
                { textAlign: "center", fontSize: small ? 13 : 17, color: "#FFFFFF", textShadowColor: "rgba(0, 0, 0, 0.5)", textShadowRadius: 4 },
                titleFontPreviewStyle(style.font),
              ]}
            >
              {name}
            </Text>
          </View>
        ) : placement === "top" ? (
          <View style={styles.lookInner}>
            <Image source={{ uri: picture! }} style={small ? styles.lookPhotoSmall : styles.lookPhoto} contentFit="cover" accessibilityIgnoresInvertColors />
            <Text variant={small ? "caption" : "callout"} numberOfLines={1} style={[{ fontWeight: "600" }, titleFontStyle(style.font)]}>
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
                style={{ width: small ? 24 : 32, height: small ? 24 : 32, borderRadius: 16, borderWidth: 2, borderColor: theme.surface }}
                contentFit="cover"
                accessibilityIgnoresInvertColors
              />
            ) : null}
            <Text
              variant="headline"
              numberOfLines={placement === "frame" ? 1 : 2}
              style={[{ textAlign: "center", fontSize: small ? (placement === "frame" ? 11 : 13) : placement === "frame" ? 15 : 17 }, titleFontPreviewStyle(style.font)]}
            >
              {name}
            </Text>
          </BandCard>
        )}
        {selected ? <Chosen /> : null}
      </View>
      <Text variant="footnote" numberOfLines={1} style={{ fontWeight: "500" }}>
        {style.label}
      </Text>
    </Pressable>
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
  const theme = useTheme();
  const scene = eventScene(style.look?.scene);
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
        <SmallScene scene={scene} title={title} font={style.font} fontSize={small ? 13 : 17} />
        {selected ? <Chosen /> : null}
      </View>
      <Text variant="footnote" numberOfLines={1} style={{ fontWeight: "500" }}>
        {style.label}
      </Text>
    </Pressable>
  );
}

/** The host's own photo as a design: it fills the page behind the words. Without a photo yet, it asks for one. */
function PhotoTile({
  picture,
  title,
  font,
  uploading,
  selected,
  onPick,
}: {
  picture: string | null;
  title: string;
  font: string;
  uploading: boolean;
  selected: boolean;
  onPick: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Your photo"
      accessibilityState={{ selected, busy: uploading }}
      disabled={uploading}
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
            borderWidth: selected || !picture ? 2 : 1,
            borderStyle: picture ? "solid" : "dashed",
            borderColor: selected ? theme.tint : theme.border,
          },
        ]}
      >
        <View style={styles.lookInner}>
          {picture ? (
            <>
              <Image source={{ uri: picture }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityIgnoresInvertColors />
              <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0, 0, 0, 0.4)" }]} />
              <Text
                variant="headline"
                numberOfLines={2}
                style={[
                  { textAlign: "center", fontSize: 13, color: "#FFFFFF", textShadowColor: "rgba(0, 0, 0, 0.5)", textShadowRadius: 4 },
                  titleFontPreviewStyle(font),
                ]}
              >
                {title.trim() || "Your event"}
              </Text>
            </>
          ) : uploading ? (
            <ActivityIndicator color={theme.tint} />
          ) : (
            <Icon name="imageAdd" size={20} color={theme.tint} />
          )}
        </View>
        {selected ? <Chosen /> : null}
      </View>
      <Text variant="footnote" numberOfLines={1} style={{ fontWeight: "500" }}>
        Your photo
      </Text>
    </Pressable>
  );
}

/** Tiles in rows of `across`, each the same width. */
function TileRows({ label, across, tiles }: { label: string; across: number; tiles: ReactElement[] }) {
  return (
    <View accessibilityLabel={label} style={{ gap: spacing.md }}>
      {rowsOf(tiles, across).map((row) => (
        <View key={row.map((tile) => tile.key).join()} style={{ flexDirection: "row", gap: spacing.md }}>
          {row}
          {Array.from({ length: across - row.length }, (_, i) => (
            <View key={i} style={{ flex: 1 }} />
          ))}
        </View>
      ))}
    </View>
  );
}

/** A link that shows the rest of a long group of choices. */
function More({ label, onPress }: { label: string; onPress: () => void }) {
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
        {label}
      </Text>
      <Icon name="chevronDown" size={14} color={theme.tint} />
    </Pressable>
  );
}

/** One thing to change on the design: a small picture of it, its name and what it's set to, opening to its choices. */
function LookRow({
  label,
  summary,
  swatch,
  open,
  last,
  onToggle,
  children,
}: {
  label: string;
  summary: string;
  swatch: ReactNode;
  open: boolean;
  last: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={{ borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: theme.border }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${summary}`}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          haptic();
          onToggle();
        }}
        style={({ pressed }) => [styles.rowHeader, { backgroundColor: pressed ? theme.surfaceAlt : theme.surface }]}
      >
        <View style={[styles.rowSwatch, { borderColor: theme.border }]}>{swatch}</View>
        <Text variant="callout" style={{ fontWeight: "600" }}>
          {label}
        </Text>
        <Text variant="footnote" tone="tertiary" numberOfLines={1} style={{ flex: 1, textAlign: "right" }}>
          {summary}
        </Text>
        <Icon name={open ? "chevronUp" : "chevronDown"} size={16} color={theme.textTertiary} />
      </Pressable>
      {open ? <View style={styles.rowBody}>{children}</View> : null}
    </View>
  );
}

/** A grid of square tiles, four to a row unless `across` says otherwise, like the patterns and backgrounds. */
function TileGrid<T extends { id: string }>({
  items,
  renderItem,
  across = 4,
}: {
  items: T[];
  renderItem: (item: T) => ReactNode;
  across?: number;
}) {
  return (
    <View style={{ gap: spacing.sm }}>
      {rowsOf(items, across).map((row) => (
        <View key={row.map((item) => item.id).join()} style={{ flexDirection: "row", gap: spacing.sm }}>
          {row.map(renderItem)}
          {/* Keeps the last row's tiles the same width as the others. */}
          {Array.from({ length: across - row.length }, (_, i) => (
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
  /** The order of the sections, and which show. */
  sectionsField: ReactNode;
  /** The part being changed, for the preview to outline, or null for none. */
  onPartChange?: (part: InvitationPart | null) => void;
  /** Play the opening or the reply effect in the preview, after the host picks one. */
  onPlay?: (what: "opening" | "reply") => void;
}) {
  const theme = useTheme();
  const [tab, setTab] = useState<TabId>("design");
  const [browsing, setBrowsing] = useState(false);
  // All designs start on the ones that suit the event.
  const occasion = list ? list.occasion : eventOccasion(eventType);
  const [kind, setKind] = useState(occasion);
  const [open, setOpen] = useState<LookRowId | null>(null);
  // Which words are being changed, for the outline.
  const [words, setWords] = useState<"title" | "words">("title");
  const [allScenes, setAllScenes] = useState(false);
  const [allPatterns, setAllPatterns] = useState(false);
  // What it looked like when the designer opened, to go back to after trying others.
  const [start] = useState(() => ({ value, design }));
  const [lastPicked, setLastPicked] = useState<InvitationStyle | null>(null);
  // "Your photo" in the gallery asked for a photo, so the photo goes behind it all once it's here.
  const photoAsDesign = useRef(false);

  // Another screen of controls starts at its top, not where this one was scrolled to.
  const scrollToTop = useStudioScrollToTop();
  const show = (change: () => void) => {
    haptic();
    change();
    requestAnimationFrame(scrollToTop);
  };

  const part = tab === "design" ? (open && !browsing ? ROW_PARTS[open] : null) : tab === "words" ? words : tab;
  useEffect(() => {
    onPartChange?.(part);
  }, [part, onPartChange]);

  useEffect(() => {
    if (!picture || !photoAsDesign.current) return;
    photoAsDesign.current = false;
    onDesignChange({ ...design, photoPlacement: "behind" });
  }, [picture, design, onDesignChange]);

  const colors = useInvitationColors(value.color, eventType);
  const iconId = list ? listCoverIcon(design, list.icon) : bandIcon(design, eventType);
  // Where a photo goes when it isn't the design itself.
  const photoHome: PhotoPlacement = list ? "frame" : "top";
  const set = (next: Partial<EventDesign>) => onDesignChange({ ...design, ...next });
  const pick = (style: InvitationStyle) => {
    setLastPicked(style);
    onChange({ color: style.color, pattern: style.pattern, font: style.font });
    const next = withStyle(design, style);
    // A photo behind it all would cover the design just picked, so it moves.
    if (next.photoPlacement === "behind") next.photoPlacement = photoHome;
    // The buttons always take the design's color. A list with no accent saved
    // draws it by itself (defaultAccent). An invitation saves it, since older
    // app builds and emails read what's saved.
    onDesignChange({ ...next, accent: list ? "" : styleAccent(style) });
    onPlay?.("opening");
  };

  const color = normalizeThemeColor(value.color);
  const colorName = color ? (THEME_COLOR_PRESETS.find((p) => p.color === color)?.label ?? "Custom color") : "Default color";
  const patternName = eventPattern(value.pattern || DEFAULT_EVENT_PATTERN).label;
  const backdrop = BACKDROPS.find((b) => b.id === design.backdrop) ?? BACKDROPS[0];
  // Where the photo goes, or null without one. Behind it all there's no
  // designed cover, and the photo is the background. In a frame, the cover stays.
  // Without a designed cover there's nothing in the cover's color, so there's no
  // Card row, and a "Match" background follows the accent instead.
  const placement = photoPlacement(design, picture);
  const designedTop = hasColoredCover(design, picture);
  const backdropLabel = (id: string, label: string) => (id === "match" ? (designedTop ? "Match card" : "Match buttons") : label);
  const accent = accentColor(design);
  // With none picked, a list's accent is its scene's or its card's own. An invitation's is Regibee's teal.
  const ownAccent = list ? defaultAccent({ ...value, design }) : null;
  const accentName = accent ? (THEME_COLOR_PRESETS.find((p) => p.color === accent)?.label ?? "Custom color") : null;
  const placementLabel = PHOTO_PLACEMENTS.find((p) => p.id === placement)?.label;
  // The scene behind it all, and whether the host can choose a card or none.
  const scene = invitationScene(design, picture);
  const canDropCard = hasDesignedCover(design, picture);
  const opening = playedOpening(design, value.pattern, picture);
  const coverMotion = playedCoverMotion(design, value.pattern, picture);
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
  const hasStart =
    !matchingStyle(start.value, start.design) &&
    start.design.photoPlacement !== "behind" &&
    (Boolean(list) || !isDefaultDesign(start.value, start.design));
  const onStart = hasStart && JSON.stringify([value, design]) === JSON.stringify([start.value, start.design]);
  const designs = galleryDesigns(occasion);
  const basedOn = designInUse(value, design, lastPicked);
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
        accent={styleAccent(style)}
        small={small}
        selected={selected}
        onPick={onPick}
      />
    );

  // The scenes that suit the event, and the rest behind a button. One picked from the rest still shows.
  const shownScenes = scenesFor(occasion).filter((s, i) => allScenes || i < SCENES_SHOWN || s.id === design.scene);
  const patterns = patternsFor(occasion);
  const patternId = value.pattern || DEFAULT_EVENT_PATTERN;
  const shownPatterns = patterns.filter((p, i) => allPatterns || i < PATTERNS_SHOWN || p.id === patternId);

  // The background is one choice: the photo, a scene or a plain color. Picking
  // a scene or a color moves a photo that's behind it all out of the way.
  const photoBehind = placement === "behind";
  const pickBackground = (next: EventDesign) => onDesignChange(photoBehind ? { ...next, photoPlacement: photoHome } : next);
  // The buttons take the scene's color, whatever it was before. A list draws it by itself (defaultAccent).
  const pickScene = (id: string) => pickBackground({ ...withScene(design, id), accent: list ? "" : sceneAccent(id) });
  const sceneImage = (id: string) => `${SITE_URL}${scenePicture(id, "small")}`;
  const picked = (uri: string) => (
    <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} accessibilityIgnoresInvertColors />
  );
  const plainColor = (option: string) =>
    backdropFor(
      eventBackdrop(
        { ...design, accent: accent ?? ownAccent ?? "", cover: design.scene ? "card" : design.cover, backdrop: option },
        value.color,
        eventType,
        picture,
      ),
      theme.dark,
    ) ?? theme.background;

  const rows: { id: LookRowId; label: string; summary: string; swatch: ReactNode; body: ReactNode }[] = [];
  rows.push({
    id: "background",
    label: "Background",
    summary: photoBehind ? "Your photo" : scene ? scene.label : backdropLabel(backdrop.id, backdrop.label),
    swatch: photoBehind ? (
      picked(picture!)
    ) : scene ? (
      picked(sceneImage(scene.id))
    ) : (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: plainColor(backdrop.id) }]} />
    ),
    body: (
      <>
        <ChoiceGroup label="Plain">
          <TileGrid
            items={BACKDROPS}
            renderItem={(option) => (
              <Tile
                key={option.id}
                label={backdropLabel(option.id, option.label)}
                selected={!photoBehind && !scene && design.backdrop === option.id}
                onPress={() => pickBackground({ ...(design.scene ? withScene(design, "") : design), backdrop: option.id })}
              >
                <View
                  style={[
                    styles.tileSwatch,
                    styles.wideSwatch,
                    { backgroundColor: plainColor(option.id), borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border },
                  ]}
                />
              </Tile>
            )}
          />
        </ChoiceGroup>
        <ChoiceGroup label="Scene">
          <TileGrid
            across={3}
            items={[...(picture ? [{ id: "photo", label: "Your photo" }] : []), ...shownScenes]}
            renderItem={(option) => (
              <Tile
                key={option.id}
                label={option.label}
                selected={option.id === "photo" ? photoBehind : option.id === scene?.id}
                onPress={() => (option.id === "photo" ? set({ photoPlacement: "behind" }) : pickScene(option.id))}
              >
                <Image
                  source={{ uri: option.id === "photo" ? picture! : sceneImage(option.id) }}
                  style={[styles.tileSwatch, styles.wideSwatch]}
                  contentFit="cover"
                  accessible={false}
                  accessibilityIgnoresInvertColors
                />
              </Tile>
            )}
          />
          {allScenes ? null : <More label="More scenes" onPress={() => setAllScenes(true)} />}
        </ChoiceGroup>
      </>
    ),
  });
  // A photo on top or behind it all takes the card's place.
  if (canDropCard || hasShape) {
    rows.push({
      id: "card",
      label: "Card",
      summary: designedTop ? `${colorName} · ${patternName}` : canDropCard ? "No card" : "Your photo",
      swatch: designedTop ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.fill }]}>
          <View style={[StyleSheet.absoluteFill, { opacity: 0.5 }]}>
            <BandPattern patternId={patternId} color={colors.ink} />
          </View>
        </View>
      ) : (
        <Icon name="block" size={16} color={theme.textTertiary} />
      ),
      body: (
        <>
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
                items={shownPatterns}
                renderItem={(option) => (
                  <Tile
                    key={option.id}
                    label={option.label}
                    selected={patternId === option.id}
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
              {shownPatterns.length < patterns.length ? <More label="More patterns" onPress={() => setAllPatterns(true)} /> : null}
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
        </>
      ),
    });
  }
  rows.push({
    id: "photo",
    label: "Photo",
    summary: picture ? (placementLabel ?? "") : "None",
    swatch: picture ? picked(picture) : <Icon name="imageAdd" size={16} color={theme.textTertiary} />,
    body: (
      <>
        <PhotoSlot
          picture={picture}
          uploading={uploading}
          error={pictureError}
          onAdd={() => {
            // Adding one here puts it on the design, even after a photo picked as the design was cancelled.
            photoAsDesign.current = false;
            onAddPicture();
          }}
          onRemove={onRemovePicture}
        />
        {picture ? (
          <ChoiceGroup label="Where it goes">
            <PhotoPlacementField value={design.photoPlacement} onChange={(next) => set({ photoPlacement: next })} picture={picture} />
          </ChoiceGroup>
        ) : null}
      </>
    ),
  });
  const matchesDesign = accent ? basedOn !== null && accent === styleAccent(basedOn) : ownAccent !== null;
  rows.push({
    id: "button",
    label: "Buttons",
    summary: matchesDesign ? "Match the design" : (accentName ?? "Regibee teal"),
    swatch: <View style={{ width: 32, height: 16, borderRadius: 8, backgroundColor: accent ?? ownAccent ?? theme.tint }} />,
    body: (
      <ThemeColorField
        label="Button color"
        noneLabel="Default"
        hint={list ? "The progress bar too." : "The countdown too."}
        noneColor={ownAccent}
        value={design.accent}
        onChange={(next) => set({ accent: next })}
      />
    ),
  });
  if (onBackground) {
    const layout = list && hasBoxes ? "sheet" : design.sectionLayout;
    rows.push({
      id: "boxes",
      label: list ? "Gifts" : "Boxes",
      summary: hasBoxes ? `${boxesLabel(layout)} · ${fillPercent}% fill` : boxesLabel(layout),
      swatch: (
        <View style={{ width: 22, gap: layout === "sheet" ? 1 : 4 }}>
          {[0, 1].map((box) => (
            <View
              key={box}
              style={{ height: 10, borderRadius: layout === "sheet" ? 1 : 3, backgroundColor: theme.textTertiary, opacity: 0.7 }}
            />
          ))}
        </View>
      ),
      body: (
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
      ),
    });
  }

  const gallery = firstDesigns(designs, GALLERY_SIZE - 1 - (hasStart ? 1 : 0), pickedId);
  // The event's own kind goes first.
  const kinds = [...DESIGN_KINDS.filter((k) => k.id === occasion), ...DESIGN_KINDS.filter((k) => k.id !== occasion)];

  const bodies: Record<TabId, ReactNode> = {
    design: browsing ? (
      <View style={{ gap: spacing.md }}>
        <View style={styles.heading}>
          <Text variant="headline" accessibilityRole="header">
            All designs
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => show(() => setBrowsing(false))}
            style={({ pressed }) => [styles.link, { marginVertical: -spacing.sm, opacity: pressed ? 0.6 : 1 }]}
          >
            <Icon name="chevronLeft" size={14} color={theme.tint} />
            <Text variant="callout" tone="tint" style={{ fontWeight: "600" }}>
              Back
            </Text>
          </Pressable>
        </View>
        <View accessibilityLabel="Show designs for" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <Chip label="All" selected={kind === null} onPress={() => setKind(null)} />
          {kinds.map((k) => (
            <Chip key={k.id} label={k.label} selected={kind === k.id} onPress={() => setKind(k.id)} />
          ))}
        </View>
        <TileRows
          label="Designs"
          across={2}
          tiles={designs.filter((style) => !kind || style.suits?.includes(kind)).map((style) => tile(style, false))}
        />
      </View>
    ) : (
      <View style={{ gap: spacing.xxl }}>
        <View style={{ gap: spacing.md }}>
          <Text variant="headline" accessibilityRole="header">
            Pick a design
          </Text>
          <TileRows
            label="Designs"
            across={3}
            tiles={[
              ...(hasStart
                ? [
                    tile(
                      { id: "start", label: "Current design", ...start.value, look: start.design },
                      true,
                      pickedId === "start",
                      () => {
                        onChange(start.value);
                        onDesignChange(start.design);
                      },
                    ),
                  ]
                : []),
              ...gallery.map((style) => tile(style, true)),
              <PhotoTile
                key="photo"
                picture={picture}
                title={title}
                font={value.font}
                uploading={uploading}
                selected={pickedId === "photo"}
                onPick={() => {
                  if (picture) return set({ photoPlacement: "behind" });
                  photoAsDesign.current = true;
                  onAddPicture();
                }}
              />,
            ]}
          />
          {pictureError && open !== "photo" ? (
            <Text variant="footnote" tone="danger">
              {pictureError}
            </Text>
          ) : null}
          <Button title={`See all ${designs.length} designs`} variant="secondary" onPress={() => show(() => setBrowsing(true))} />
        </View>
        <View style={{ gap: spacing.md }}>
          <View style={styles.heading}>
            <Text variant="headline" accessibilityRole="header">
              Make it yours
            </Text>
            {edited ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  haptic();
                  pick(basedOn);
                }}
                style={({ pressed }) => [styles.link, { marginVertical: -spacing.sm, opacity: pressed ? 0.6 : 1 }]}
              >
                <Text variant="callout" tone="tint" style={{ fontWeight: "600" }}>
                  Reset
                </Text>
              </Pressable>
            ) : null}
          </View>
          <View style={[styles.rows, { borderColor: theme.border, backgroundColor: theme.surface }]}>
            {rows.map((row, i) => (
              <LookRow
                key={row.id}
                label={row.label}
                summary={row.summary}
                swatch={row.swatch}
                open={open === row.id}
                last={i === rows.length - 1}
                onToggle={() => setOpen((was) => (was === row.id ? null : row.id))}
              >
                {row.body}
              </LookRow>
            ))}
          </View>
        </View>
      </View>
    ),
    words: (
      <View style={{ gap: spacing.xxl }}>
        <View style={{ gap: spacing.lg }} onTouchStart={() => setWords("title")}>
          {titleField}
        <ChoiceGroup label={list ? "Title" : "Font"}>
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
        </View>
        {list && !list.hasNote ? null : <View style={{ gap: spacing.lg }} onTouchStart={() => setWords("words")}>
          {wordsFields}
        <ChoiceGroup label={list ? "Note" : "Font"}>
          <ChoiceChips choices={BODY_FONTS} selected={design.bodyFont} onSelect={(id) => set({ bodyFont: id })} textStyle={bodyFontStyle} />
        </ChoiceGroup>
        </View>}
      </View>
    ),
    sections: (
      <View style={{ gap: spacing.lg }}>
        {sectionsField}
        <SwitchRow label="Show a countdown" value={design.countdown} onValueChange={(on) => set({ countdown: on })} />
      </View>
    ),
    motion: (
      <>
        {scene ? (
          <ChoiceGroup label="In the background">
            <ChoiceChips
              choices={SCENE_MOTIONS}
              selected={design.sceneMotion ? "moving" : "still"}
              onSelect={(id) => set({ sceneMotion: id === "moving" })}
            />
          </ChoiceGroup>
        ) : null}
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
        <ChoiceGroup label='After a guest RSVPs "Going" or "Maybe"'>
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
    <View style={{ gap: spacing.xl }}>
      <View accessibilityRole="tablist" style={[styles.tabs, { borderBottomColor: theme.border }]}>
        {(list ? LIST_TABS : TABS).map((t) => {
          const selected = t.id === tab;
          return (
            <Pressable
              key={t.id}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => show(() => setTab(t.id))}
              style={[styles.tab, { borderBottomColor: selected ? theme.tint : "transparent" }]}
            >
              <Text variant="callout" tone={selected ? "primary" : "tertiary"} style={{ fontWeight: "600" }}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {tab === "motion" ? <View style={{ gap: spacing.lg }}>{bodies.motion}</View> : bodies[tab]}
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
  lookFrame: { aspectRatio: 1.6, borderRadius: radius.lg, overflow: "hidden" },
  lookInner: { flex: 1, alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: spacing.sm },
  lookPhotoSmall: { height: 30, width: 44, borderRadius: radius.sm },
  lookPhoto: { height: 44, width: 64, borderRadius: radius.sm },
  check: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
  // Reaches the sides and the top of the controls, over their padding (InvitationStudio).
  tabs: {
    flexDirection: "row",
    gap: spacing.xl,
    marginTop: -spacing.lg,
    marginHorizontal: -spacing.lg,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tab: { minHeight: 48, justifyContent: "center", borderBottomWidth: 2 },
  rows: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  rowHeader: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, minHeight: 56 },
  rowSwatch: {
    width: 48,
    height: 36,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  rowBody: { gap: spacing.lg, paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  stepButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  iconOption: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  tile: { flex: 1, alignItems: "center", gap: 6, padding: 6, borderRadius: radius.md },
  wideSwatch: { aspectRatio: 1.6 },
  tileSwatch: { width: "100%", aspectRatio: 1, borderRadius: radius.sm, overflow: "hidden" },
});
