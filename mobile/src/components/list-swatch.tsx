// How a list shows where someone picks one, as on the website
// (src/components/list-swatch.tsx): a small square of its design or
// header (ListSwatch), for sheets and rows, or a card with a strip of it on
// top (ListPickCard), for a form with room. Both show the list's photo
// instead, when it has one (useListFill). Their data is a ListLook (@shared/list-look).
// Older servers send no look; both then draw the default band with a gift.

import { Pressable, StyleSheet, View } from "react-native";

import type { ListLook } from "@shared/list-look";

import { Icon } from "@/components/icon";
import { useListFill } from "@/components/list-cover-fill";
import { haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

/** A small square of a list's design or header, with the icon for its kind, or its photo. */
export function ListSwatch({ look, size = 32 }: { look?: ListLook | null; size?: number }) {
  const theme = useTheme();
  const fill = useListFill(look, { scale: 0.5, small: true });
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
          backgroundColor: fill.bg,
          borderColor: theme.dark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.05)",
        },
      ]}
    >
      {fill.layer}
      {fill.icon ? <Icon name={fill.icon} size={Math.round(size / 2)} color={fill.ink} /> : null}
    </View>
  );
}

/**
 * A piece of a list's design or header for the left end of a link to it, such as a
 * list linked on an invitation: its pattern, with the icon for its kind in a
 * white circle, or its photo. It fills the height of the link. Like
 * ListBand on the website.
 */
export function ListBand({ look }: { look?: ListLook | null }) {
  const theme = useTheme();
  const fill = useListFill(look, { scale: 0.75, small: true });
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[styles.band, { backgroundColor: fill.bg }]}
    >
      {fill.layer}
      {fill.icon ? (
        <View style={[styles.bandDot, { backgroundColor: theme.surface }]}>
          <Icon name={fill.icon} size={16} color={fill.ink} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * A list as a card to pick, for a form with room for a few: a strip of its
 * design or header, its title and its kind. A check marks the one picked.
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
  const fill = useListFill(look, { small: true });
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
      <View style={[styles.strip, { backgroundColor: fill.bg }]}>
        {fill.layer}
        {fill.icon ? (
          <View style={[styles.iconDot, { backgroundColor: theme.surface }]}>
            <Icon name={fill.icon} size={18} color={fill.ink} />
          </View>
        ) : null}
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
