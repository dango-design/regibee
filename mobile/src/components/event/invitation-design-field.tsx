// The invitation's design in the event form: a ready-made style, then the
// pattern on its band and the font of its name. The website's
// InvitationDesignField (src/components/invitation-design-field.tsx), with
// the same choices (@shared/event-design). The color is its own field
// (ThemeColorField). Picking a style sets the color, the pattern and the font.
//
// Where the app differs: the website shows each pattern as a small tile of
// the band. The app can only draw dots (see BandDots in
// src/components/invitation/details.tsx), so patterns are chips with their
// names, and the style cards show their color and font without the pattern.

import { Pressable, View } from "react-native";

import { normalizeThemeColor, themeColors } from "@shared/event-colors";
import {
  DEFAULT_EVENT_PATTERN,
  DEFAULT_TITLE_FONT,
  eventPatternsFor,
  INVITATION_STYLES,
  TITLE_FONTS,
} from "@shared/event-design";

import { Icon } from "@/components/icon";
import { Chip, haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";
import { titleFontPreviewStyle } from "@/lib/title-fonts";

export interface InvitationDesign {
  /** The band's color: "" for the occasion's, or "#rrggbb". */
  color: string;
  /** A pattern id from src/lib/list-headers.ts. */
  pattern: string;
  /** A font id from src/lib/event-design.ts. */
  font: string;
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

export function InvitationDesignField({
  eventType,
  value,
  onChange,
  hasPicture,
}: {
  eventType: string;
  value: InvitationDesign;
  onChange: (value: InvitationDesign) => void;
  /** The host uploaded a picture, which shows instead of the band. */
  hasPicture: boolean;
}) {
  const theme = useTheme();
  const patterns = eventPatternsFor(eventType);
  const color = normalizeThemeColor(value.color);

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ gap: spacing.sm }}>
        <Label>Style</Label>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {INVITATION_STYLES.map((style) => {
            const selected = color === style.color && value.pattern === style.pattern && value.font === style.font;
            return (
              <Pressable
                key={style.id}
                accessibilityRole="button"
                accessibilityLabel={style.label}
                accessibilityState={{ selected }}
                onPress={() => {
                  haptic();
                  onChange({ color: style.color, pattern: style.pattern, font: style.font });
                }}
                style={({ pressed }) => ({
                  flexBasis: "48%",
                  flexGrow: 1,
                  height: 64,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: radius.md,
                  borderWidth: selected ? 2 : 1,
                  borderColor: selected ? theme.tint : theme.border,
                  backgroundColor: themeColors(style.color).fill,
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                {/* Always a light fill, so the name keeps a dark color in dark mode too. */}
                <Text variant="headline" style={[{ color: "#231b18", fontSize: 18 }, titleFontPreviewStyle(style.font)]}>
                  {style.label}
                </Text>
                {selected ? (
                  <View
                    style={{
                      position: "absolute",
                      top: 6,
                      right: 6,
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: theme.tint,
                    }}
                  >
                    <Icon name="check" size={11} color={theme.onTint} weight="bold" />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={{ gap: spacing.sm }}>
        <Label hint={hasPicture ? "Shows when there's no picture." : undefined}>Pattern</Label>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {patterns.map((pattern) => (
            <Chip
              key={pattern.id}
              label={pattern.label}
              selected={(value.pattern || DEFAULT_EVENT_PATTERN) === pattern.id}
              onPress={() => onChange({ ...value, pattern: pattern.id })}
            />
          ))}
        </View>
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
    </View>
  );
}
