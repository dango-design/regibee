// The Header picker: the color and pattern of the band at the top of a list's
// screen, from "Header" in the list's "…" menu. The website's is
// ListHeaderPicker (src/components/list-header-picker.tsx). Both save with
// registry.setListHeader, and the colors and patterns are in @shared/list-headers.

import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  HEADER_COLORS,
  headerChoice,
  headerOccasion,
  listHeader,
  patternsFor,
  type HeaderColor,
  type HeaderPattern,
} from "@shared/list-headers";

import { BandPattern } from "@/components/band-pattern";
import { Icon } from "@/components/icon";
import { Button, ErrorState, haptic, IconButton, LoadingState, Text } from "@/components/ui";
import { errorMessage, useRegistry, useSetListHeader } from "@/lib/data";
import { radius, spacing, useTheme } from "@/lib/theme";
import { pageContent } from "@/lib/layout";

// Each swatch with its ring is 44 points, so all seven fit in one row on a phone.
const SWATCH = 36;

export default function HeaderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const registry = useRegistry(id);
  const detail = registry.data;
  if (!detail) {
    return registry.isError ? (
      <ErrorState message={errorMessage(registry.error)} onRetry={() => registry.refetch()} />
    ) : (
      <LoadingState />
    );
  }
  const r = detail.registry;
  return (
    <Picker
      registryId={r.id}
      title={r.title}
      saved={listHeader(headerChoice(r.settings))}
      patterns={patternsFor(headerOccasion(r.registry_type, r.event_type))}
    />
  );
}

function Picker({
  registryId,
  title,
  saved,
  patterns,
}: {
  registryId: string;
  title: string;
  saved: { color: HeaderColor; pattern: HeaderPattern };
  patterns: HeaderPattern[];
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const save = useSetListHeader(registryId);
  const [color, setColor] = useState(saved.color);
  const [pattern, setPattern] = useState(saved.pattern);
  const tones = theme.dark ? color.dark : color.light;

  const submit = () => {
    haptic("success");
    save.mutate(
      { color: color.id, pattern: pattern.id },
      {
        onSuccess: () => router.back(),
        onError: (e) => Alert.alert("Couldn't save the header", errorMessage(e)),
      }
    );
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: "Header",
          headerLeft:
            Platform.OS === "ios"
              ? () => <IconButton icon="close" accessibilityLabel="Cancel" onPress={() => router.back()} />
              : undefined,
        }}
      />
      <ScrollView contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl })}>
        {/* The band as it will look, with the list's name. */}
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.preview, { backgroundColor: tones.bg, borderColor: theme.border }]}
        >
          <BandPattern patternId={pattern.id} color={tones.pattern} />
          <Text variant="caption" style={[styles.eyebrow, { color: tones.ink }]}>
            {pattern.label.toUpperCase()}
          </Text>
          <Text variant="title" numberOfLines={2} style={{ textAlign: "center" }}>
            {title}
          </Text>
        </View>

        <View style={{ gap: spacing.sm }}>
          <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
            Color
          </Text>
          <View accessibilityRole="radiogroup" style={styles.swatches}>
            {HEADER_COLORS.map((option) => {
              const t = theme.dark ? option.dark : option.light;
              const selected = option.id === color.id;
              return (
                <Pressable
                  key={option.id}
                  accessibilityRole="radio"
                  accessibilityLabel={option.label}
                  accessibilityState={{ checked: selected }}
                  onPress={() => {
                    haptic();
                    setColor(option);
                  }}
                  style={[styles.swatchRing, { borderColor: selected ? t.ink : "transparent" }]}
                >
                  {/* Half the band's color, half its pattern's, as on the website. */}
                  <View style={[styles.swatch, { backgroundColor: t.bg, borderColor: theme.border }]}>
                    <View style={[styles.swatchHalf, { backgroundColor: t.pattern }]} />
                    {selected ? <Icon name="check" size={16} color={t.ink} weight="bold" /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={{ gap: spacing.sm }}>
          <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
            Pattern
          </Text>
          <View accessibilityRole="radiogroup" style={styles.patterns}>
            {patterns.map((option) => {
              const selected = option.id === pattern.id;
              return (
                <Pressable
                  key={option.id}
                  accessibilityRole="radio"
                  accessibilityLabel={option.label}
                  accessibilityState={{ checked: selected }}
                  onPress={() => {
                    haptic();
                    setPattern(option);
                  }}
                  style={styles.patternOption}
                >
                  <View
                    style={[
                      styles.patternTile,
                      {
                        backgroundColor: tones.bg,
                        borderColor: selected ? tones.ink : theme.border,
                        borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
                      },
                    ]}
                  >
                    <BandPattern patternId={option.id} color={tones.pattern} />
                  </View>
                  <Text
                    variant="caption"
                    tone={selected ? "primary" : "tertiary"}
                    numberOfLines={1}
                    style={{ fontWeight: selected ? "700" : "500" }}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>
      <View style={{ padding: spacing.lg, paddingBottom: Math.max(insets.bottom, spacing.lg) }}>
        <Button title="Save" onPress={submit} loading={save.isPending} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  preview: {
    height: 112,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    gap: 4,
  },
  eyebrow: { fontSize: 10, letterSpacing: 0.8, fontWeight: "700" },
  swatches: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: spacing.sm },
  swatchRing: { padding: 2, borderRadius: SWATCH, borderWidth: 2 },
  swatch: {
    width: SWATCH,
    height: SWATCH,
    borderRadius: SWATCH / 2,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  // A strip across the swatch's lower-right half, turned to run corner to corner.
  swatchHalf: {
    position: "absolute",
    width: SWATCH * 2,
    height: SWATCH,
    left: SWATCH / 2 + SWATCH / (2 * Math.SQRT2) - SWATCH,
    top: SWATCH / 2 + SWATCH / (2 * Math.SQRT2) - SWATCH / 2,
    transform: [{ rotate: "-45deg" }],
  },
  patterns: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -spacing.xs },
  patternOption: { width: "33.333%", padding: spacing.xs, gap: 4, alignItems: "center" },
  patternTile: { width: "100%", height: 56, borderRadius: radius.md, overflow: "hidden" },
});
