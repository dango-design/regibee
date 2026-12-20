// Reporting a profile, a comment, an invitation or a list: the website's
// ReportDialog (src/components/report-dialog.tsx), with the same words from
// src/lib/reports.ts. It sends the website's own server action,
// reports.sendReport, signed in or as the phone's guest. Afterwards an alert
// says it was sent and, after reporting a profile while signed in, offers to
// block the person.

import { useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";

import {
  MAX_REPORT_NOTE_LENGTH,
  REPORT_REASONS,
  REPORT_SENT_BODY,
  REPORT_SENT_TITLE,
  blockLabel,
  reportPrivacyLine,
  reportTitle,
  type ReportReason,
  type ReportTarget,
} from "@shared/reports";

import { EditSheet } from "@/components/edit-sheet";
import { Icon } from "@/components/icon";
import { Field, FieldLabel, haptic, Text } from "@/components/ui";
import { runAction } from "@/lib/api";
import { errorMessage } from "@/lib/data";
import { radius, spacing, useTheme } from "@/lib/theme";

export function ReportSheet({
  visible,
  onClose,
  target,
  name,
  onBlock,
}: {
  visible: boolean;
  onClose: () => void;
  target: ReportTarget;
  /** The person's name: the profile's, or the comment's writer. */
  name?: string | null;
  /** Offered after the report is sent, to block the person reported. */
  onBlock?: (() => void) | null;
}) {
  const theme = useTheme();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (sending) return;
    setReason(null);
    setNote("");
    setError(null);
    onClose();
  };

  const send = async () => {
    if (!reason) {
      setError("Pick what's wrong first.");
      return;
    }
    setSending(true);
    setError(null);
    try {
      await runAction("reports.sendReport", { target, reason, note });
    } catch (e) {
      setSending(false);
      setError(errorMessage(e));
      return;
    }
    setSending(false);
    haptic("success");
    setReason(null);
    setNote("");
    onClose();
    // iOS drops an alert shown while a sheet is still closing, so it waits
    // for the sheet's fade.
    setTimeout(
      () =>
        Alert.alert(REPORT_SENT_TITLE, REPORT_SENT_BODY, [
          ...(onBlock ? [{ text: blockLabel(name), style: "destructive" as const, onPress: onBlock }] : []),
          { text: "Done", style: "cancel" as const },
        ]),
      400,
    );
  };

  return (
    <EditSheet
      visible={visible}
      onClose={close}
      title={reportTitle(target.kind, name)}
      saveLabel="Send report"
      onSave={send}
      saving={sending}
      error={error}
    >
      <Text variant="callout" tone="secondary">
        {reportPrivacyLine(target.kind, name)}
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="What's wrong?" style={[styles.choices, { borderColor: theme.border }]}>
        {REPORT_REASONS.map((option, index) => {
          const selected = reason === option.id;
          return (
            <Pressable
              key={option.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => {
                haptic();
                setReason(option.id);
                setError(null);
              }}
              style={({ pressed }) => [
                styles.choice,
                index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                { backgroundColor: pressed ? theme.surfaceAlt : theme.surface },
              ]}
            >
              <Text variant="body" style={{ flex: 1 }}>
                {option.label}
              </Text>
              {selected ? <Icon name="check" size={18} color={theme.tint} /> : null}
            </Pressable>
          );
        })}
      </View>
      <View style={{ gap: 6 }}>
        <FieldLabel>Note (optional)</FieldLabel>
        <Field
          accessibilityLabel="Note (optional)"
          value={note}
          onChangeText={setNote}
          maxLength={MAX_REPORT_NOTE_LENGTH}
          multiline
          editable={!sending}
        />
      </View>
    </EditSheet>
  );
}

const styles = StyleSheet.create({
  choices: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, overflow: "hidden" },
  choice: { flexDirection: "row", alignItems: "center", minHeight: 48, paddingHorizontal: spacing.lg },
});
