// The invitation's look in the event form, as one section: a preview of the
// invitation's top, ready-made styles, and Customize, which opens the color,
// the pattern on the band, the fonts, the band's shape and frame, the
// background and the countdown. A style sets all of them but the countdown.
// The website's InvitationDesignField (src/components/invitation-design-field.tsx),
// with the same choices (@shared/event-design) and words.
//
// The preview draws the band as the invitation does (InvitationHero in
// src/components/invitation/details.tsx): the pattern in white over the color.
// The pattern tiles draw it in the band's ink instead, so the shapes show on
// any color.

import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { normalizeThemeColor, themeColors } from "@shared/event-colors";
import {
  BACKDROPS,
  bandIcon,
  BODY_FONTS,
  CARD_FRAMES,
  CARD_SHAPES,
  DEFAULT_EVENT_PATTERN,
  DEFAULT_TITLE_FONT,
  EVENT_ICONS,
  eventBackdrop,
  eventPattern,
  eventPatternsFor,
  matchingStyle,
  SECTION_BORDERS,
  SECTION_LAYOUTS,
  SECTION_OPACITY_STEP,
  STYLES_SHOWN,
  stylesFor,
  TITLE_FONTS,
  withStyle,
  type DesignChoice,
  type EventDesign,
} from "@shared/event-design";
import type { EventType } from "@shared/events";

