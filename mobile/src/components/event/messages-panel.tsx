// "Messages to guests" on an event's page: the website's GuestMessages
// (src/components/guest-messages.tsx). A message goes by email with each
// guest's own RSVP link, and also shows on the invitation. The host can edit
// or delete the ones on the invitation. The emails stay as they were sent.
// A message to the guests with a tag (src/lib/guest-tags.ts) is emailed only,
// and not posted on the invitation.

import { useState } from "react";
import { router } from "expo-router";
import { Pressable, View } from "react-native";

import type { EventPageData } from "@shared/events-page-types";
import {
  MAX_MESSAGE_BODY_LENGTH,
  MAX_MESSAGE_SUBJECT_LENGTH,
  MESSAGE_AUDIENCES,
  deleteUpdateText,
  editUpdateText,
  noEmailNotice,
  postsForEveryone,
  reachesNobody,
  updateNoun,
  updateReach,
  updateReachText,
  type EventMessage,
  type MessageAudience,
} from "@shared/event-updates";
import { stoppedNotice } from "@shared/email-bounces";
import { joinMode } from "@shared/event-rsvp-rules";
import { sortTags } from "@shared/guest-tags";

import { ConfirmDelete } from "@/components/confirm-delete";
import { PreviewEmailToggle } from "@/components/event/email-preview";
import { HeaderMenu } from "@/components/header-menu";
import { ChoiceSheet } from "@/components/choice-sheet";
import { Button, Card, Divider, Field, haptic, Text } from "@/components/ui";
import { ValueRow } from "@/components/value-row";
import { errorMessage } from "@/lib/data";
import { MESSAGE_KIND_LABELS, formatDay, messageTo } from "@/lib/event-sends-data";
import { useRunEventAction } from "@/lib/events-data";
import { radius, spacing, useTheme } from "@/lib/theme";

function guestCount(count: number) {
  return count === 1 ? "1 guest" : `${count} guests`;
}

