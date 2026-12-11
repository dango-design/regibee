import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";

import { CHECK_IN_TEXT, isOpenToTidy, TIDY_UP_TEXT, tidyUpRevealedText } from "@shared/gift-checkin";

import { Icon } from "@/components/icon";
import { Button, Divider, haptic, Text } from "@/components/ui";
import { errorMessage, removeItemWording, useAnswerGiftCheckIn, useDeleteItem, useToggleItem } from "@/lib/data";
import type { Item } from "@/lib/types";
import { spacing, useTheme } from "@/lib/theme";

/**
 * The gift check-in (@shared/gift-checkin), under the list's summary card
 * while its owner hides what's been reserved from themselves, as on the
 * website (GiftCheckInCard). It asks whether to see what's been reserved so
 * far. After "Show gifts", the list reloads with those gifts, and the card
 * asks what the owner got, bought themselves or doesn't want anymore. It
 * stays until Done.
 */
export function GiftCheckInCard({
  registryId,
  due,
  items,
  revealedCount,
  onMarkGifted,
  onOpenGifts,
}: {
  registryId: string;
  /** The list's data says to ask (giftCheckInDue). */
  due: boolean;
  items: Item[];
  /** Gifts the owner sees now. */
  revealedCount: number;
  /** Opens "Mark as gifted" for an item. */
  onMarkGifted: (item: Item) => void;
  /** Opens Gift activity. */
  onOpenGifts: () => void;
}) {
  const theme = useTheme();
  const answer = useAnswerGiftCheckIn(registryId);
  const { mutate: toggleItem } = useToggleItem();
  const { mutate: removeItem } = useDeleteItem();
  const [stage, setStage] = useState<"ask" | "tidy" | "closed">("ask");

  if (stage === "closed" || (stage === "ask" && !due)) return null;

  const card = [styles.card, { backgroundColor: theme.surface, borderColor: theme.border }];

  if (stage === "ask") {
    const reply = (choice: "show" | "later") =>
      answer.mutate(choice, {
        onSuccess: () => {
          haptic("success");
          setStage(choice === "show" ? "tidy" : "closed");
        },
        onError: (e) => Alert.alert("That didn't work", errorMessage(e)),
      });
    return (
      <View style={[card, styles.ask]}>
        <View style={styles.title}>
          <Icon name="eyeSlash" size={18} color={theme.textSecondary} />
          <Text variant="subhead" style={{ flex: 1, fontWeight: "600" }} accessibilityRole="header">
            {CHECK_IN_TEXT.title}
          </Text>
        </View>
        <Text variant="footnote" tone="secondary">
          {CHECK_IN_TEXT.body}
        </Text>
        <View style={styles.buttons}>
          <Button
            title={CHECK_IN_TEXT.show}
            size="small"
            style={{ flex: 1 }}
            loading={answer.isPending && answer.variables === "show"}
            disabled={answer.isPending}
            onPress={() => reply("show")}
          />
          <Button
            title={CHECK_IN_TEXT.later}
            size="small"
            variant="secondary"
            style={{ flex: 1 }}
            loading={answer.isPending && answer.variables === "later"}
            disabled={answer.isPending}
            onPress={() => reply("later")}
          />
        </View>
      </View>
    );
  }

  const open = items.filter(isOpenToTidy);
  const revealed = tidyUpRevealedText(revealedCount);

  function remove(item: Item) {
    // The same words as removing it from its row (removeItemWording).
    const wording = removeItemWording(item);
    const message =
      (item.otherLists ?? []).length === 0 && item.quantity_fulfilled > 0
        ? "Its gifts go with it, and each giver gets an email. This cannot be undone."
        : wording.message;
    Alert.alert(wording.title, message, [
      { text: "Cancel", style: "cancel" },
      {
        text: wording.button,
        style: "destructive",
        onPress: () => removeItem(item, { onError: (e) => Alert.alert("Couldn't remove it", errorMessage(e)) }),
      },
    ]);
  }

  return (
    <View style={card}>
      <View style={styles.header}>
        <Text variant="subhead" style={{ flex: 1, fontWeight: "600" }} accessibilityRole="header">
          {TIDY_UP_TEXT.title}
        </Text>
        <Button title={TIDY_UP_TEXT.done} size="small" variant="ghost" onPress={() => setStage("closed")} />
      </View>
      <View style={styles.intro}>
        {revealed ? (
          <Text variant="footnote" tone="secondary">
            {`${revealed} `}
            <Text variant="footnote" tone="tint" style={{ fontWeight: "600" }} onPress={onOpenGifts} accessibilityRole="link">
              See who gave what
            </Text>
          </Text>
        ) : null}
        <Text variant="footnote" tone="secondary">
          {open.length > 0 ? TIDY_UP_TEXT.body : TIDY_UP_TEXT.empty}
        </Text>
      </View>
      {open.map((item) => (
        <View key={item.id}>
          <Divider />
          <View style={styles.row}>
            <Text variant="subhead" numberOfLines={2}>
              {item.title}
            </Text>
            <View style={styles.buttons}>
              <Button
                title={TIDY_UP_TEXT.gifted}
                size="small"
                variant="secondary"
                style={{ flex: 1 }}
                accessibilityLabel={`${TIDY_UP_TEXT.gifted}: ${item.title}`}
                onPress={() => onMarkGifted(item)}
              />
              <Button
                title={TIDY_UP_TEXT.bought}
                size="small"
                variant="secondary"
                style={{ flex: 1 }}
                accessibilityLabel={`${TIDY_UP_TEXT.bought}: ${item.title}`}
                onPress={() => {
                  haptic("success");
                  toggleItem(
                    { item, field: "is_parent_purchased" },
                    { onError: (e) => Alert.alert("Couldn't change it", errorMessage(e)) },
                  );
                }}
              />
              <Button
                title={TIDY_UP_TEXT.remove}
                size="small"
                variant="secondary"
                style={{ flex: 1 }}
                accessibilityLabel={`${TIDY_UP_TEXT.remove}: ${item.title}`}
                onPress={() => remove(item)}
              />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  ask: { padding: spacing.lg, gap: spacing.sm },
  title: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  header: { flexDirection: "row", alignItems: "center", paddingLeft: spacing.lg, paddingRight: spacing.xs, minHeight: 48 },
  intro: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.xs },
  row: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm },
  buttons: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.xs },
});
