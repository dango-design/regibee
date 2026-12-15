// "Header" on your own profile: the band's color and pattern, with a preview
// of it. The website's ProfileHeaderPicker
// (src/components/profile-header-picker.tsx), with the same colors, patterns
// and words (@shared/list-headers).

import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";

import { HEADER_COLORS, HEADER_PATTERNS, listHeader, type HeaderChoice } from "@shared/list-headers";

import { BandPattern } from "@/components/band-pattern";
import { Icon } from "@/components/icon";
import { Button, haptic, IconButton, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { columnCount, pageContent } from "@/lib/layout";
import { useRunPeopleAction } from "@/lib/people-data";
import { radius, spacing, useTheme } from "@/lib/theme";

/** Mount it to open it: it starts from what's saved, not from a choice that was cancelled. */
export function ProfileHeaderSheet(props: { title: string; header: HeaderChoice; onClose: () => void }) {
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={props.onClose}>
      {/* A page sheet starts below the status bar, so it needs insets of its own. */}
      <SafeAreaProvider>
        <Picker {...props} />
      </SafeAreaProvider>
    </Modal>
  );
}

function Picker({ title, header, onClose }: { title: string; header: HeaderChoice; onClose: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { run, isPending } = useRunPeopleAction();
  const [color, setColor] = useState(header.color);
  const [pattern, setPattern] = useState(header.pattern);
  const [error, setError] = useState<string | null>(null);
  const [width, setWidth] = useState(0);
  const tones = listHeader({ color, pattern }).color[theme.dark ? "dark" : "light"];
  // As many patterns across as fit, at least three, as on the website.
  const across = Math.max(3, columnCount(width, 100, 6, spacing.sm));
  const tile = width ? Math.floor((width - spacing.sm * (across - 1)) / across) : 0;

  async function save() {
    setError(null);
    try {
      await run("profile.setProfileHeader", { color, pattern });
      haptic("success");
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={[styles.bar, { paddingTop: insets.top + spacing.md, borderColor: theme.border }]}>
        <IconButton icon="close" accessibilityLabel="Cancel" onPress={onClose} />
        <Text variant="headline" accessibilityRole="header">
          Header
        </Text>
        <Button title="Save" size="small" loading={isPending} onPress={save} />
      </View>
      <ScrollView contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl, paddingBottom: spacing.xxl + insets.bottom })}>
        {/* The band as it will look, with the name. */}
        <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.preview, { backgroundColor: tones.bg, borderColor: theme.border }]}>
          <BandPattern patternId={pattern} color={tones.pattern} />
          <Text variant="title" numberOfLines={2} style={{ textAlign: "center" }}>
            {title}
          </Text>
        </View>
        {error ? (
          <Text variant="footnote" tone="danger" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}

        <View style={{ gap: spacing.md }} accessibilityRole="radiogroup" accessibilityLabel="Color">
          <Text variant="headline">Color</Text>
          <View style={styles.wrap}>
            {HEADER_COLORS.map((option) => {
              const selected = option.id === color;
              return (
                <Pressable
                  key={option.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={option.label}
                  onPress={() => {
                    haptic();
                    setColor(option.id);
                  }}
                  style={[styles.swatchRing, { borderColor: selected ? option.light.ink : "transparent" }]}
                >
                  {/* The band's color and its pattern's, half each. */}
                  <View style={[styles.swatch, { backgroundColor: option.light.bg, borderColor: theme.border }]}>
                    <View style={[styles.swatchHalf, { backgroundColor: option.light.pattern }]} />
                    {selected ? <Icon name="check" size={16} color={option.light.ink} weight="bold" /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View
          style={{ gap: spacing.md }}
          accessibilityRole="radiogroup"
          accessibilityLabel="Pattern"
          onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}
        >
          <Text variant="headline">Pattern</Text>
          <View style={styles.wrap}>
            {HEADER_PATTERNS.map((option) => {
              const selected = option.id === pattern;
              return (
                <Pressable
                  key={option.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={option.label}
                  onPress={() => {
                    haptic();
                    setPattern(option.id);
                  }}
                  style={{ width: tile, gap: 4, alignItems: "center" }}
                >
                  <View
                    style={[
                      styles.pattern,
                      { backgroundColor: tones.bg, borderColor: selected ? tones.ink : theme.border, borderWidth: selected ? 2 : 1 },
                    ]}
                  >
                    <BandPattern patternId={option.id} color={tones.pattern} />
                  </View>
                  <Text variant="caption" tone={selected ? "primary" : "tertiary"} style={selected ? { fontWeight: "600" } : undefined}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  preview: {
    height: 112,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  swatchRing: { padding: 3, borderWidth: 2, borderRadius: 24 },
  swatch: { width: 38, height: 38, borderRadius: 19, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  swatchHalf: { position: "absolute", top: 0, bottom: 0, right: 0, width: "50%" },
  pattern: { alignSelf: "stretch", height: 56, borderRadius: radius.sm, overflow: "hidden" },
});