export function MessagesPanel({
  data,
  viewOnly = false,
  onChangeReminder,
}: {
  data: EventPageData;
  /** A co-host who can only view: what went out, with nothing to send or change. */
  viewOnly?: boolean;
  onChangeReminder: () => void;
}) {
  const { run } = useRunEventAction();
  const { event, audienceCounts: counts, audienceTotals: totals, messages } = data;
  const [open, setOpen] = useState(false);
  const [audience, setAudience] = useState<MessageAudience>("going");
  // A tag narrows the audience to the guests who have it. Null is everyone.
  const tags = data.tags ?? [];
  const [tagId, setTagId] = useState<string | null>(null);
  // Which sheet is open: who to send to, or the tag.
  const [choosing, setChoosing] = useState<"audience" | "tag" | null>(null);
  const tag = tags.find((t) => t.id === tagId) ?? null;
  const shownCounts = tag ? (data.tagAudienceCounts?.[tag.id] ?? ({} as Record<MessageAudience, number>)) : counts;
  const [subject, setSubject] = useState(`About ${event.title}`.slice(0, MAX_MESSAGE_SUBJECT_LENGTH));
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const remindDayBefore = event.remind_day_before ?? true;
  const theme = useTheme();
  const [editing, setEditing] = useState<EventMessage | null>(null);
  const [editSubject, setEditSubject] = useState("");
  const [editBody, setEditBody] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<EventMessage | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  // Who sees an update on the invitation now. The plain link shows none on an
  // event that asks people to join or hides its address.
  const reachOf = (message: EventMessage) =>
    updateReach(message, data.guests, { guestsOnly: joinMode(event) === "ask" || Boolean(event.hide_address) });
  const deletingReach = deleting && reachOf(deleting);

  function seeEmail(message: EventMessage) {
    haptic();
    router.push({ pathname: "/event-email", params: { eventId: event.id, messageId: message.id } });
  }

  function startEdit(message: EventMessage) {
    setEditing(message);
    setEditSubject(message.subject);
    setEditBody(message.body ?? "");
    setEditError(null);
  }

  async function saveEdit() {
    if (!editing) return;
    setWorking(true);
    setEditError(null);
    try {
      await run(
        "eventMessages.editEventUpdate",
        event.id,
        editing.id,
        editing.kind === "message" ? { subject: editSubject, body: editBody } : { body: editBody },
      );
      haptic("success");
      setNotice({ text: updateNoun(editing.kind) === "message" ? "Message saved" : "Update saved", error: false });
      setEditing(null);
    } catch (e) {
      setEditError(errorMessage(e));
    } finally {
      setWorking(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setWorking(true);
    setDeleteError(null);
    try {
      await run("eventMessages.deleteEventUpdate", event.id, deleting.id);
      haptic("success");
      setNotice({ text: updateNoun(deleting.kind) === "message" ? "Message deleted" : "Update deleted", error: false });
      setDeleting(null);
    } catch (e) {
      setDeleteError(errorMessage(e));
    } finally {
      setWorking(false);
    }
  }

  const emailed = shownCounts[audience] ?? 0;
  const total = tag ? emailed : (totals?.[audience] ?? emailed);
  // A message to a tag is emailed only, so it's never on the invitation.
  const everyone = !tag && postsForEveryone(audience);
  // Nobody in a narrow group: nothing to email and no link to post it on. A
  // message to a tag needs someone to email.
  const nobody = tag ? emailed === 0 : !everyone && total === 0;
  // Guests whose address bounced too often are in the total but aren't emailed.
  const skipped = data.audienceStopped?.[audience] ?? 0;
  const missing = tag ? "" : [noEmailNotice(total - skipped, emailed), stoppedNotice(skipped, emailed)].filter(Boolean).join(" ");
  // How many guests each audience has: with a tag, the ones emailed; without, everyone in it.
  const audienceCount = (value: MessageAudience) =>
    tag ? (shownCounts[value] ?? 0) : (totals?.[value] ?? counts[value] ?? 0);
  const audiences = (Object.keys(MESSAGE_AUDIENCES) as MessageAudience[]).filter(
    // The waitlist only matters on an event with one.
    (value) => value !== "waitlist" || (totals?.waitlist ?? counts.waitlist ?? 0) > 0 || audience === "waitlist",
  );

  async function send() {
    if (!body.trim()) {
      setNotice({ text: "Write your message.", error: true });
      return;
    }
    setSending(true);
    setNotice(null);
    try {
      const result = await run<{ sent: number; posted?: boolean }>("eventMessages.sendEventMessage", event.id, {
        audience,
        subject,
        body,
        tagId: tag?.id ?? null,
      });
      haptic("success");
      const sentTo = `Sent to ${result.sent === 1 ? "1 guest" : `${result.sent} guests`}`;
      setNotice({
        text:
          result.posted === false
            ? sentTo
            : result.sent > 0
              ? `${sentTo}${everyone ? ", and posted on the invitation" : ""}`
              : everyone
                ? "Posted on the invitation"
                : "Posted on their invitations",
        error: false,
      });
      setOpen(false);
      setBody("");
    } catch (e) {
      setNotice({ text: errorMessage(e), error: true });
    } finally {
      setSending(false);
    }
  }

  return (
    <Card>
      <Text variant="headline">Messages to guests</Text>
      <Text variant="footnote" tone="secondary">
        {remindDayBefore ? "Everyone going gets a reminder the day before. " : "The day-before reminder is off. "}
        {viewOnly ? null : (
          <Text variant="footnote" tone="tint" accessibilityRole="link" onPress={onChangeReminder}>
            Change
          </Text>
        )}
      </Text>
      {open ? (
        <View style={{ gap: spacing.md }}>
          <Text variant="footnote" tone="secondary">
            {tag
              ? `It's emailed only to guests tagged ${tag.name}. It isn't posted on the invitation.`
              : everyone
                ? "It's emailed to guests, and anyone with the invitation's link can see it there."
                : "They get this by email, and see it on their own invitations under “Updates from the host”."}
          </Text>
          <View style={{ gap: spacing.sm }}>
            <ValueRow
              label="Send to"
              value={`${MESSAGE_AUDIENCES[audience].label} · ${audienceCount(audience)}`}
              onPress={() => setChoosing("audience")}
            />
            {tags.length > 0 ? (
              <ValueRow label="Tag" value={tag ? tag.name : "Any tag"} onPress={() => setChoosing("tag")} />
            ) : null}
            {missing ? (
              <Text variant="footnote" tone="tertiary">
                {missing}
              </Text>
            ) : null}
          </View>
          <Field label="Subject" value={subject} onChangeText={setSubject} maxLength={MAX_MESSAGE_SUBJECT_LENGTH} />
          <Field
            label="Message"
            value={body}
            onChangeText={setBody}
            multiline
            maxLength={MAX_MESSAGE_BODY_LENGTH}
            placeholder={
              audience === "pending"
                ? "Hope you can make it! Let me know if you can come."
                : "Parking is behind the building. See you Saturday!"
            }
          />
          {emailed > 0 ? (
            <PreviewEmailToggle action="emailPreviews.previewEventMessage" args={[event.id, { subject, body }]} />
          ) : null}
          <View style={{ flexDirection: "row", gap: spacing.sm, justifyContent: "flex-end", flexWrap: "wrap" }}>
            <Button title="Cancel" size="small" variant="ghost" onPress={() => setOpen(false)} />
            <Button
              title={
                emailed === 0
                  ? tag
                    ? "Nobody to email"
                    : everyone
                      ? "Post on the invitation"
                      : "Post on their invitations"
                  : `Send to ${emailed === 1 ? "1 guest" : `${emailed} guests`}`
              }
              size="small"
              icon="send"
              loading={sending}
              disabled={nobody}
              onPress={send}
            />
          </View>
        </View>
      ) : viewOnly ? null : (
        <Button title="Message guests" icon="chat" size="medium" variant="secondary" onPress={() => setOpen(true)} />
      )}
      {notice ? (
        <Text variant="footnote" tone={notice.error ? "danger" : "success"} accessibilityLiveRegion="polite">
          {notice.text}
        </Text>
      ) : null}
      {messages.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <Divider />
          <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
            Sent
          </Text>
          {messages.map((message) => {
            const reach = reachOf(message);
            return (
              <Pressable
                key={message.id}
                // Screen readers open it from the subject, so they still reach the menu beside it.
                accessible={false}
                // While its words are being edited, a tap goes to the fields.
                disabled={editing?.id === message.id}
                onPress={() => seeEmail(message)}
                style={({ pressed }) => ({
                  backgroundColor: theme.surfaceAlt,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  gap: spacing.sm,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                {editing?.id === message.id ? (
                  <View style={{ gap: spacing.md }}>
                    <Text variant="footnote" tone="secondary">
                      {reach ? editUpdateText(message, reach) : ""}
                    </Text>
                    {message.kind === "message" ? (
                      <Field
                        label="Subject"
                        value={editSubject}
                        onChangeText={setEditSubject}
                        maxLength={MAX_MESSAGE_SUBJECT_LENGTH}
                      />
                    ) : null}
                    <Field
                      label={message.kind === "message" ? "Message" : "What changed"}
                      value={editBody}
                      onChangeText={setEditBody}
                      multiline
                      maxLength={MAX_MESSAGE_BODY_LENGTH}
                    />
                    {editError ? (
                      <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
                        {editError}
                      </Text>
                    ) : null}
                    <View style={{ flexDirection: "row", gap: spacing.sm, justifyContent: "flex-end", flexWrap: "wrap" }}>
                      <Button title="Cancel" size="small" variant="ghost" disabled={working} onPress={() => setEditing(null)} />
                      <Button title="Save" size="small" loading={working} onPress={saveEdit} />
                    </View>
                  </View>
                ) : (
                  <>
                    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text
                          variant="subhead"
                          style={{ fontWeight: "600" }}
                          accessibilityRole="button"
                          accessibilityHint="Opens the email"
                          onPress={() => seeEmail(message)}
                        >
                          {message.subject}
                        </Text>
                        <Text variant="footnote" tone="secondary">
                          To {messageTo(message, data.guests)}
                        </Text>
                        <Text variant="caption" tone="tertiary">
                          {MESSAGE_KIND_LABELS[message.kind]} · {formatDay(message.created_at)}
                          {reach ? ` · ${updateReachText(reach)}` : ""}
                        </Text>
                      </View>
                      {reach && !viewOnly ? (
                        <HeaderMenu
                          size="small"
                          accessibilityLabel={`More actions for "${message.subject}"`}
                          title={message.subject}
                          choices={[
                            // New words for an automatic update nobody sees would change nothing.
                            ...(message.kind === "change" && reachesNobody(reach)
                              ? []
                              : [{ label: "Edit", icon: "edit" as const, onPress: () => startEdit(message) }]),
                            {
                              label: "Delete",
                              icon: "trash",
                              destructive: true,
                              onPress: () => {
                                setDeleteError(null);
                                setDeleting(message);
                              },
                            },
                          ]}
                        />
                      ) : null}
                    </View>
                    {message.body?.trim() ? (
                      <Text variant="footnote" tone="secondary" numberOfLines={4}>
                        {message.body}
                      </Text>
                    ) : null}
                  </>
                )}
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <ChoiceSheet
        visible={choosing === "audience"}
        onClose={() => setChoosing(null)}
        title={tag ? `Send to, tagged ${tag.name}` : "Send to"}
        choices={audiences.map((value) => ({
          key: value,
          label: MESSAGE_AUDIENCES[value].label,
          detail: guestCount(audienceCount(value)),
          selected: value === audience,
          onPress: () => setAudience(value),
        }))}
      />
      <ChoiceSheet
        visible={choosing === "tag"}
        onClose={() => setChoosing(null)}
        title="Tag"
        choices={[
          { key: "any", label: "Any tag", selected: tag === null, onPress: () => setTagId(null) },
          ...sortTags(tags).map((t) => ({ key: t.id, label: t.name, selected: tag?.id === t.id, onPress: () => setTagId(t.id) })),
        ]}
      />
      <ConfirmDelete
        visible={deleting !== null}
        onClose={() => setDeleting(null)}
        title={`Delete this ${deleting ? updateNoun(deleting.kind) : "message"}?`}
        message={deleting && deletingReach ? deleteUpdateText(deleting, deletingReach) : ""}
        phrase={null}
        confirmLabel={`Delete ${deleting ? updateNoun(deleting.kind) : "message"}`}
        working={working}
        error={deleteError}
        onConfirm={confirmDelete}
      />
    </Card>
  );
}
