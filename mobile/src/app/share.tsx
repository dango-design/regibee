// What another app shared to Regibee: a product link, usually with its name.
// On iPhone, a page shared from Safari arrives already read (see
// app.config.ts), so the form fills in at once. It goes on one of the owner's
// registries, or in their gift ideas, which the "Add to" row offers after the
// registries, like one more list.
//
// A reel, a TikTok or another post isn't a product, so it's saved to
// Inspiration right away instead (src/components/save-to-inspiration.tsx).

import { router, Stack } from "expo-router";
import { useShareIntentContext } from "expo-share-intent";
import { useMemo, useState } from "react";
import { View } from "react-native";

import { isSocialPost } from "@shared/inspiration";

import { Icon } from "@/components/icon";
import { ItemEditor } from "@/components/item-editor";
import { SaveToInspiration } from "@/components/save-to-inspiration";
import { Button, EmptyState, haptic, LoadingState, Text } from "@/components/ui";
import { useRegistries } from "@/lib/data";
import { rememberRegistry, useDefaultRegistry } from "@/lib/last-registry";
import { parseReadProduct, parseSharedText } from "@/lib/product";
import { spacing, useTheme } from "@/lib/theme";

export default function ShareScreen() {
  const theme = useTheme();
  const { shareIntent, hasShareIntent, resetShareIntent } = useShareIntentContext();
  const registries = useRegistries();
  const fallback = useDefaultRegistry(registries.data);
  const [chosen, setChosen] = useState<string | null>(null);
  const [added, setAdded] = useState<{ registryId: string; title: string } | null>(null);
  // The link the owner chose to keep in Inspiration instead of on a list.
  const [kept, setKept] = useState<string | null>(null);
  const registryId = chosen ?? fallback ?? null;

  const shared = useMemo(() => {
    const read = (() => {
      const raw = shareIntent.meta?.["regibee:product"];
      if (!raw) return null;
      try {
        return parseReadProduct(JSON.parse(raw));
      } catch {
        return null;
      }
    })();
    const { url, title } = parseSharedText(shareIntent.text, read?.url || shareIntent.webUrl, shareIntent.meta?.title);
    return { url, title, product: read && (read.isProduct || read.price != null) ? read : null };
  }, [shareIntent]);

  function close() {
    resetShareIntent();
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }

  /** Opens the gift idea form (src/app/idea.tsx) with what was shared. */
  function saveAsGiftIdea() {
    resetShareIntent();
    router.replace({
      pathname: "/idea",
      params: { url: shared.url ?? undefined, title: shared.title ?? undefined },
    });
  }

  const cancel = (
    <Stack.Screen
      options={{
        headerLeft: () => (
          <Text variant="body" tone="tint" onPress={close} accessibilityRole="button" suppressHighlighting>
            {added ? "Done" : "Cancel"}
          </Text>
        ),
      }}
    />
  );

  if (shared.url && (isSocialPost(shared.url) || kept === shared.url)) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        {cancel}
        <SaveToInspiration
          // Start over if a new share arrives while this one is open.
          key={shared.url}
          url={shared.url}
          title={shared.title}
          onDone={(then) => {
            if (!then) return close();
            resetShareIntent();
            then();
          }}
        />
      </View>
    );
  }

  if (added) {
    const registry = registries.data?.find((r) => r.id === added.registryId);
    return (
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        {cancel}
        <EmptyState
          icon="checkCircle"
          title="Added"
          message={`“${added.title}” is on ${registry?.title ?? "your registry"}.`}
          action={
            <View style={{ width: "100%", maxWidth: 320, gap: spacing.sm }}>
              <Button
                title="See the registry"
                onPress={() => {
                  resetShareIntent();
                  router.replace({ pathname: "/registry/[id]", params: { id: added.registryId } });
                }}
              />
              <Button title="Done" variant="secondary" onPress={close} />
            </View>
          }
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      {cancel}
      {!hasShareIntent && !shared.url ? (
        <EmptyState
          icon="link"
          title="There's no link to add"
          message="Share it again from the product's page."
          action={
            <Button
              title="Go to my registries"
              onPress={() => {
                resetShareIntent();
                router.replace("/");
              }}
            />
          }
        />
      ) : fallback === undefined ? (
        <LoadingState />
      ) : !registryId ? (
        <EmptyState
          icon="gift"
          title="You don't have a registry yet"
          message="Save it as a gift idea instead. Only you can see it. Or create a registry first, then share it again."
          action={
            <View style={{ width: "100%", maxWidth: 320, gap: spacing.sm }}>
              <Button title="Save as a gift idea" icon="sparkles" onPress={saveAsGiftIdea} />
              <Button title="Save to Inspiration" icon="bookmark" variant="secondary" onPress={() => setKept(shared.url)} />
              <Button title="Create a registry" icon="add" variant="secondary" onPress={() => router.push("/new-registry")} />
            </View>
          }
        />
      ) : (
        <ItemEditor
          // Start over if a new share arrives while this one is open.
          key={`${shared.url}|${shared.title}`}
          mode="add"
          registryId={registryId}
          registries={registries.data}
          onRegistryChange={setChosen}
          onChooseGiftIdea={saveAsGiftIdea}
          onChooseInspiration={shared.url ? () => setKept(shared.url) : undefined}
          initialLink={shared.url}
          initialTitle={shared.title}
          initialProduct={shared.product}
          header={
            shared.product ? (
              <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center" }}>
                <Icon name="checkCircle" size={16} color={theme.success} />
                <Text variant="footnote" tone="secondary">
                  Read from the page you shared.
                </Text>
              </View>
            ) : null
          }
          onDone={(result) => {
            if (result.type !== "added") return;
            rememberRegistry(result.registryId);
            haptic("success");
            setAdded({ registryId: result.registryId, title: result.title });
            // Handled, so opening the app later doesn't offer it again.
            resetShareIntent();
          }}
        />
      )}
    </View>
  );
}
