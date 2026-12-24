// What the gift history's small forms share: a sheet with a scrolling body and
// a Save button that stays above the keyboard.

import { router, Stack } from "expo-router";
import type { ReactNode } from "react";
import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { GiftHistory } from "@shared/gift-history";

import { KeyboardFooter, KeyboardScrollView, useKeyboardFooter } from "@/components/keyboard";
import { Button, ErrorState, IconButton, LoadingState, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useGiftHistory } from "@/lib/gift-history-data";
import { pageContent } from "@/lib/layout";
import { spacing, useTheme } from "@/lib/theme";

/** Loads the history before it shows a form. Opened from another gift screen, it's there already. */
export function WithHistory({ title, children }: { title: string; children: (history: GiftHistory) => ReactNode }) {
  const { data, error, refetch } = useGiftHistory();
  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerLeft:
            Platform.OS === "ios"
              ? () => <IconButton icon="close" accessibilityLabel="Cancel" onPress={() => router.back()} />
              : undefined,
        }}
      />
      {data ? children(data.history) : error ? <ErrorState message={errorMessage(error)} onRetry={() => refetch()} /> : <LoadingState />}
    </>
  );
}

export function FormBody({
  children,
  error,
  save,
}: {
  children: ReactNode;
  error?: string | null;
  /** The button at the bottom. Without one, the form saves some other way. */
  save?: { title: string; loading: boolean; onPress: () => void };
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const footer = useKeyboardFooter();
  return (
    <>
      <KeyboardScrollView
        bottomOffset={save ? footer.bottomOffset : undefined}
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.lg })}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </KeyboardScrollView>
      {save ? (
        <KeyboardFooter
          {...footer.footerProps}
          style={{ padding: spacing.lg, paddingBottom: Math.max(insets.bottom, spacing.lg), gap: spacing.sm }}
        >
          {error ? (
            <Text variant="footnote" tone="danger" accessibilityRole="alert" style={{ textAlign: "center" }}>
              {error}
            </Text>
          ) : null}
          <Button title={save.title} loading={save.loading} onPress={save.onPress} />
        </KeyboardFooter>
      ) : null}
    </>
  );
}
