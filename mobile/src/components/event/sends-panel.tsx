// "Invitations and reminders" on an event's Messages tab: the emails hosts
// sent to guests they picked, with drafts and scheduled sends first. The
// website's EventOutbox (src/components/event-outbox.tsx), in its words. A
// draft opens in the composer, a scheduled send can go back to being a draft,
// and a tap on a scheduled or sent one shows its email and who it's for. A co-host who can only view sees the list
// and the sent emails, with nothing to change.

import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";

import type { EventPageData } from "@shared/events-page-types";
import { defaultSendSubject, sendKindLabel, type EventSendSummary } from "@shared/event-sends";
import { sendOutcome } from "@shared/recipients";

import { HeaderMenu, type HeaderMenuChoice } from "@/components/header-menu";
import { Icon } from "@/components/icon";
import { showToast } from "@/components/toast";
import { Button, Card, Divider, haptic, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { openComposer, sendTo, sendWhen } from "@/lib/event-sends-data";
import { useRunEventAction } from "@/lib/events-data";
import { radius, spacing, useTheme } from "@/lib/theme";

export function SendsPanel({ data, viewOnly }: { data: EventPageData; viewOnly: boolean }) {
  const theme = useTheme();
  const { run } = useRunEventAction();
  const sends = data.sends ?? [];
  const eventId = data.event.id;
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The scheduled and the drafts first, since they still need the host.
  const rank = (s: EventSendSummary) => (s.status === "scheduled" ? 0 : s.status === "draft" ? 1 : 2);
  const ordered = [...sends].sort((a, b) => rank(a) - rank(b));

  async function unschedule(send: EventSendSummary) {
    setWorking(true);
    setError(null);
    try {
      await run("eventSends.cancelEventSend", eventId, send.id);
      haptic("success");
      showToast("It won't go. It's a draft now.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setWorking(false);
    }
  }

  // Like the website, deleting a draft asks first. Nobody got it, so it
  // only says the draft won't go.
  function confirmDeleteDraft(send: EventSendSummary) {
    Alert.alert("Delete this draft?", "It won't be sent.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete draft", style: "destructive", onPress: () => deleteDraft(send) },
    ]);
  }

  async function deleteDraft(send: EventSendSummary) {
    setWorking(true);
    setError(null);
    try {
      await run("eventSends.deleteSendDraft", eventId, send.id);
      haptic("success");
      showToast("Draft deleted");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setWorking(false);
    }
  }

  const seeEmail = (send: EventSendSummary) =>
    router.push({ pathname: "/event-email", params: { eventId, sendId: send.id } });

  function menuFor(send: EventSendSummary): HeaderMenuChoice[] {
    if (viewOnly) return [];
    if (send.status === "draft") {
      return [
        {
          label: "Delete draft",
          icon: "trash",
          destructive: true,
          onPress: () => confirmDeleteDraft(send),
        },
      ];
    }
    if (send.status === "scheduled") {
      return [{ label: "Don't send, keep as a draft", icon: "undo", onPress: () => unschedule(send) }];
    }
    return [];
  }

  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.md }}>
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: theme.tintSoft,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name="inbox" size={17} color={theme.tint} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="headline">Invitations and reminders</Text>
          <Text variant="footnote" tone="secondary">
            {sends.length === 0 ? "To send one, pick guests on the Guests tab." : "Pick guests on the Guests tab to send another."}
          </Text>
          {/* Before the host has picked or added anyone: to write it, see it and send themself a test. */}
          {!viewOnly ? (
            <Button
              title="Write an invitation"
              size="small"
              variant="secondary"
              onPress={() => openComposer(eventId, "invitation", [])}
              style={{ alignSelf: "flex-start", marginTop: spacing.xs }}
            />
          ) : null}
        </View>
      </View>
      {error ? (
        <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      {ordered.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <Divider />
          {ordered.map((send) => {
            const subject = send.content.subject || defaultSendSubject(send.kind, data.event.title);
            const menu = menuFor(send);
            const icon = send.status === "draft" ? "edit" : send.status === "scheduled" ? "clock" : null;
            const draft = send.status === "draft";
            const open =
              draft && viewOnly
                ? undefined
                : () => {
                    haptic();
                    if (draft) openComposer(eventId, send.kind, send.guestIds, send.id);
                    else seeEmail(send);
                  };
            return (
              <Pressable
                key={send.id}
                // Screen readers open it from the subject, so they still reach the menu beside it.
                accessible={false}
                disabled={!open}
                onPress={open}
                style={({ pressed }) => ({
                  backgroundColor: theme.surfaceAlt,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  gap: spacing.xs,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      {icon ? <Icon name={icon} size={14} color={theme.textTertiary} /> : null}
                      <Text
                        variant="subhead"
                        style={{ fontWeight: "600", flexShrink: 1 }}
                        accessibilityRole={open && "button"}
                        accessibilityHint={open && (draft ? "Opens the draft" : "Opens the email")}
                        onPress={open}
                      >
                        {subject}
                      </Text>
                    </View>
                    <Text variant="footnote" tone="secondary">
                      To {sendTo(send, data.guests)}
                    </Text>
                    <Text variant="caption" tone="tertiary">
                      {sendKindLabel(send.kind)} · {sendWhen(send)}
                      {send.status === "sent" ? (
                        <Text variant="caption" tone={send.bounced > 0 ? "danger" : "tertiary"}>
                          {" "}
                          · {sendOutcome(send)}
                        </Text>
                      ) : null}
                    </Text>
                    {send.error && send.status === "sent" ? (
                      <Text variant="caption" tone="danger">
                        {send.error}
                      </Text>
                    ) : null}
                  </View>
                  {menu.length > 0 && !working ? (
                    <HeaderMenu size="small" accessibilityLabel={`More actions for "${subject}"`} title={subject} choices={menu} />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </Card>
  );
}
