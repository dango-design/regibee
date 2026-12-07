// How a list shows where someone picks one, as on the website
// (src/components/list-swatch.tsx): a small square of its header
// (ListSwatch), for sheets and rows, or a card with a strip of its header on
// top (ListPickCard), for a form with room. Both show the list's photo
// instead, when it has one. Their data is a ListLook (@shared/list-look).
// Older servers send no look; both then draw the default band with a gift.

import { Image } from "expo-image";
import { Pressable, StyleSheet, View } from "react-native";

import { listHeader } from "@shared/list-headers";
import type { ListLook } from "@shared/list-look";

import { BandPattern } from "@/components/band-pattern";
import { Icon } from "@/components/icon";
import { eventIconName } from "@/components/invitation/event-icon";
import { haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

/** A list's header colors in the current mode. */
function useTones(look: ListLook | null | undefined) {
  const theme = useTheme();
  const header = listHeader(look?.header ?? null);
  return { header, tones: theme.dark ? header.color.dark : header.color.light };
}

/** A small square of a list's header, with the icon for its kind, or its photo. */
export function ListSwatch({ look, size = 32 }: { look?: ListLook | null; size?: number }) {
  const theme = useTheme();
  const { header, tones } = useTones(look);
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.swatch,
        {
          width: size,
          height: size,
          borderRadius: size >= 40 ? radius.sm + 2 : 6,
          backgroundColor: tones.bg,
          borderColor: theme.dark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.05)",
        },
      ]}
    >
      {look?.photoUrl ? (
        <Image source={{ uri: look.photoUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={0} cachePolicy="memory-disk" />
      ) : (
        <>
          <BandPattern patternId={header.pattern.id} color={tones.pattern} scale={0.5} />
          <Icon name={eventIconName(look?.icon ?? "gift")} size={Math.round(size / 2)} color={tones.ink} />
        </>
      )}
    </View>
  );
}

/**
 * A piece of a list's header for the left end of a link to it, such as a
 * list linked on an invitation: its pattern, with the icon for its kind in a
 * white circle, or its photo. It fills the height of the link. Like
 * ListBand on the website.
 */
export function ListBand({ look }: { look?: ListLook | null }) {
  const theme = useTheme();
  const { header, tones } = useTones(look);
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[styles.band, { backgroundColor: tones.bg }]}
    >
      {look?.photoUrl ? (
        <Image source={{ uri: look.photoUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={0} cachePolicy="memory-disk" />
      ) : (
        <>
          <BandPattern patternId={header.pattern.id} color={tones.pattern} scale={0.75} />
          <View style={[styles.bandDot, { backgroundColor: theme.surface }]}>
            <Icon name={eventIconName(look?.icon ?? "gift")} size={16} color={tones.ink} />
          </View>
        </>
      )}
    </View>
  );
}

/**
 * A list as a card to pick, for a form with room for a few: a strip of its
 * header, its title and its kind. A check marks the one picked.
 */
export function ListPickCard({
  title,
  look,
  selected,
  onPress,
  style,
}: {
  title: string;
  look?: ListLook | null;
  selected: boolean;
  onPress: () => void;
  style?: object;
}) {
  const theme = useTheme();
  const { header, tones } = useTones(look);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={[title, look?.kind].filter(Boolean).join(", ")}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.surface,
          borderColor: selected ? theme.tint : theme.border,
          opacity: pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      <View style={[styles.strip, { backgroundColor: tones.bg }]}>
        {look?.photoUrl ? (
          <Image source={{ uri: look.photoUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={0} cachePolicy="memory-disk" />
        ) : (
          <>
            <BandPattern patternId={header.pattern.id} color={tones.pattern} />
            <View style={[styles.iconDot, { backgroundColor: theme.surface }]}>
              <Icon name={eventIconName(look?.icon ?? "gift")} size={18} color={tones.ink} />
            </View>
          </>
        )}
        {selected ? (
          <View style={[styles.check, { backgroundColor: theme.tint }]}>
            <Icon name="check" size={13} color={theme.onTint} weight="bold" />
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        <Text variant="callout" numberOfLines={1} style={{ fontWeight: "600" }}>
          {title}
        </Text>
        {look ? (
          <Text variant="footnote" tone="tertiary" numberOfLines={1}>
            {look.kind}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  swatch: { overflow: "hidden", alignItems: "center", justifyContent: "center", borderWidth: StyleSheet.hairlineWidth },
  card: { borderRadius: radius.md, overflow: "hidden", borderWidth: 1.5 },
  strip: { height: 64, overflow: "hidden" },
  band: { width: 64, alignSelf: "stretch", overflow: "hidden", alignItems: "center", justifyContent: "center" },
  bandDot: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  iconDot: {
    position: "absolute",
    left: spacing.md,
    bottom: spacing.sm,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  check: {
    position: "absolute",
    top: spacing.sm,
    right: spacing.sm,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { paddingHorizontal: spacing.md, paddingTop: 10, paddingBottom: spacing.md, gap: 2 },
});
