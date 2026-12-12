// A list on the home screen: a colored cover with its countdown, then its
// name, a progress bar and one line about its gifts.
//
// The card keeps to what tells the owner how the list is doing. Its total
// value, item count, who gave what and the link to its public page are on
// the list's own screen. The cover is the list's photo, or without one, the
// band from the top of the list's screen, in the color and pattern its owner
// picked (@shared/list-headers), as on the website's card. A list someone
// else also manages shows their faces at the cover's right.

import { Image } from "expo-image";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { listVisibility } from "@shared/list-access";
import { NEW_GIFTS_HIDDEN } from "@shared/gifts";
import { headerChoice, listHeader } from "@shared/list-headers";
import { countdownLabel, listTint } from "@shared/occasions";
import { copyForRegistry } from "@shared/registry-copy";

import { BandPattern } from "@/components/band-pattern";
import { Icon } from "@/components/icon";
import { useTintColors } from "@/components/invitation/colors";
import { ListProgressBar } from "@/components/list-progress";
import { ManagerFaces, sharedWithLabel } from "@/components/manager-faces";
import { ProgressBar, Text } from "@/components/ui";
import { occasionLabel } from "@/lib/occasion";
import { radius, spacing, useTheme } from "@/lib/theme";
import type { RegistrySummary } from "@/lib/types";

/** "23 of 48 gifted", or "No items yet". */
function giftedText(registry: RegistrySummary): string {
  if (registry.totalItems === 0) return "No items yet";
  return `${registry.fulfilledItems} of ${registry.totalItems} gifted`;
}

export function ListCoverCard({
  registry,
  today,
  onPress,
  style,
}: {
  registry: RegistrySummary;
  today: string;
  onPress: () => void;
  /** Lets a grid make the cards in a row the same height. */
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const colors = useTintColors(listTint(registry.registry_type ?? "baby", registry.event_type));
  // The header the owner picked, or the default light teal with dots.
  const header = listHeader(headerChoice(registry.settings));
  const tones = theme.dark ? header.color.dark : header.color.light;
  // As on the website's card, the countdown shows only while the date is ahead.
  const when =
    registry.event_date && registry.event_date >= today
      ? countdownLabel(registry.event_date, today, registry.registry_type ?? "baby")
      : null;
  const isPrivate = listVisibility(registry) === "private";
  const progress = registry.totalItems > 0 ? registry.fulfilledItems / registry.totalItems : 0;
  const newThisWeek = registry.giftsThisWeek ?? 0;
  // Done once nothing is left to buy, whether guests gave it or the owner
  // bought it, as on the website's card. Older servers send no progress.
  const allDone =
    registry.totalItems > 0 &&
    (registry.progress ? registry.progress.toBuy === 0 : registry.fulfilledItems >= registry.totalItems);
  // A finished list celebrates instead of counting new gifts, as on the website.
  const newText = allDone ? null : newThisWeek > 0 ? `${newThisWeek} new this week` : null;
  // Until some gifts are revealed to an owner who hides them, the card only
  // says they're hidden. Then it counts those. Older servers send no number.
  const allHidden = registry.reservationsHidden && !registry.revealedGifts;
  const newHidden = registry.reservationsHidden && !allHidden && !allDone;
  // Everyone else who manages it. Older servers send none.
  const managers = registry.managers ?? [];

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[
        registry.title,
        occasionLabel(registry),
        when,
        isPrivate ? "Private" : null,
        managers.length > 0 ? sharedWithLabel(managers) : null,
        allHidden ? "What's been reserved is hidden from you" : giftedText(registry),
        allDone && !allHidden ? "All done" : null,
        newHidden ? NEW_GIFTS_HIDDEN : newText,
      ]
        .filter(Boolean)
        .join(". ")}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] },
        style,
      ]}
    >
      <View style={[styles.cover, { backgroundColor: registry.photo_url ? colors.fill : tones.bg }]}>
        {registry.photo_url ? (
          <Image source={{ uri: registry.photo_url }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="memory-disk" />
        ) : (
          <BandPattern patternId={header.pattern.id} color={tones.pattern} />
        )}
        <View style={styles.badges}>
          {when ? (
            <View style={[styles.badge, { backgroundColor: theme.surface }]}>
              <Text variant="caption" style={{ color: registry.photo_url ? colors.ink : tones.ink, fontWeight: "700" }}>
                {when}
              </Text>
            </View>
          ) : null}
          {isPrivate || managers.length > 0 ? (
            <View style={{ marginLeft: "auto", flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              {isPrivate ? (
                <View style={[styles.badge, { backgroundColor: theme.surface }]}>
                  <Icon name="lock" size={11} color={theme.textSecondary} weight="bold" />
                  <Text variant="caption" tone="secondary" style={{ fontWeight: "700" }}>
                    Private
                  </Text>
                </View>
              ) : null}
              {/* Taller than the badges, so it takes no height: the countdown stays level with other cards'. */}
              <View style={{ marginVertical: -4 }}>
                <ManagerFaces managers={managers} />
              </View>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.body}>
        {/* Only read out: the card shows the occasion's name nowhere else. */}
        <Text variant="title" numberOfLines={2} style={{ fontSize: 21, lineHeight: 26 }}>
          {registry.title}
        </Text>
        {allHidden ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon name="eyeSlash" size={14} color={theme.textSecondary} />
            <Text variant="footnote" tone="secondary" numberOfLines={1} style={{ flexShrink: 1 }}>
              What&apos;s been reserved is hidden from you
            </Text>
          </View>
        ) : (
          <>
            {registry.totalItems > 0 ? (
              registry.progress ? (
                <ListProgressBar progress={registry.progress} boughtLabel={copyForRegistry(registry).selfPurchasedProgress} />
              ) : (
                <ProgressBar value={progress} />
              )
            ) : null}
            <View style={styles.giftLine}>
              <Text variant="footnote" tone="secondary">
                {giftedText(registry)}
                {allDone || newHidden || newText ? " ·" : null}
              </Text>
              {newHidden ? (
                <>
                  <Icon name="eyeSlash" size={13} color={theme.textSecondary} />
                  <Text variant="footnote" tone="secondary">
                    {NEW_GIFTS_HIDDEN}
                  </Text>
                </>
              ) : null}
              {allDone ? <Icon name="party" size={13} color={theme.success} /> : null}
              {!newHidden && (allDone || newText) ? (
                <Text variant="footnote" tone="success" style={{ fontWeight: "600" }}>
                  {allDone ? "All done" : newText}
                </Text>
              ) : null}
            </View>
          </>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xl - 2, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  cover: { height: 108, overflow: "hidden" },
  badges: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: 14 },
  badge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  body: { paddingHorizontal: spacing.lg, paddingTop: 14, paddingBottom: spacing.lg, gap: spacing.sm },
  giftLine: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 4 },
});
