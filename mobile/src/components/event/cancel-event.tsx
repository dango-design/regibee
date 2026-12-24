// Cancelling an event, on the host's event screen: the website's "Cancel
// event" dialog (src/components/event-actions-menu.tsx) and the banner a
// cancelled event's page shows its hosts
// (src/components/event-cancelled-banner.tsx). Only the owner can cancel, or
// take a cancellation back. The invitation stays up and says it's cancelled.

import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { cancellationNotice } from "@shared/event-updates";
import { stoppedNotice } from "@shared/email-bounces";

import { PreviewEmailToggle } from "@/components/event/email-preview";
import { Icon } from "@/components/icon";
import { Button, Field, haptic, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useRunEventAction } from "@/lib/events-data";
import { radius, spacing, useTheme } from "@/lib/theme";

/** Asks before cancelling, with an optional note that shows on the invitation and in the email. */
export function CancelEventDialog({
  visible,
  onClose,
  eventId,
  cancellationCount,
  cancellationStopped = 0,
}: {
  visible: boolean;
  onClose: () => void;
  eventId: string;
  /** How many guests get the "cancelled" email (cancellationRecipients). */
  cancellationCount: number;
  /** How many more would get it but for addresses Regibee stopped emailing. */
  cancellationStopped?: number;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { run } = useRunEventAction();
  const [note, setNote] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  // Start empty each time the dialog opens.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setNote("");
      setError("");
    }
  }

  const close = () => {
    if (!working) onClose();
  };

  const cancel = async () => {
    setWorking(true);
    setError("");
    try {
      await run("events.cancelEvent", eventId, note);
      haptic("success");
      onClose();
    } catch (e) {
      haptic("warning");
      setError(errorMessage(e));
    } finally {
      setWorking(false);
    }
  };

  const message = [
    "The invitation stays up and says it's cancelled. RSVPs and reminders stop.",
    cancellationNotice(cancellationCount),
    stoppedNotice(cancellationStopped, cancellationCount),
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        {/* Beside the card, not around it: VoiceOver can't reach anything inside a Pressable. */}
        <Pressable accessibilityLabel="Keep it" onPress={close} style={[StyleSheet.absoluteFill, styles.backdrop]} />
        <View
          accessibilityViewIsModal
          pointerEvents="box-none"
          // Clear of the status bar, when the email preview makes it as tall as the screen.
          style={[styles.fill, styles.center, { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.lg }]}
        >
          <View style={[styles.card, { backgroundColor: theme.surface }]}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
              <Text variant="headline" accessibilityRole="header">
                Cancel this event?
              </Text>
              <Text variant="subhead" tone="secondary">
                {message}
              </Text>
              <Field
                label="Note to guests (optional)"
                value={note}
                onChangeText={setNote}
                maxLength={1000}
                multiline
                editable={!working}
                placeholder="So sorry, we're under the weather. We'll pick a new date soon!"
              />
              {cancellationCount > 0 ? (
                <PreviewEmailToggle action="emailPreviews.previewEventCancelled" args={[eventId, note]} />
              ) : null}
              {error ? (
                <Text variant="footnote" tone="danger" accessibilityRole="alert">
                  {error}
                </Text>
              ) : null}
              <View style={styles.buttons}>
                <Button title="Keep it" variant="secondary" size="medium" disabled={working} onPress={close} style={{ flex: 1 }} />
                <Button title="Cancel event" variant="danger" size="medium" loading={working} onPress={cancel} style={{ flex: 1 }} />
              </View>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** At the top of a cancelled event's screen: the note guests see, and for the owner, Undo cancellation. */
export function CancelledBanner({ eventId, note, isOwner }: { eventId: string; note: string | null; isOwner: boolean }) {
  const theme = useTheme();
  const { run } = useRunEventAction();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  const undo = async () => {
    setWorking(true);
    setError("");
    try {
      await run("events.uncancelEvent", eventId);
      haptic("success");
    } catch (e) {
      haptic("warning");
      setError(errorMessage(e));
    } finally {
      setWorking(false);
    }
  };

  return (
    <View style={[styles.banner, { backgroundColor: theme.dangerSoft, borderColor: theme.danger }]}>
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <Icon name="block" size={20} color={theme.danger} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="headline" accessibilityRole="header">
            This event is cancelled
          </Text>
          <Text variant="footnote" tone="secondary">
            {note ? `The invitation says it's cancelled, with the note: "${note}"` : "The invitation says it's cancelled."}
          </Text>
          {error ? (
            <Text variant="footnote" tone="danger" accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
        </View>
      </View>
      {isOwner ? (
        <Button title="Undo cancellation" icon="undo" variant="secondary" size="small" loading={working} onPress={undo} style={{ alignSelf: "flex-start" }} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { backgroundColor: "rgba(0,0,0,0.5)" },
  center: { alignItems: "center", justifyContent: "center", padding: spacing.lg },
  card: { width: "100%", maxWidth: 420, maxHeight: "100%", borderRadius: radius.lg, padding: spacing.lg },
  buttons: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.xs },
  banner: { gap: spacing.md, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.lg },
});
