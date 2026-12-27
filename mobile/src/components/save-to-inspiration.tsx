// Saves a shared link to Inspiration (Saved → Inspiration) as soon as it's
// shown, then offers a note. The share screen shows it for a reel, a TikTok or
// another post, and for any link the owner chose to keep there.

import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { INSPIRATION_NOTE_MAX, inspirationName, type Inspiration } from "@shared/inspiration";

import { Icon } from "@/components/icon";
import { KeyboardFooter, KeyboardScrollView, useKeyboardFooter } from "@/components/keyboard";
import { Button, ErrorState, Field, haptic, LoadingState, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { pageContent } from "@/lib/layout";
import { useSaveInspiration, useUpdateInspiration } from "@/lib/saved-data";
import { spacing, useTheme } from "@/lib/theme";

export function SaveToInspiration({
  url,
  title,
  onDone,
}: {
  url: string;
  title: string;
  /** Closes the screen. `then` runs in place of going back. */
  onDone: (then?: () => void) => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const keyboardFooter = useKeyboardFooter();
  const create = useSaveInspiration();
  const update = useUpdateInspiration();
  const [saved, setSaved] = useState<{ save: Inspiration; already: boolean } | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  function save() {
    create.mutate(
      { url, title },
      {
        onSuccess: (result) => {
          haptic("success");
          setSaved(result);
          setNote(result.save.note ?? "");
        },
      }
    );
  }

  // Once for each share. Saving the same link twice finds the first save, so
  // a second run couldn't make a copy either.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    save();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, for the link it was opened with
  }, []);

  /** Saves the note if it changed, then closes. */
  function finish(then?: () => void) {
    if (!saved) return;
    if (note.trim() === (saved.save.note ?? "")) {
      onDone(then);
      return;
    }
    setError(null);
    update.mutate(
      { id: saved.save.id, input: { title: saved.save.title, note } },
      { onSuccess: () => onDone(then), onError: (e) => setError(errorMessage(e)) }
    );
  }

  if (create.isError) return <ErrorState message={errorMessage(create.error)} onRetry={save} />;
  if (!saved) return <LoadingState />;

  return (
    <>
      <KeyboardScrollView
        bottomOffset={keyboardFooter.bottomOffset}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl })}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "center" }} accessibilityLiveRegion="polite">
          <Icon name="checkCircle" size={28} color={theme.success} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="headline">{saved.already ? "Already in Inspiration" : "Saved to Inspiration"}</Text>
            <Text variant="footnote" tone="secondary" numberOfLines={2}>
              {inspirationName(saved.save)}. Only you can see it.
            </Text>
          </View>
        </View>
        <Field
          label="Note (optional)"
          value={note}
          onChangeText={setNote}
          placeholder="Cozy reading corner, the lamp at the end…"
          maxLength={INSPIRATION_NOTE_MAX}
          multiline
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
        <Button title="Done" onPress={() => finish()} loading={update.isPending} />
        {/* Only the product goes on the list, so the form opens empty. */}
        <Button
          title="Add a product to a wishlist"
          icon="add"
          variant="secondary"
          disabled={update.isPending}
          onPress={() => finish(() => router.replace({ pathname: "/add", params: { from: "inspiration" } }))}
        />
      </KeyboardFooter>
    </>
  );
}
