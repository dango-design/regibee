// After a host saves a new date, time or place: whether to email guests about
// it, and whom, with a preview of the email. The website's ChangeNoticeDialog
// (src/components/change-notice-dialog.tsx). The changes are already saved,
// and nothing is sent until the host taps Send and says yes to who gets it.
// Then it waits for Undo (startHeldSend).

import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";

import {
  CHANGE_AUDIENCES,
  CHANGE_AUDIENCE_ORDER,
  DEFAULT_CHANGE_AUDIENCE,
  changePromptTitle,
  changeSendLabel,
  type ChangeAudience,
  type PendingChange,
} from "@shared/event-updates";
import { stoppedNotice } from "@shared/email-bounces";
import { changeConfirm } from "@shared/send-confirm";

import { PreviewEmailToggle } from "@/components/event/email-preview";
import { Icon } from "@/components/icon";
import { Button, haptic, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { askToSend, startHeldSend } from "@/lib/event-sends-data";
import { useRunEventAction } from "@/lib/events-data";
import { radius, spacing, useTheme } from "@/lib/theme";

export function ChangeNoticeDialog({
  visible,
  eventId,
  change,
  onDone,
}: {
  visible: boolean;
  eventId: string;
  /** What updateEvent handed back. */
  change: PendingChange;
  /** The host sent it, or chose not to. */
  onDone: () => void;
}) {
  const theme = useTheme();
  const { run } = useRunEventAction();
  const [audience, setAudience] = useState<ChangeAudience>(DEFAULT_CHANGE_AUDIENCE);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const count = change.counts[audience];
  // Guests whose address bounced too often aren't emailed (@shared/email-bounces).
  const skipped = stoppedNotice(change.stopped?.[audience] ?? 0, count);

  const close = () => {
    if (!sending) onDone();
  };

  const send = async () => {
    setSending(true);
    setError("");
    const input = { before: change.before, audience };
    try {
      const check = await run<{ names: string[]; emails: number; subject: string }>("events.checkEventChange", eventId, input);
      const yes = await askToSend(changeConfirm(check));
      if (!yes) {
        setSending(false);
        return;
      }
      const held = await run<{ heldId: string; emails: number }>("events.holdEventChange", eventId, input);
      haptic("success");
      startHeldSend({
        eventId,
        heldId: held.heldId,
        emails: held.emails,
        sentLine: ({ sent }) => (sent === 0 ? "Posted on the invitation" : sent === 1 ? "Emailed 1 guest" : `Emailed ${sent} guests`),
      });
      onDone();
    } catch (e) {
      haptic("warning");
      setError(errorMessage(e));
      setSending(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      {/* Beside the card, not around it: VoiceOver can't reach anything inside a Pressable. */}
      <Pressable accessibilityLabel="Don't send" onPress={close} style={[StyleSheet.absoluteFill, styles.backdrop]} />
      <View accessibilityViewIsModal pointerEvents="box-none" style={[styles.fill, styles.center]}>
        <View style={[styles.card, { backgroundColor: theme.surface }]}>
          <ScrollView contentContainerStyle={{ gap: spacing.md }}>
            <Text variant="headline" accessibilityRole="header">
              {changePromptTitle(change.parts)}
            </Text>
            <Text variant="subhead" tone="secondary">
              Your changes are saved. The guests you choose get an email with the old and new details.
            </Text>
            <View accessibilityRole="radiogroup" style={{ gap: spacing.sm }}>
              {CHANGE_AUDIENCE_ORDER.map((value) => {
                const selected = audience === value;
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected, disabled: sending }}
                    disabled={sending}
                    onPress={() => {
                      haptic();
                      setAudience(value);
                    }}
                    style={[styles.choice, { borderColor: selected ? theme.tint : theme.border }]}
                  >
                    <Text variant="callout" style={{ flex: 1 }}>
                      {CHANGE_AUDIENCES[value].label}
                    </Text>
                    <Text variant="footnote" tone="tertiary">
                      {change.counts[value]}
                    </Text>
                    <Icon name="check" size={18} color={selected ? theme.tint : "transparent"} weight="semibold" />
                  </Pressable>
                );
              })}
            </View>
            {skipped ? (
              <Text variant="footnote" tone="tertiary">
                {skipped}
              </Text>
            ) : null}
            {count > 0 ? (
              <PreviewEmailToggle
                action="emailPreviews.previewEventChange"
                args={[eventId, { before: change.before, audience }]}
              />
            ) : null}
            {error ? (
              <Text variant="footnote" tone="danger" accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
            <View style={styles.buttons}>
              <Button title="Don't send" variant="secondary" size="medium" disabled={sending} onPress={close} />
              <Button title={changeSendLabel(count)} size="medium" loading={sending} onPress={send} style={{ flexGrow: 1 }} />
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { backgroundColor: "rgba(0,0,0,0.5)" },
  center: { alignItems: "center", justifyContent: "center", padding: spacing.lg },
  card: { width: "100%", maxWidth: 420, maxHeight: "90%", borderRadius: radius.lg, padding: spacing.lg },
  choice: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.xs },
});
