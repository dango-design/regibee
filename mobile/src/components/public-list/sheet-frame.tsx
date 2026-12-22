// The page sheet that the list screen's gift sheets open in: a title, a close
// button, and the content in a scroll view that keeps the field being typed in
// above the keyboard.
// GiftSheet (gift-sheet.tsx) draws the same frame itself.

import { type ReactNode } from "react";
import { Modal, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { KeyboardScrollView } from "@/components/keyboard";
import { IconButton, Text } from "@/components/ui";
import { spacing, useTheme } from "@/lib/theme";
import { pageContent } from "@/lib/layout";

export function SheetFrame({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.sm,
            paddingTop: Platform.OS === "ios" ? spacing.lg : insets.top + spacing.sm,
            paddingHorizontal: spacing.lg,
            paddingBottom: spacing.sm,
          }}
        >
          <Text variant="title" style={{ flex: 1 }} accessibilityRole="header">
            {title}
          </Text>
          <IconButton icon="close" accessibilityLabel="Close" onPress={onClose} />
        </View>
        <KeyboardScrollView
          contentContainerStyle={pageContent({ padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xxl })}
        >
          {children}
        </KeyboardScrollView>
      </View>
    </Modal>
  );
}

/** A red line under a form, in the server's own words. */
export function ErrorLine({ error }: { error: string }) {
  return error ? (
    <Text variant="footnote" tone="danger">
      {error}
    </Text>
  ) : null;
}
