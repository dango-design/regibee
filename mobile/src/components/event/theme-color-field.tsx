// A color in the invitation designer (invitation-designer.tsx): the cover's
// color in the Cover row, and the accent in Background and colors. None, a few to start from, or any color typed as a hex code. The designer's
// preview shows it. The website's ThemeColorField (src/components/theme-color-field.tsx),
// with the same presets and rules (@shared/event-colors).
//
// Where the app differs: the website opens the browser's color picker for
// "any color". The app has no color picker, so the host types the code.

import { useState } from "react";
import { Pressable, View } from "react-native";

import { markOn, normalizeThemeColor, THEME_COLOR_PRESETS } from "@shared/event-colors";

import { Icon } from "@/components/icon";
import { Chip, Field, haptic, Text } from "@/components/ui";
import { spacing, useTheme } from "@/lib/theme";

/** "#a1b2c3" from what the host typed, with or without the #. Null when it isn't a color yet. */
function readHex(text: string): string | null {
  const trimmed = text.trim();
  return normalizeThemeColor(trimmed.startsWith("#") ? trimmed : `#${trimmed}`);
}

/** The value is "" for none, or "#rrggbb". */
export function ThemeColorField({
  value,
  onChange,
  label = "Color",
  noneLabel = "None",
  noneColor = null,
  hint = null,
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  /** The words on the chip for "" (no color of the host's own), or null for no such chip. */
  noneLabel?: string | null;
  /** The color "" stands for, "#rrggbb", to show on that chip. Null when it isn't one color to show. */
  noneColor?: string | null;
  /** A line under the label, or null for none. */
  hint?: string | null;
}) {
  const theme = useTheme();
  const color = normalizeThemeColor(value);
  const custom = color !== null && !THEME_COLOR_PRESETS.some((p) => p.color === color);
  // What's in the hex field. It starts with a color of the host's own.
  const [typed, setTyped] = useState(custom ? color : "");
  const typedIsWrong = typed.trim() !== "" && readHex(typed) === null;

  const choose = (next: string) => {
    setTyped("");
    onChange(next);
  };

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: 2 }}>
        <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
          {label}
        </Text>
        {hint ? (
          <Text variant="footnote" tone="tertiary">
            {hint}
          </Text>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        {noneLabel === null ? null : noneColor ? (
          // In its own color it's a swatch with a word on it, marked like the others when picked.
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={noneLabel}
            accessibilityState={{ selected: color === null }}
            hitSlop={4}
            onPress={() => {
              haptic();
              choose("");
            }}
            style={{
              height: 40,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingHorizontal: spacing.md,
              borderRadius: 20,
              backgroundColor: noneColor,
              borderWidth: color === null ? 2 : 1,
              borderColor: color === null ? theme.text : theme.border,
            }}
          >
            {color === null ? <Icon name="check" size={14} color={markOn(noneColor)} weight="bold" /> : null}
            <Text variant="callout" style={{ color: markOn(noneColor), fontWeight: "500" }}>
              {noneLabel}
            </Text>
          </Pressable>
        ) : (
          <Chip label={noneLabel} selected={color === null} onPress={() => choose("")} />
        )}
        {THEME_COLOR_PRESETS.map((preset) => {
          const selected = color === preset.color;
          return (
            <Pressable
              key={preset.color}
              accessibilityRole="button"
              accessibilityLabel={preset.label}
              accessibilityState={{ selected }}
              hitSlop={4}
              onPress={() => {
                haptic();
                choose(preset.color);
              }}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: preset.color,
                borderWidth: selected ? 2 : 1,
                borderColor: selected ? theme.text : theme.border,
              }}
            >
              {selected ? <Icon name="check" size={16} color={markOn(preset.color)} weight="bold" /> : null}
            </Pressable>
          );
        })}
      </View>
      <Field
        label="Or any color"
        value={typed}
        onChangeText={(text) => {
          setTyped(text);
          const next = readHex(text);
          // An unfinished code keeps the color picked before it.
          if (next) onChange(next);
          else if (text.trim() === "" && custom) onChange("");
        }}
        placeholder="#c3e3e8"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={7}
        error={typedIsWrong ? "Type a color code with six letters or numbers, like #c3e3e8." : null}
        leading={
          custom ? (
            <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: color, borderWidth: 1, borderColor: theme.border }} />
          ) : undefined
        }
      />
    </View>
  );
}
