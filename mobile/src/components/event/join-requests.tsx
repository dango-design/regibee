// Requests to join, above the host's guest list, on an event set to "Ask to
// join" (src/lib/event-rsvp-rules.ts). The website's JoinRequests
// (src/components/join-requests.tsx), in its words, running the same server
// actions: approving or declining emails the person.

import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import type { EventGuest } from "@shared/events";
import type { EventPageData } from "@shared/events-page-types";
import { answerLabel, answerLines, storedAnswers } from "@shared/rsvp-questions";
import { partyNames, storedParty } from "@shared/rsvp-party";

import { Button, Divider, haptic, Pill, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useRunEventAction } from "@/lib/events-data";
import { initials } from "@/lib/format";
import { radius, spacing, useTheme } from "@/lib/theme";

function approvedText(name: string, status: "yes" | "maybe" | "waitlist" | undefined): string {
  if (status === "waitlist") return `${name} is on the waitlist. The event is full.`;
  if (status === "maybe") return `${name} is on the guest list as a maybe.`;
  return `${name} is going.`;
}

/** With `viewOnly`, for a co-host who can only view, the requests show with no buttons. */
export function JoinRequests({ data, viewOnly = false }: { data: EventPageData; viewOnly?: boolean }) {
  const theme = useTheme();
  const { run } = useRunEventAction();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [showDeclined, setShowDeclined] = useState(false);
  const requests = data.requests ?? [];
  const waiting = requests.filter((r) => r.rsvp_status === "requested");
  const declined = requests.filter((r) => r.rsvp_status === "declined");
  if (requests.length === 0) return null;

  async function act(request: EventGuest, kind: "approve" | "decline") {
    setBusy(request.id);
    setMessage(null);
    try {
      if (kind === "approve") {
        const result = await run<{ status?: "yes" | "maybe" | "waitlist" }>("events.approveJoinRequest", data.event.id, request.id);
        setMessage({ text: approvedText(request.name, result?.status), error: false });
      } else {
        await run("events.declineJoinRequest", data.event.id, request.id);
        setMessage({ text: `Declined ${request.name}`, error: false });
      }
      haptic("success");
    } catch (e) {
      setMessage({ text: errorMessage(e), error: true });
    } finally {
      setBusy(null);
    }
  }

  const row = (request: EventGuest, index: number) => {
    const isDeclined = request.rsvp_status === "declined";
    const answer = request.requested_status === "maybe" ? "Maybe" : "Going";
    const party = data.event.max_party_size > 1 && request.party_size > 1 ? ` · ${request.party_size}` : "";
    const lines = isDeclined ? [] : answerLines(data.questions, storedAnswers(request.answers), request.name, [], Array.isArray(request.party) ? partyNames(storedParty(request.party)) : null);
    return (
      <View key={request.id}>
        {index > 0 ? <Divider inset={64} /> : null}
        <View style={styles.row}>
          <View style={[styles.avatar, { backgroundColor: theme.tintSoft }]}>
            <Text variant="footnote" tone="tint" style={{ fontWeight: "700" }}>
              {initials(request.name)}
            </Text>
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <Text variant="subhead" style={{ fontWeight: "600" }}>
                {request.name}
              </Text>
              <Pill tone={isDeclined ? "neutral" : "tint"} label={isDeclined ? "Declined" : `${answer}${party}`} />
            </View>
            {request.email ? (
              <Text variant="footnote" tone="tertiary" numberOfLines={1}>
                {request.email}
              </Text>
            ) : null}
            {lines.map((line) => (
              <Text key={line.label} variant="footnote" tone="secondary">
                <Text variant="footnote" style={{ fontWeight: "600" }}>
                  {answerLabel(line.label)}
                </Text>{" "}
                {line.value}
              </Text>
            ))}
            {!isDeclined && request.rsvp_note ? (
              <Text variant="footnote" tone="secondary">
                “{request.rsvp_note}”
              </Text>
            ) : null}
            {viewOnly ? null : (
            <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.xs }}>
              {isDeclined ? null : (
                <Button
                  title="Decline"
                  size="small"
                  variant="secondary"
                  disabled={busy !== null}
                  accessibilityLabel={`Decline ${request.name}`}
                  onPress={() => act(request, "decline")}
                />
              )}
              <Button
                title="Approve"
                size="small"
                variant={isDeclined ? "secondary" : "primary"}
                loading={busy === request.id}
                disabled={busy !== null}
                accessibilityLabel={`Approve ${request.name}`}
                onPress={() => act(request, "approve")}
              />
            </View>
            )}
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="title" style={{ fontSize: 20 }}>
        Asking to join{waiting.length > 0 ? ` (${waiting.length})` : ""}
      </Text>
      {waiting.length > 0 && viewOnly ? null : (
        <Text variant="footnote" tone="tertiary">
          {waiting.length > 0 ? "Approving or declining emails them." : "No requests waiting."}
        </Text>
      )}
      {message ? (
        <Text variant="footnote" tone={message.error ? "danger" : "success"}>
          {message.text}
        </Text>
      ) : null}
      {waiting.length > 0 ? (
        <View style={[styles.list, { backgroundColor: theme.surface, borderColor: theme.border }]}>{waiting.map(row)}</View>
      ) : null}
      {declined.length > 0 ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showDeclined }}
            onPress={() => setShowDeclined(!showDeclined)}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text variant="subhead" tone="tint" style={{ fontWeight: "600" }}>
              {showDeclined ? "Hide declined" : `Declined (${declined.length})`}
            </Text>
          </Pressable>
          {showDeclined ? (
            <View style={[styles.list, { backgroundColor: theme.surface, borderColor: theme.border }]}>{declined.map(row)}</View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  row: { flexDirection: "row", gap: spacing.md, padding: spacing.md, alignItems: "flex-start" },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
