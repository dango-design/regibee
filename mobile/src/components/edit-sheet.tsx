// A sheet that slides up from the bottom to change one setting, such as a
// list's date or zip code, with its own Save. ChoiceSheet picks from a list;
// this one holds a field or a picker. A tap on the backdrop, Cancel or
// Android's back button closes it without saving.

import { type ReactNode } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

export function EditSheet({
  visible,
  onClose,
  title,
  children,
  saveLabel = "Save",
  onSave,
  saving = false,
  saveDisabled = false,
  error,
  secondary,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  saveLabel?: string;
  onSave: () => void;
  saving?: boolean;
  saveDisabled?: boolean;
  error?: string | null;
  /** A second action under Save, such as "Remove date". */
  secondary?: { label: string; onPress: () => void };
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      {/* react-native-keyboard-controller's, which works on Android too. */}
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <Pressable accessibilityLabel="Cancel" onPress={onClose} style={[StyleSheet.absoluteFill, styles.backdrop]} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: theme.surface, paddingBottom: Math.max(insets.bottom, spacing.lg) },
          ]}
        >
          <View style={[styles.grabber, { backgroundColor: theme.border }]} />
          <View style={styles.header}>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={8}>
              <Text variant="callout" tone="tint">
                Cancel
              </Text>
            </Pressable>
            <Text variant="headline" accessibilityRole="header" numberOfLines={1} style={{ flex: 1, textAlign: "center" }}>
              {title}
            </Text>
            {/* Keeps the title centered. */}
            <Text variant="callout" style={{ opacity: 0 }} accessibilityElementsHidden importantForAccessibility="no">
              Cancel
            </Text>
          </View>
          <View style={{ gap: spacing.md, paddingHorizontal: spacing.lg }}>
            {children}
            {error ? (
              <Text variant="footnote" tone="danger">
                {error}
              </Text>
            ) : null}
            <Button title={saveLabel} onPress={onSave} loading={saving} disabled={saveDisabled} />
            {secondary ? (
              <Button title={secondary.label} variant="ghost" onPress={secondary.onPress} disabled={saving} />
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: "flex-end" },
  backdrop: { backgroundColor: "rgba(0,0,0,0.5)" },
  // On a tablet it keeps to a phone's width, in the middle of the bottom edge.
  sheet: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  grabber: { alignSelf: "center", width: 36, height: 5, borderRadius: 3 },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg },
});
