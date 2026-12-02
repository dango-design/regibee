// What the screens of a list's Settings share (mobile/src/app/registry/[id]/settings/).
//
// They follow one save rule, as the website's Settings page does:
// - A control that sets one value (a row that opens a picker, a switch, a
//   radio row) saves as soon as it changes and says "Saved".
// - A group of text fields has one Save button.
// - Leaving with text that isn't saved asks first.

import { Stack, useLocalSearchParams, useNavigation, usePreventRemove } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert } from "react-native";

import { KeyboardScrollView } from "@/components/keyboard";
import { ErrorState, LoadingState, Text } from "@/components/ui";
import { errorMessage, useRegistry } from "@/lib/data";
import { pageContent } from "@/lib/layout";
import { spacing, useTheme } from "@/lib/theme";
import type { RegistryDetail } from "@/lib/types";

/** A settings screen for the list in the route: its title, and its content once the list has loaded. */
export function ListSettingsScreen({
  title,
  children,
}: {
  title: string | ((detail: RegistryDetail) => string);
  children: (detail: RegistryDetail) => ReactNode;
}) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const registry = useRegistry(id);
  const detail = registry.data;
  const shownTitle = detail && typeof title === "function" ? title(detail) : typeof title === "string" ? title : "";
  return (
    <>
      <Stack.Screen options={{ title: shownTitle }} />
      {detail ? (
        <KeyboardScrollView
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          style={{ backgroundColor: theme.background }}
          contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl, paddingBottom: 120 })}
        >
          {children(detail)}
        </KeyboardScrollView>
      ) : registry.isError ? (
        <ErrorState message={errorMessage(registry.error)} onRetry={() => registry.refetch()} />
      ) : (
        <LoadingState />
      )}
    </>
  );
}

export type SaveStatus = "idle" | "saving" | "saved";

/**
 * The state of a setting that saves as soon as it changes: "Saving…", then
 * "Saved" for two seconds, or the error. `run` saves, and returns whether it
 * worked.
 */
export function useSaveStatus() {
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  async function run(save: () => Promise<unknown>): Promise<boolean> {
    if (timer.current) clearTimeout(timer.current);
    setError(null);
    setStatus("saving");
    try {
      await save();
      setStatus("saved");
      timer.current = setTimeout(() => setStatus("idle"), 2000);
      return true;
    } catch (e) {
      setError(errorMessage(e));
      setStatus("idle");
      return false;
    }
  }
  /** What to say under the setting, or undefined for nothing. */
  const note = error ?? (status === "saving" ? "Saving…" : status === "saved" ? "Saved" : undefined);
  return { status, error, run, note, saving: status === "saving" };
}

/** The line under a setting that saves at once: "Saved", or its error. */
export function SaveNote({ note, error }: { note?: string; error?: string | null }) {
  if (!note) return null;
  return (
    <Text variant="footnote" tone={error ? "danger" : "tertiary"} accessibilityLiveRegion="polite" style={{ marginLeft: 4 }}>
      {note}
    </Text>
  );
}

/** A Save button's words: "Saved" for two seconds after it worked. */
export function useSavedLabel(label = "Save") {
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 2000);
    return () => clearTimeout(timer);
  }, [saved]);
  return [saved ? "Saved" : label, () => setSaved(true)] as const;
}

/** Asks before leaving a screen whose text fields aren't saved. */
export function useLeaveGuard(unsaved: boolean) {
  const navigation = useNavigation();
  usePreventRemove(unsaved, ({ data }) => {
    Alert.alert("Leave without saving?", "What you changed here isn't saved.", [
      { text: "Stay", style: "cancel" },
      { text: "Leave", style: "destructive", onPress: () => navigation.dispatch(data.action) },
    ]);
  });
}

/** An error under a group of fields. */
export function ErrorText({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <Text variant="footnote" tone="danger">
      {error}
    </Text>
  );
}
