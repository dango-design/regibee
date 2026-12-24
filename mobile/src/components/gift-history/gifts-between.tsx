// On someone's profile: the last gifts between them and the viewer. It's from
// the viewer's own gift history, so the person and everyone else never see it.
// The website's GiftsBetweenSection (src/components/gift-history/gifts-between.tsx).

import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";

import { readGiftsPath, type GiftsBetween } from "@shared/gift-history";

import { OnlyYou, WayArrow } from "@/components/gift-history/parts";
import { Icon } from "@/components/icon";
import { ItemImage } from "@/components/item-image";
import { Divider, haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

export function GiftsBetweenSection({ between }: { between: GiftsBetween }) {
  const theme = useTheme();
  const link = readGiftsPath(between.href);
  if (link?.page !== "entry") return null;
  const entry = link.key;
  const add = () => {
    haptic();
    router.push({ pathname: "/gifts/gift", params: { entry, way: "in" } });
  };
  const title = (
    <Text variant="title" accessibilityRole="header" style={{ flexShrink: 1 }}>
      Gifts between you
    </Text>
  );

  if (between.count === 0) {
    return (
      <View style={{ gap: spacing.md }}>
        {title}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a gift"
          onPress={add}
          style={({ pressed }) => [styles.empty, { borderColor: theme.border, backgroundColor: pressed ? theme.surfaceAlt : "transparent" }]}
        >
          <Icon name="add" size={16} color={theme.tint} />
          <Text variant="subhead" tone="tint" style={{ fontWeight: "600" }}>
            Add a gift
          </Text>
        </Pressable>
        <OnlyYou />
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.md }}>
      <View style={styles.spread}>
        {title}
        <Pressable
          accessibilityRole="link"
          hitSlop={12}
          onPress={() => {
            haptic();
            router.push({ pathname: "/gifts/[entry]", params: { entry } });
          }}
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
        >
          <Text variant="subhead" tone="tint" style={{ fontWeight: "600" }}>
            {between.count > 1 ? `See all ${between.count}` : "See all"}
          </Text>
        </Pressable>
      </View>
      <View style={[styles.list, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {between.latest.map((occasion, i) => (
          <View key={occasion.key}>
            {i > 0 ? <Divider /> : null}
            <View style={{ padding: spacing.lg, gap: spacing.sm }}>
              <Text variant="subhead" tone="secondary" accessibilityRole="header" style={{ fontWeight: "600" }}>
                {occasion.title}
              </Text>
              <View style={{ flexDirection: "row", gap: spacing.lg }}>
                <Side way="in" gift={occasion.in} />
                <Side way="out" gift={occasion.out} />
              </View>
            </View>
          </View>
        ))}
      </View>
      <View style={styles.spread}>
        <OnlyYou style={{ flexShrink: 1 }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a gift"
          hitSlop={12}
          onPress={add}
          style={({ pressed }) => [styles.add, { opacity: pressed ? 0.6 : 1 }]}
        >
          <Icon name="add" size={15} color={theme.tint} />
          <Text variant="subhead" tone="tint" style={{ fontWeight: "600" }}>
            Add a gift
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function Side({ way, gift }: { way: "in" | "out"; gift: GiftsBetween["latest"][number]["in"] }) {
  const side = way === "in" ? "To you" : "To them";
  const more = gift && gift.more > 0 ? ` and ${gift.more} more` : "";
  return (
    <View style={styles.side} accessible accessibilityLabel={`${side}: ${gift ? gift.title + more : "nothing yet"}`}>
      {gift ? <ItemImage uri={gift.imageUrl} size={44} art={{ title: gift.title, giftArt: gift.giftArt }} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <WayArrow way={way} size={12} />
          <Text variant="footnote" tone="secondary">
            {side}
          </Text>
        </View>
        <Text variant="subhead" tone={gift ? "primary" : "secondary"} numberOfLines={2} style={gift ? { fontWeight: "600" } : undefined}>
          {gift ? gift.title : "Nothing yet"}
          {more ? (
            <Text variant="subhead" tone="secondary" style={{ fontWeight: "400" }}>
              {more}
            </Text>
          ) : null}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  spread: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
  empty: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 64,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderStyle: "dashed",
  },
  list: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  side: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  add: { flexDirection: "row", alignItems: "center", gap: 4 },
});
