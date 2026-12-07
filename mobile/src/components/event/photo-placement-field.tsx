// Where the host's photo goes on the invitation (photo_placement in
// src/lib/event-design.ts): on top, behind it all, or in a frame on the
// cover. Three choices, each with a small picture of an invitation that
// shows where the photo sits. The website's PhotoPlacementField
// (src/components/photo-placement-field.tsx), as a phone control. The
// invitation designer shows it once the host has a photo.

import { Image } from "expo-image";
import { Pressable, StyleSheet, View } from "react-native";

import { PHOTO_PLACEMENTS, type PhotoPlacement } from "@shared/event-design";

import { haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

/** Two gray lines, standing in for the sections. */
function Lines({ card = false }: { card?: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ gap: 3, padding: 4, borderRadius: 2, backgroundColor: card ? theme.surface : undefined, opacity: card ? 0.92 : 1 }}>
      <View style={[styles.line, { width: "80%", backgroundColor: theme.border }]} />
      <View style={[styles.line, { width: "60%", backgroundColor: theme.border }]} />
    </View>
  );
}

/** A small invitation with the photo where this choice puts it. */
function PlacementPicture({ placement, picture }: { placement: PhotoPlacement; picture: string }) {
  const theme = useTheme();
  const frame = [styles.picture, { backgroundColor: theme.surface, borderColor: theme.border }];
  if (placement === "behind") {
    return (
      <View style={frame}>
        <Image source={{ uri: picture }} style={StyleSheet.absoluteFill} contentFit="cover" />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0, 0, 0, 0.25)" }]} />
        <View style={{ flex: 1, padding: 6, gap: 3 }}>
          <View style={[styles.line, { width: "75%", alignSelf: "center", backgroundColor: "#FFFFFF" }]} />
          <View style={[styles.line, { width: "50%", height: 2, alignSelf: "center", backgroundColor: "#FFFFFF" }]} />
          <View style={{ marginTop: "auto" }}>
            <Lines card />
          </View>
        </View>
      </View>
    );
  }
  if (placement === "frame") {
    return (
      <View style={frame}>
        <View style={{ height: 32, alignItems: "center", justifyContent: "center", gap: 2, backgroundColor: theme.tintSoft }}>
          <View style={{ padding: 1, borderRadius: 999, backgroundColor: theme.surface }}>
            <Image source={{ uri: picture }} style={{ width: 16, height: 16, borderRadius: 8 }} contentFit="cover" />
          </View>
          <View style={[styles.line, { width: "50%", height: 2, backgroundColor: theme.textTertiary }]} />
        </View>
        <Lines />
      </View>
    );
  }
  return (
    <View style={frame}>
      <Image source={{ uri: picture }} style={{ height: 32, width: "100%" }} contentFit="cover" />
      <View style={[styles.line, { width: "50%", marginTop: 3, marginLeft: 4, backgroundColor: theme.textTertiary }]} />
      <Lines />
    </View>
  );
}

export function PhotoPlacementField({
  value,
  onChange,
  picture,
}: {
  value: PhotoPlacement;
  onChange: (placement: PhotoPlacement) => void;
  /** The host's photo, for the small pictures. */
  picture: string;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: spacing.sm }}>
      {PHOTO_PLACEMENTS.map((placement) => {
        const on = value === placement.id;
        return (
          <Pressable
            key={placement.id}
            accessibilityRole="button"
            accessibilityLabel={placement.label}
            accessibilityState={{ selected: on }}
            onPress={() => {
              haptic();
              onChange(placement.id);
            }}
            style={({ pressed }) => ({
              flex: 1,
              alignItems: "center",
              gap: spacing.sm,
              paddingVertical: spacing.md,
              paddingHorizontal: spacing.xs,
              borderRadius: radius.md,
              borderWidth: on ? 2 : 1,
              borderColor: on ? theme.tint : theme.border,
              backgroundColor: on ? theme.tintSoft : theme.surface,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <PlacementPicture placement={placement.id} picture={picture} />
            <Text variant="footnote" style={{ color: on ? theme.text : theme.textSecondary, fontWeight: "500", textAlign: "center" }}>
              {placement.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  picture: { width: 48, height: 64, borderRadius: 6, borderWidth: 1, overflow: "hidden" },
  line: { height: 4, borderRadius: 2 },
});
