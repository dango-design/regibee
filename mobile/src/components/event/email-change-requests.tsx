// Guests who asked for a new email on their own link, above the host's guest
// list (@shared/guest-email-change). The website's EmailChangeRequests
// (src/components/email-change-requests.tsx), in its words, running the same
// server actions. Neither answer emails the guest.

import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { canChangeGuest, pageRole } from "@shared/event-host-roles";
import type { EventGuest } from "@shared/events";
import type { EventPageData } from "@shared/events-page-types";
import { emailChangeRequests } from "@shared/guest-email-change";

import { Button, Divider, haptic, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useRunEventAction } from "@/lib/events-data";
import { initials } from "@/lib/format";
import { radius, spacing, useTheme } from "@/lib/theme";

/** With `viewOnly`, for a co-host who can only view, the requests show with no buttons. */
export function EmailChangeRequests({ data, viewOnly = false }: { data: EventPageData; viewOnly?: boolean }) {
  const theme = useTheme();
  const { run } = useRunEventAction();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  // Older servers don't send requested_email, so nothing shows.
  const waiting = emailChangeRequests(data.guests);
  if (waiting.length === 0 && !message) return null;

  async function act(guest: EventGuest, approve: boolean) {
    setBusy(guest.id);
    setMessage(null);
    try {
      await run(approve ? "events.approveEmailChange" : "events.declineEmailChange", data.event.id, guest.id);
      setMessage({
        text: approve ? `${guest.name}'s email is now ${guest.requested_email}` : `Kept ${guest.name}'s email`,
        error: false,
      });
      haptic("success");
    } catch (e) {
      setMessage({ text: errorMessage(e), error: true });
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={{ gap: spacing.sm }}>
      {waiting.length > 0 ? (
        <Text variant="title" style={{ fontSize: 20 }} accessibilityRole="header">
          New emails ({waiting.length})
        </Text>
      ) : null}
      {message ? (
        <Text variant="footnote" tone={message.error ? "danger" : "success"}>
          {message.text}
        </Text>
      ) : null}
      {waiting.length > 0 ? (
        <View style={[styles.list, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {waiting.map((guest, index) => (
            <View key={guest.id}>
              {index > 0 ? <Divider inset={64} /> : null}
              <View style={styles.row}>
                <View style={[styles.avatar, { backgroundColor: theme.tintSoft }]}>
                  <Text variant="footnote" tone="tint" style={{ fontWeight: "700" }}>
                    {initials(guest.name)}
                  </Text>
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text variant="subhead" style={{ fontWeight: "600" }}>
                    {guest.name}
                  </Text>
                  {guest.email ? (
                    <Text variant="footnote" tone="tertiary" numberOfLines={1} style={{ textDecorationLine: "line-through" }}>
                      {guest.email}
                    </Text>
                  ) : null}
                  <Text variant="footnote" tone="secondary" numberOfLines={1} style={{ fontWeight: "600" }}>
                    {guest.email ? "→ " : ""}
                    {guest.requested_email}
                  </Text>
                  {viewOnly || !canChangeGuest(pageRole(data), guest) ? null : (
                    <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.xs }}>
                      <Button
                        title="Decline"
                        size="small"
                        variant="secondary"
                        disabled={busy !== null}
                        accessibilityLabel={`Decline ${guest.name}'s new email`}
                        onPress={() => act(guest, false)}
                      />
                      <Button
                        title="Approve"
                        size="small"
                        loading={busy === guest.id}
                        disabled={busy !== null}
                        accessibilityLabel={`Approve ${guest.name}'s new email`}
                        onPress={() => act(guest, true)}
                      />
                    </View>
                  )}
                </View>
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  row: { flexDirection: "row", gap: spacing.md, padding: spacing.md, alignItems: "flex-start" },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
