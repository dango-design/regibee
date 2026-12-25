// Save something to Inspiration, or change a save's name and note. A link or a
// note is enough. The website's dialog is src/components/inspiration-dialog.tsx.
// A shared reel or TikTok doesn't come here: it's saved right away
// (src/components/save-to-inspiration.tsx).

import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { INSPIRATION_NOTE_MAX, INSPIRATION_TITLE_MAX, inspirationName } from "@shared/inspiration";

import { HeaderMenu } from "@/components/header-menu";
import { Icon } from "@/components/icon";
import { KeyboardFooter, KeyboardScrollView, useKeyboardFooter } from "@/components/keyboard";
import { PasteLinkButton } from "@/components/paste-link-button";
import { Button, Field, haptic, IconButton, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { pageContent } from "@/lib/layout";
import { parseSharedText } from "@/lib/product";
import { setSavedNotice, useDeleteInspiration, useInspirations, useSaveInspiration, useUpdateInspiration } from "@/lib/saved-data";
import { spacing, useTheme } from "@/lib/theme";

export default function InspirationScreen() {
  const params = useLocalSearchParams<{ id?: string; url?: string; title?: string }>();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const keyboardFooter = useKeyboardFooter();
  const saves = useInspirations();
  const create = useSaveInspiration();
  const update = useUpdateInspiration();
  const remove = useDeleteInspiration();
  const save = params.id ? saves.data?.find((one) => one.id === params.id) : undefined;

  const [link, setLink] = useState(params.url ?? "");
  const [title, setTitle] = useState(save?.title ?? params.title ?? "");
  const [note, setNote] = useState(save?.note ?? "");
  const [error, setError] = useState<string | null>(null);

  function done(notice: string) {
    haptic("success");
    setSavedNotice("inspiration", notice);
    router.back();
  }

  function submit() {
    setError(null);
    const onError = (e: unknown) => setError(errorMessage(e));
    if (save) {
      update.mutate({ id: save.id, input: { title, note } }, { onSuccess: () => done("Saved your changes."), onError });
      return;
    }
    create.mutate(
      { url: link, title, note },
      {
        onSuccess: (result) =>
          done(result.already ? "You saved that one before." : `Saved “${inspirationName(result.save)}”.`),
        onError,
      }
    );
  }

  function confirmDelete() {
    if (!save) return;
    Alert.alert(`Delete “${inspirationName(save)}”?`, "You can't undo this.", [
      { text: "Keep it", style: "cancel" },
      {
        text: "Delete it",
        style: "destructive",
        onPress: () => {
          remove.mutate(save.id, {
            onSuccess: () => setSavedNotice("inspiration", `Deleted “${inspirationName(save)}”.`),
            onError: (e) => Alert.alert("It wasn't deleted", errorMessage(e)),
          });
          router.back();
        },
      },
    ]);
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: save ? "Edit inspiration" : "Save inspiration",
          headerLeft:
            Platform.OS === "ios"
              ? () => <IconButton icon="close" accessibilityLabel="Cancel" onPress={() => router.back()} />
              : undefined,
          headerRight: save
            ? () => (
                <HeaderMenu
                  accessibilityLabel="More actions"
                  title={inspirationName(save)}
                  choices={[{ label: "Delete", icon: "trash", destructive: true, onPress: confirmDelete }]}
                />
              )
            : undefined,
        }}
      />
      <KeyboardScrollView
        bottomOffset={keyboardFooter.bottomOffset}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl })}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}>
          <Icon name="lock" size={15} color={theme.textSecondary} />
          <Text variant="footnote" tone="secondary" style={{ flex: 1 }}>
            Only you can see this.
          </Text>
        </View>
        {save ? null : (
          <Field
            label="Link"
            value={link}
            onChangeText={setLink}
            placeholder="https://www.example.com/..."
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            trailing={!link ? <PasteLinkButton compact onPaste={(text) => setLink(parseSharedText(text).url ?? text.trim())} /> : null}
          />
        )}
        <Field
          label="Note (optional)"
          value={note}
          onChangeText={setNote}
          placeholder="Cozy reading corner, the lamp at the end…"
          maxLength={INSPIRATION_NOTE_MAX}
          multiline
        />
        <Field
          label="Name (optional)"
          value={title}
          onChangeText={setTitle}
          placeholder={save ? inspirationName({ ...save, title: null }) : undefined}
          maxLength={INSPIRATION_TITLE_MAX}
        />
      </KeyboardScrollView>
      <KeyboardFooter
        {...keyboardFooter.footerProps}
        style={{ padding: spacing.lg, paddingBottom: Math.max(insets.bottom, spacing.lg), gap: spacing.sm }}
      >
        {error ? (
          <Text variant="footnote" tone="danger" style={{ textAlign: "center" }}>
            {error}
          </Text>
        ) : null}
        <Button title="Save" onPress={submit} loading={create.isPending || update.isPending} />
      </KeyboardFooter>
    </>
  );
}