import { BandPattern } from "@/components/band-pattern";
import { PhotoPlacementField } from "@/components/event/photo-placement-field";
import { ThemeColorField } from "@/components/event/theme-color-field";
import { Icon } from "@/components/icon";
import { BandCard, backdropFor } from "@/components/invitation/band-card";
import { useInvitationColors } from "@/components/invitation/colors";
import { eventIconName } from "@/components/invitation/event-icon";
import { SectionSurfaceProvider, useSectionBox } from "@/components/invitation/section-surface";
import { haptic, SwitchRow, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";
import { bodyFontStyle, titleFontPreviewStyle, titleFontStyle } from "@/lib/title-fonts";

export interface InvitationDesign {
  /** The band's color: "" for the occasion's, or "#rrggbb". */
  color: string;
  /** A pattern id from src/lib/list-headers.ts. */
  pattern: string;
  /** A font id from src/lib/event-design.ts. */
  font: string;
}

/** Nothing picked yet: the occasion's color, dots and the app's font, and none of the rest. */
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

/** A row of choices as chips with words, like the fonts. */
function ChoiceChips({
  choices,
  selected,
  onSelect,
  textStyle,
}: {
  choices: DesignChoice[];
  selected: string;
  onSelect: (id: string) => void;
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
            accessibilityLabel={option.label}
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
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Label({ children, hint }: { children: string; hint?: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
        {children}
      </Text>
      {hint ? (
        <Text variant="footnote" tone="tertiary">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

/** A check in the corner of the chosen choice. */
function Chosen() {
  const theme = useTheme();
  return (
    <View style={[styles.check, { backgroundColor: theme.tint }]}>
      <Icon name="check" size={11} color={theme.onTint} weight="bold" />
    </View>
  );
}

/** One section with placeholder lines, in the host's look, for the preview. */
function PreviewSection({ widths }: { widths: `${number}%`[] }) {
  const theme = useTheme();
  const box = useSectionBox();
  return (
    <View style={[{ gap: 6 }, box, { padding: spacing.md }]}>
      {widths.map((width) => (
        <View key={width} style={{ height: 6, width, borderRadius: 3, backgroundColor: theme.border }} />
      ))}
    </View>
  );
}

/** Opacity in steps, with minus and plus buttons. React Native has no slider of its own. */
function OpacityStepper({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const theme = useTheme();
  const step = (by: number) => {
    const next = Math.min(100, Math.max(0, value + by));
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
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Opacity"
      accessibilityValue={{ min: 0, max: 100, now: value, text: `${value}%` }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(event) => step(event.nativeEvent.actionName === "increment" ? SECTION_OPACITY_STEP : -SECTION_OPACITY_STEP)}
      style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}
    >
      {button("minus", "Less opaque", -SECTION_OPACITY_STEP, value <= 0)}
      <Text variant="headline" style={{ minWidth: 56, textAlign: "center", fontVariant: ["tabular-nums"] }}>
        {value}%
      </Text>
      {button("add", "More opaque", SECTION_OPACITY_STEP, value >= 100)}
    </View>
  );
}

/**
 * The invitation's top in the host's look: the band with its icon and the
 * event's name, on the background with two sections when there is one. The
 * field shows it over the styles, and the event form beside its "Design
 * invitation" button.
 */
export function InvitationTopPreview({
  eventType,
  title,
  value,
  design,
}: {
  eventType: EventType;
  title: string;
  value: InvitationDesign;
  design: EventDesign;
}) {
  const theme = useTheme();
  const colors = useInvitationColors(value.color, eventType);
  const backdrop = backdropFor(eventBackdrop(design, value.color, eventType), theme.dark);
  const iconId = bandIcon(design, eventType);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Preview of the invitation's top"
      style={backdrop ? { backgroundColor: backdrop, padding: spacing.lg, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border } : null}
    >
      <BandCard
        fill={colors.fill}
        ink={colors.ink}
        patternId={eventPattern(value.pattern).id}
        shape={design.shape}
        frame={design.frame}
        style={styles.preview}
      >
        {iconId ? (
          <View style={[styles.previewIcon, { backgroundColor: theme.surface }]}>
            <Icon name={eventIconName(iconId)} size={20} color={colors.ink} />
          </View>
        ) : null}
        <Text variant="title" numberOfLines={2} style={[{ textAlign: "center" }, titleFontStyle(value.font)]}>
          {title.trim() || "Your event"}
        </Text>
      </BandCard>
      {backdrop ? (
        <View style={{ marginTop: spacing.md }}>
          <SectionSurfaceProvider design={design} gap={spacing.sm}>
            <PreviewSection widths={["66%", "50%"]} />
            <PreviewSection widths={["50%", "75%"]} />
          </SectionSurfaceProvider>
        </View>
      ) : null}
    </View>
  );
}

export function InvitationDesignField({
  eventType,
  title,
  value,
  onChange,
  design,
  onDesignChange,
  hasPicture,
  picture = null,
  hideLabel = false,
}: {
  eventType: EventType;
  /** The event's name, for the preview. */
  title: string;
  value: InvitationDesign;
  onChange: (value: InvitationDesign) => void;
  /** The rest of the design: the background, the band's shape and frame, the font of its other words and the countdown. */
  design: EventDesign;
  onDesignChange: (design: EventDesign) => void;
  /** The host uploaded a picture. */
  hasPicture: boolean;
  /** The picture itself, for the small pictures of where it goes. */
  picture?: string | null;
  /** The invitation designer heads the field "Look" itself. */
  hideLabel?: boolean;
}) {
  const theme = useTheme();
  // A design of the host's own starts with Customize open, so they see what they picked.
  const chosenStyle = matchingStyle(value, design);
  const [customizing, setCustomizing] = useState(() => !chosenStyle && !isDefault(value, design));
  // The styles that suit the event come first. The rest wait behind "More
  // styles", unless the chosen one is among them.
  const allStylesList = stylesFor(eventType);
  const [allStyles, setAllStyles] = useState(
    () => Boolean(chosenStyle) && allStylesList.indexOf(chosenStyle!) >= STYLES_SHOWN
  );
  const shownStyles = allStyles ? allStylesList : allStylesList.slice(0, STYLES_SHOWN);
  const colors = useInvitationColors(value.color, eventType);
  const patterns = eventPatternsFor(eventType);
  const iconId = bandIcon(design, eventType);
  const set = (next: Partial<EventDesign>) => onDesignChange({ ...design, ...next });

  return (
    <View style={{ gap: spacing.md }}>
      {hideLabel ? null : <Label>Look</Label>}

      {/* With a photo: on top in place of this top, behind it all, or in a frame on it. */}
      {hasPicture && picture ? (
        <View style={{ gap: spacing.sm }}>
          <Label>Photo</Label>
          <PhotoPlacementField value={design.photoPlacement} onChange={(photoPlacement) => set({ photoPlacement })} picture={picture} />
        </View>
      ) : null}

      <InvitationTopPreview eventType={eventType} title={title} value={value} design={design} />

      <View accessibilityLabel="Style" style={styles.grid}>
        {shownStyles.map((style) => {
          const selected = chosenStyle?.id === style.id;
          return (
            <Pressable
              key={style.id}
              accessibilityRole="button"
              accessibilityLabel={style.label}
              accessibilityState={{ selected }}
              onPress={() => {
                haptic();
                onChange({ color: style.color, pattern: style.pattern, font: style.font });
                onDesignChange(withStyle(design, style));
              }}
              style={({ pressed }) => [
                styles.style,
                {
                  borderWidth: selected ? 2 : 1,
                  borderColor: selected ? theme.tint : theme.border,
                  backgroundColor: themeColors(style.color).fill,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <View style={[StyleSheet.absoluteFill, { opacity: 0.7 }]}>
                <BandPattern patternId={style.pattern} color="#FFFFFF" />
              </View>
              {/* Always a light fill, so the name keeps a dark color in dark mode too. */}
              <Text variant="headline" style={[{ color: "#231b18", fontSize: 18 }, titleFontPreviewStyle(style.font)]}>
                {style.label}
              </Text>
              {selected ? <Chosen /> : null}
            </Pressable>
          );
        })}
      </View>

      {allStylesList.length > STYLES_SHOWN ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            haptic();
            setAllStyles((all) => !all);
          }}
          style={styles.customize}
        >
          <Text variant="callout" tone="tint" style={{ fontWeight: "600" }}>
            {allStyles ? "Fewer styles" : "More styles"}
          </Text>
        </Pressable>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: customizing }}
        onPress={() => {
          haptic();
          setCustomizing((open) => !open);
        }}
        style={styles.customize}
      >
        <Text variant="callout" tone="tint" style={{ fontWeight: "600" }}>
          Customize
        </Text>
        <Icon name={customizing ? "chevronUp" : "chevronDown"} size={14} color={theme.tint} />
      </Pressable>

      {customizing ? (
        <View style={[styles.panel, { borderColor: theme.border }]}>
          <ThemeColorField value={value.color} onChange={(next) => onChange({ ...value, color: next })} />

          <View style={{ gap: spacing.sm }}>
            <Label>Icon</Label>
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
          </View>

          <View style={{ gap: spacing.sm }}>
            <Label>Pattern</Label>
            {rowsOf(patterns, 4).map((row) => (
              <View key={row.map((p) => p.id).join()} style={{ flexDirection: "row", gap: spacing.sm }}>
                {row.map((pattern) => {
                  const selected = (value.pattern || DEFAULT_EVENT_PATTERN) === pattern.id;
                  return (
                    <Pressable
                      key={pattern.id}
                      accessibilityRole="button"
                      accessibilityLabel={pattern.label}
                      accessibilityState={{ selected }}
                      onPress={() => {
                        haptic();
                        onChange({ ...value, pattern: pattern.id });
                      }}
                      style={({ pressed }) => [
                        styles.patternOption,
                        {
                          borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
                          borderColor: selected ? theme.tint : theme.border,
                          backgroundColor: selected ? theme.tintSoft : "transparent",
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                    >
                      <View style={[styles.patternTile, { backgroundColor: colors.fill }]}>
                        <View style={[StyleSheet.absoluteFill, { opacity: 0.6 }]}>
                          <BandPattern patternId={pattern.id} color={colors.ink} />
                        </View>
                      </View>
                      <Text
                        variant="caption"
                        tone={selected ? "primary" : "secondary"}
                        numberOfLines={2}
                        style={{ textAlign: "center", fontWeight: selected ? "700" : "500" }}
                      >
                        {pattern.label}
                      </Text>
                    </Pressable>
                  );
                })}
                {/* Keeps the last row's tiles the same width as the others. */}
                {Array.from({ length: 4 - row.length }, (_, i) => (
                  <View key={i} style={{ flex: 1 }} />
                ))}
              </View>
            ))}
          </View>

          <View style={{ gap: spacing.sm }}>
            <Label>Font for the name</Label>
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
          </View>

          <View style={{ gap: spacing.sm }}>
            <Label>Font for the other words</Label>
            <ChoiceChips choices={BODY_FONTS} selected={design.bodyFont} onSelect={(id) => set({ bodyFont: id })} textStyle={bodyFontStyle} />
          </View>

          <View style={{ gap: spacing.sm }}>
            <Label>Shape</Label>
            <ChoiceChips choices={CARD_SHAPES} selected={design.shape} onSelect={(id) => set({ shape: id })} />
          </View>

          <View style={{ gap: spacing.sm }}>
            <Label>Frame</Label>
            <ChoiceChips choices={CARD_FRAMES} selected={design.frame} onSelect={(id) => set({ frame: id })} />
          </View>

          <View style={{ gap: spacing.sm }}>
            <Label>Background</Label>
            {rowsOf(BACKDROPS, 4).map((row) => (
              <View key={row.map((b) => b.id).join()} style={{ flexDirection: "row", gap: spacing.sm }}>
                {row.map((option) => {
                  const selected = design.backdrop === option.id;
                  const swatch = backdropFor(eventBackdrop({ backdrop: option.id }, value.color, eventType), theme.dark) ?? theme.background;
                  return (
                    <Pressable
                      key={option.id}
                      accessibilityRole="button"
                      accessibilityLabel={option.label}
                      accessibilityState={{ selected }}
                      onPress={() => {
                        haptic();
                        set({ backdrop: option.id });
                      }}
                      style={({ pressed }) => [
                        styles.patternOption,
                        {
                          borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
                          borderColor: selected ? theme.tint : theme.border,
                          backgroundColor: selected ? theme.tintSoft : "transparent",
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.patternTile,
                          { backgroundColor: swatch, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border },
                        ]}
                      />
                      <Text
                        variant="caption"
                        tone={selected ? "primary" : "secondary"}
                        numberOfLines={1}
                        style={{ textAlign: "center", fontWeight: selected ? "700" : "500" }}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
                {Array.from({ length: 4 - row.length }, (_, i) => (
                  <View key={i} style={{ flex: 1 }} />
                ))}
              </View>
            ))}
          </View>

          {design.backdrop !== "none" ? (
            <View style={[styles.sectionsPanel, { backgroundColor: theme.surfaceAlt }]}>
              <View style={{ gap: spacing.sm }}>
                <Label>Sections</Label>
                <ChoiceChips choices={SECTION_LAYOUTS} selected={design.sectionLayout} onSelect={(id) => set({ sectionLayout: id })} />
              </View>
              <View style={{ gap: spacing.sm }}>
                <Label>Border</Label>
                <ChoiceChips choices={SECTION_BORDERS} selected={design.sectionBorder} onSelect={(id) => set({ sectionBorder: id })} />
              </View>
              <View style={{ gap: spacing.sm }}>
                <Label>Opacity</Label>
                <OpacityStepper value={design.sectionOpacity} onChange={(next) => set({ sectionOpacity: next })} />
              </View>
            </View>
          ) : null}

          <SwitchRow label="Show a countdown" value={design.countdown} onValueChange={(on) => set({ countdown: on })} />
        </View>
      ) : null}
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
  preview: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  previewIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  sectionsPanel: { gap: spacing.lg, borderRadius: radius.md, padding: spacing.md },
  stepButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  iconOption: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  style: {
    flexBasis: "48%",
    flexGrow: 1,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    overflow: "hidden",
  },
  check: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  customize: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", minHeight: 44 },
  panel: { gap: spacing.lg, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.md },
  patternOption: { flex: 1, alignItems: "center", gap: 6, padding: 6, borderRadius: radius.md },
  patternTile: { width: "100%", aspectRatio: 1, borderRadius: radius.sm, overflow: "hidden" },
});
