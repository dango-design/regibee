// What "Add to registry" opens on the baby checklist for an entry with picks
// (src/lib/checklist-picks.ts): what to think about, and two or three popular
// products. A pick opens the add screen with its link, which reads the page
// as if the owner had pasted it. The website's version is
// src/components/checklist-picks-dialog.tsx.

import { router, Stack, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { checklistEntry } from "@shared/checklist-matching";
import { pickTitle, picksFor, type ChecklistPick } from "@shared/checklist-picks";

import { Icon } from "@/components/icon";
import { Button, EmptyState, ErrorState, haptic, LoadingState, Text } from "@/components/ui";
import { errorMessage, useAddChecklistItem, useRegistry } from "@/lib/data";
import { storeLabel } from "@/lib/product";
import { radius, spacing, useTheme } from "@/lib/theme";

export default function ChecklistPicksScreen() {
  const { id, entry: key } = useLocalSearchParams<{ id: string; entry: string }>();
  const theme = useTheme();
  const registry = useRegistry(id);
  const add = useAddChecklistItem(id);

  const info = checklistEntry(key);
  const picks = info ? picksFor(info.entry) : null;
  if (!info || !picks) return <EmptyState icon="error" title="That isn't on the checklist" />;
  const { entry, category } = info;

  const detail = registry.data;
  if (!detail) {
    return registry.isError ? (
      <ErrorState message={errorMessage(registry.error)} onRetry={() => registry.refetch()} />
    ) : (
      <LoadingState />
    );
  }

  const categoryId = detail.categories.find((c) => c.name.toLowerCase() === category.name.toLowerCase())?.id ?? "";

  /** The add screen, filled in for this entry, with the pick's link if one was chosen. */
  function openAdd(pick?: ChecklistPick) {
    haptic();
    router.replace({
      pathname: "/add",
      params: {
        registryId: id,
        categoryId,
        quantity: String(entry.suggestedQuantity),
        notes: entry.description ?? "",
        checklistEntry: entry.key,
        ...(pick ? { url: pick.url, title: pickTitle(pick) } : {}),
      },
    });
  }

  /** Adds the entry with no product, so guests choose one. */
  function letGuestsChoose() {
    add.mutate(
      {
        name: entry.name,
        key: entry.key,
        categoryId: categoryId || null,
        quantity: entry.suggestedQuantity,
        description: entry.description,
      },
      {
        onSuccess: () => {
          haptic("success");
          router.back();
        },
        onError: (e) => Alert.alert("Couldn't add it", errorMessage(e)),
      }
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: entry.name }} />
      <ScrollView
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: 60 }}
      >
        <View style={{ gap: spacing.xs }}>
          <Text variant="headline">Think about</Text>
          {picks.thinkAbout.map((point) => (
            <View key={point} style={{ flexDirection: "row", gap: spacing.sm }}>
              <Text variant="subhead" tone="secondary">
                •
              </Text>
              <Text variant="subhead" tone="secondary" style={{ flex: 1 }}>
                {point}
              </Text>
            </View>
          ))}
        </View>

        <View style={{ gap: spacing.sm }}>
          <Text variant="headline">Popular picks</Text>
          {picks.picks.map((pick) => {
            const title = pickTitle(pick);
            const store = storeLabel(pick.url) ?? "the store";
            return (
              <View key={pick.url} style={[styles.pick, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="subhead" style={{ fontWeight: "600" }}>
                    {title}
                  </Text>
                  <Text variant="footnote" tone="tertiary">
                    {pick.goodFor}
                  </Text>
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel={`${title}, ${pick.price} at ${store}`}
                    hitSlop={6}
                    onPress={() => {
                      haptic();
                      void WebBrowser.openBrowserAsync(pick.url);
                    }}
                    style={({ pressed }) => [styles.store, { opacity: pressed ? 0.6 : 1 }]}
                  >
                    <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
                      {pick.price} at {store}
                    </Text>
                    <Icon name="external" size={11} color={theme.textTertiary} />
                  </Pressable>
                </View>
                <Button
                  title="Add"
                  icon="add"
                  size="small"
                  variant="secondary"
                  accessibilityLabel={`Add ${title}`}
                  disabled={add.isPending}
                  onPress={() => openAdd(pick)}
                />
              </View>
            );
          })}
        </View>

        <View style={{ gap: spacing.sm }}>
          <Button title="Add a different one" icon="link" variant="secondary" disabled={add.isPending} onPress={() => openAdd()} />
          <Button title="Let guests choose" variant="ghost" loading={add.isPending} onPress={letGuestsChoose} />
        </View>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  pick: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  store: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", marginTop: 2 },
});
