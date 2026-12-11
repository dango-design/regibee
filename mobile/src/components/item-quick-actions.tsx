// What a long press on an item opens: a small card over the list with the
// item's photo and name, and the four things a manager does most, as tiles.
// A tap on the photo or name opens the item to edit it.
//
// It replaces the system menus the long press used to open. Android's alert
// showed at most three buttons, so Cancel went missing and it couldn't be
// closed. This one closes with a tap outside it or Android's back button.

import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { Animated, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { ownerItemStatus } from "@shared/gifts";

import { Icon, type IconName } from "@/components/icon";
import { ItemImage } from "@/components/item-image";
import { boughtAction, boughtChoices, leftToMark, removeLabel, type ItemActions } from "@/components/item-row";
import { Divider, haptic, Pill, Text } from "@/components/ui";
import { formatPrice } from "@/lib/format";
import { radius, spacing, useTheme } from "@/lib/theme";
import type { Category, Item } from "@/lib/types";

const OPEN_MS = 140;
const CLOSE_MS = 110;

// iPhone can't open an alert while a modal is still closing, so an action
// runs once the card has gone.
const AFTER_CLOSE_MS = Platform.OS === "ios" ? CLOSE_MS + 150 : 0;

/** The website's item card uses the same tags. */
const TAG_TONE = {
  "purchased-by-you": "success",
  gifted: "success",
  reserved: "tint",
} as const;

/** "Mark as bought early" becomes "Bought early", short enough for a tile. */
function boughtTileLabel(selfPurchaseButton: string) {
  const words = selfPurchaseButton.replace(/^Mark as /i, "");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function ItemQuickActions({
  item,
  onClose,
  actions,
  categories,
  selfPurchaseButton,
  selfPurchasedOwnerTag,
  onOpen,
  onShare,
}: {
  /** The item to show. Null closes the card. */
  item: Item | null;
  onClose: () => void;
  actions: ItemActions;
  /** The list's categories, to move the item to one. */
  categories: Category[];
  selfPurchaseButton: string;
  selfPurchasedOwnerTag?: string;
  /** Opens the item to edit it. */
  onOpen: (item: Item) => void;
  /** Sends the item's own link. Unset on a private list, whose link opens for nobody else. */
  onShare?: (item: Item) => void;
}) {
  const theme = useTheme();
  // The card keeps showing the last item while it fades away.
  const [shown, setShown] = useState<Item | null>(item);
  const [mounted, setMounted] = useState(Boolean(item));
  const [choosingCategory, setChoosingCategory] = useState(false);
  const [progress] = useState(() => new Animated.Value(0));
  if (item && item !== shown) {
    setShown(item);
    setChoosingCategory(false);
  }
  if (item && !mounted) setMounted(true);

  useEffect(() => {
    if (item) {
      Animated.timing(progress, {
        toValue: 1,
        duration: OPEN_MS,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(progress, {
        toValue: 0,
        duration: CLOSE_MS,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [item, progress]);

  if (!shown) return null;
  const current = shown;

  /** Closes the card, then runs the action. */
  const run = (action: () => void) => {
    haptic();
    onClose();
    setTimeout(action, AFTER_CLOSE_MS);
  };

  const status = ownerItemStatus(current, current.purchases, selfPurchasedOwnerTag);
  const category = categories.find((c) => c.id === current.category_id);
  const bought = boughtAction(current, selfPurchaseButton);
  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.94, 1],
  });

  const tiles: {
    key: string;
    label: string;
    icon: IconName;
    active?: boolean;
    danger?: boolean;
    disabled?: boolean;
    onPress: () => void;
  }[] = [
    {
      key: "wanted",
      label: "Most wanted",
      icon: current.is_essential ? "star" : "starOutline",
      active: current.is_essential,
      onPress: () => run(() => actions.toggleMostWanted(current)),
    },
    {
      key: "bought",
      label: boughtTileLabel(selfPurchaseButton),
      icon: "bag",
      active: current.is_parent_purchased,
      // Once guests have given every one, there's nothing left to buy.
      disabled: !bought,
      onPress: () => run(() => actions.toggleBought(current)),
    },
    {
      key: "category",
      label: "Category",
      icon: "tag",
      onPress: () => {
        haptic();
        setChoosingCategory(true);
      },
    },
    {
      key: "remove",
      label: "Remove",
      icon: "trash",
      danger: true,
      onPress: () => run(() => actions.remove(current)),
    },
  ];

  // Less common, so smaller: sharing its link, marking it as gifted, the
  // choices for an item the owner bought, and the store link.
  const more = [
    ...(onShare ? [{ key: "share", label: "Share", onPress: () => run(() => onShare(current)) }] : []),
    ...(leftToMark(current) > 0
      ? [{ key: "gifted", label: "Mark as gifted", onPress: () => run(() => actions.markGifted(current)) }]
      : []),
    ...boughtChoices(current).map((c) => ({
      key: c.title,
      label: c.title,
      onPress: () => run(() => actions.setBoughtChoice(current, c.choice)),
    })),
    ...(current.external_url
      ? [
          {
            key: "shop",
            label: "Open the store's page",
            onPress: () => run(() => WebBrowser.openBrowserAsync(current.external_url!)),
          },
        ]
      : []),
  ];

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.fill}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: progress }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.fill} />
        </Animated.View>
        <View pointerEvents="box-none" style={styles.center}>
          <Animated.View
            accessibilityViewIsModal
            style={[
              styles.card,
              {
                backgroundColor: theme.surface,
                opacity: progress,
                transform: [{ scale }],
              },
            ]}
          >
            {choosingCategory ? (
              <>
                <View style={styles.categoryHeader}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Back"
                    hitSlop={8}
                    onPress={() => setChoosingCategory(false)}
                    style={{ transform: [{ scaleX: -1 }] }}
                  >
                    <Icon name="chevronRight" size={18} color={theme.tint} />
                  </Pressable>
                  <Text variant="headline" numberOfLines={1} style={{ flex: 1 }}>
                    Move to
                  </Text>
                </View>
                <ScrollView style={{ maxHeight: 360 }}>
                  {[
                    ...categories.map((c) => ({
                      id: c.id as string | null,
                      name: c.name,
                    })),
                    { id: null, name: "Other" },
                  ].map((c, index) => {
                    const selected = (category?.id ?? null) === c.id;
                    return (
                      <View key={c.id ?? "other"}>
                        {index > 0 ? <Divider inset={spacing.lg} /> : null}
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          onPress={() => (selected ? onClose() : run(() => actions.changeCategory(current, c.id)))}
                          style={({ pressed }) => [
                            styles.categoryRow,
                            pressed && { backgroundColor: theme.surfaceAlt },
                          ]}
                        >
                          <Text variant="body" numberOfLines={1} style={{ flex: 1 }}>
                            {c.name}
                          </Text>
                          {selected ? <Icon name="check" size={18} color={theme.tint} /> : null}
                        </Pressable>
                      </View>
                    );
                  })}
                </ScrollView>
              </>
            ) : (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityHint="Opens the item to edit it"
                  onPress={() => run(() => onOpen(current))}
                  style={({ pressed }) => [styles.preview, pressed && { backgroundColor: theme.surfaceAlt }]}
                >
                  <ItemImage uri={current.image_url} size={72} art={{ title: current.title, giftArt: current.gift_art }} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text variant="headline" numberOfLines={2}>
                      {current.title}
                    </Text>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                        flexWrap: "wrap",
                      }}
                    >
                      {current.price ? (
                        <Text variant="footnote" style={{ fontWeight: "600" }}>
                          {formatPrice(current.price)}
                        </Text>
                      ) : null}
                      <Text variant="footnote" tone="tertiary" numberOfLines={1}>
                        {category?.name ?? "Other"}
                      </Text>
                    </View>
                    {status.tag ? (
                      <View style={{ flexDirection: "row" }}>
                        <Pill label={status.tag.label} tone={TAG_TONE[status.tag.kind]} />
                      </View>
                    ) : null}
                  </View>
                  <Icon name="chevronRight" size={16} color={theme.textTertiary} />
                </Pressable>

                <View style={styles.tiles}>
                  {tiles.map((tile) => {
                    const color = tile.danger ? theme.danger : tile.active ? theme.tint : theme.text;
                    return (
                      <Pressable
                        key={tile.key}
                        accessibilityRole="button"
                        accessibilityLabel={tile.key === "remove" ? removeLabel(current) : tile.label}
                        accessibilityState={{
                          selected: tile.active,
                          disabled: tile.disabled,
                        }}
                        disabled={tile.disabled}
                        onPress={tile.onPress}
                        style={({ pressed }) => [
                          styles.tile,
                          {
                            backgroundColor: tile.danger
                              ? theme.dangerSoft
                              : tile.active
                                ? theme.tintSoft
                                : theme.surfaceAlt,
                            opacity: tile.disabled ? 0.4 : pressed ? 0.7 : 1,
                          },
                        ]}
                      >
                        <Icon name={tile.icon} size={22} color={color} />
                        <Text variant="caption" numberOfLines={2} style={{ color, textAlign: "center" }}>
                          {tile.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {more.length > 0 ? (
                  <View style={{ paddingBottom: spacing.xs }}>
                    {more.map((row) => (
                      <Pressable
                        key={row.key}
                        accessibilityRole="button"
                        onPress={row.onPress}
                        style={({ pressed }) => [styles.moreRow, pressed && { backgroundColor: theme.surfaceAlt }]}
                      >
                        <Text variant="subhead" tone="tint">
                          {row.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </>
            )}
          </Animated.View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { backgroundColor: "rgba(0,0,0,0.45)" },
  center: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
  },
  card: {
    width: "100%",
    maxWidth: 380,
    borderRadius: radius.xl,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  preview: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.lg,
  },
  tiles: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  tile: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 76,
    paddingHorizontal: 4,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
  },
  moreRow: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  categoryHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.lg,
  },
  categoryRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
  },
});
