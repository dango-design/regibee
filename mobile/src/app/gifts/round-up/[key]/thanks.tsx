// The round-up's second half: who's left to thank. A giver from a list who left
// an email gets the list's own thank-you (registry/[id]/say-thanks.tsx). For
// anyone else, Text opens a message to send from the phone, and Regibee sends
// nothing. The website's ThanksStep (src/components/gift-history/roundup-page.tsx).

import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { entryName, type HistoryGift } from "@shared/gift-history";
import type { RoundupPageData } from "@shared/gift-history-page-types";
import { giftsToThank, isInRoundup, thanksText } from "@shared/gift-roundup";
import { smsLink } from "@shared/text-invites";

import { faceOf, GiftFaces } from "@/components/gift-history/faces";
import { Icon } from "@/components/icon";
import { ItemImage } from "@/components/item-image";
import { Button, Divider, EmptyState, ErrorState, haptic, LoadingState, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useGiftAction, useRoundup } from "@/lib/gift-history-data";
import { pageContent } from "@/lib/layout";
import { radius, spacing, useTheme } from "@/lib/theme";

export default function RoundupThanksScreen() {
  const theme = useTheme();
  const { key } = useLocalSearchParams<{ key: string }>();
  const page = useRoundup(key);
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.lg, paddingBottom: 48 })}
    >
      {page.data ? (
        <Thanks data={page.data} />
      ) : page.data === null ? (
        <EmptyState icon="gift" title="This page is gone" />
      ) : page.isError ? (
        <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} />
      ) : (
        <LoadingState />
      )}
    </ScrollView>
  );
}

function Thanks({ data }: { data: RoundupPageData }) {
  const theme = useTheme();
  const { roundup, history, thanked } = data;
  const { run } = useGiftAction();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const todo = giftsToThank(history.gifts, roundup, thanked);
  const todoIds = new Set(todo.map((gift) => gift.id));
  const said = history.gifts.filter((gift) => gift.way === "in" && isInRoundup(gift, roundup) && !todoIds.has(gift.id));
  const peopleOf = (gift: HistoryGift) => history.people.filter((person) => gift.people.includes(person.key));

  async function mark(gift: HistoryGift, done: boolean) {
    setBusy(gift.id);
    setError(null);
    try {
      await run("setGiftThanked", [{ id: gift.id, source: gift.source }, roundup.key, done]);
      if (done) haptic("success");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function text(gift: HistoryGift) {
    setError(null);
    try {
      await Linking.openURL(smsLink(null, thanksText(gift), Platform.OS === "android" ? "android" : "ios"));
    } catch {
      setError("This phone can't send texts.");
    }
  }

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            // Past the round-up's fields too, to where it was opened from.
            <Button title={todo.length > 0 ? "Later" : "Done"} size="small" variant="ghost" onPress={() => router.dismissAll()} />
          ),
        }}
      />
      <Text variant="callout" tone="secondary" accessibilityLiveRegion="polite">
        {todo.length > 0 ? `${todo.length} left for ${roundup.title}.` : "That's everyone."}
      </Text>
      {error ? (
        <Text variant="footnote" tone="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      {todo.length > 0 ? (
        <View style={[styles.list, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {todo.map((gift, i) => {
            const people = peopleOf(gift);
            const name = entryName(people);
            const { thank } = gift;
            return (
              <View key={gift.id}>
                {i > 0 ? <Divider inset={spacing.lg} /> : null}
                <View style={styles.one}>
                  <View style={styles.top}>
                    <ItemImage uri={gift.imageUrl} size={56} art={{ title: gift.title, giftArt: gift.giftArt }} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text variant="headline">{name}</Text>
                      <Text variant="subhead" tone="secondary">
                        {gift.title}
                      </Text>
                    </View>
                    <GiftFaces people={people.map(faceOf)} />
                  </View>
                  <View style={styles.buttons}>
                    {thank ? (
                      <Button
                        title="Email thanks"
                        accessibilityLabel={`Email thanks to ${name} for ${gift.title}`}
                        icon="heart"
                        size="medium"
                        onPress={() =>
                          router.push({ pathname: "/registry/[id]/say-thanks", params: { id: thank.registryId, giftId: gift.id } })
                        }
                      />
                    ) : (
                      <Button
                        title="Text"
                        accessibilityLabel={`Text ${name} about ${gift.title}`}
                        icon="message"
                        size="medium"
                        variant="secondary"
                        onPress={() => text(gift)}
                      />
                    )}
                    <Button
                      title="Already thanked"
                      accessibilityLabel={`Already thanked ${name} for ${gift.title}`}
                      icon="check"
                      size="medium"
                      variant="secondary"
                      loading={busy === gift.id}
                      onPress={() => mark(gift, true)}
                    />
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
      {said.length > 0 ? (
        <View accessibilityLabel="Thanked" style={{ gap: spacing.xs }}>
          {said.map((gift) => (
            <View key={gift.id} style={styles.said}>
              <Icon name="check" size={15} color={theme.success} weight="semibold" />
              <Text variant="subhead" tone="secondary" style={{ flexShrink: 1 }}>
                {`${entryName(peopleOf(gift))}, ${gift.title}`}
              </Text>
              {/* Marked here, so it can be taken back here. A thank-you Regibee sent can't. */}
              {gift.source === "noted" || thanked.includes(gift.id) ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Undo thanks for ${gift.title}`}
                  hitSlop={8}
                  disabled={busy === gift.id}
                  onPress={() => {
                    haptic();
                    void mark(gift, false);
                  }}
                  style={({ pressed }) => ({ paddingHorizontal: spacing.xs, opacity: pressed || busy === gift.id ? 0.5 : 1 })}
                >
                  <Text variant="subhead" tone="tint" style={{ fontWeight: "600" }}>
                    Undo
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  list: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  one: { gap: spacing.md, padding: spacing.lg },
  top: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  said: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 36 },
});
