// "Messages to guests" on an event's page: the website's GuestMessages
// (src/components/guest-messages.tsx). A message goes by email with each
// guest's own RSVP link, and also shows on the invitation. The host can edit
// or delete the ones on the invitation. The emails stay as they were sent.
// A message to the guests with a tag (src/lib/guest-tags.ts) is emailed only,
// and not posted on the invitation.

import { useState } from "react";
import { View } from "react-native";

import type { EventPageData } from "@shared/events-page-types";
import {
  MAX_MESSAGE_BODY_LENGTH,
  MAX_MESSAGE_SUBJECT_LENGTH,
  MESSAGE_AUDIENCES,
  showsOnInvitation,
  type EventMessage,
  type MessageAudience,
} from "@shared/event-updates";
import { sortTags } from "@shared/guest-tags";

import { ConfirmDelete } from "@/components/confirm-delete";
import { HeaderMenu } from "@/components/header-menu";
import { Button, Card, Chip, Divider, Field, haptic, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useRunEventAction } from "@/lib/events-data";
import { radius, spacing, useTheme } from "@/lib/theme";

const KIND_LABELS = { message: "Message", change: "New details", reminder: "Day-before reminder" } as const;

function formatSent(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function MessagesPanel({ data, onChangeReminder }: { data: EventPageData; onChangeReminder: () => void }) {
  const { run } = useRunEventAction();
  const { event, audienceCounts: counts, messages } = data;
  const [open, setOpen] = useState(false);
  const [audience, setAudience] = useState<MessageAudience>("going");
  // A tag narrows the audience to the guests who have it. Null is everyone.
  const tags = data.tags ?? [];
  const [tagId, setTagId] = useState<string | null>(null);
  const tag = tags.find((t) => t.id === tagId) ?? null;
  const shownCounts = tag ? (data.tagAudienceCounts?.[tag.id] ?? ({} as Record<MessageAudience, number>)) : counts;
  const reach = shownCounts[audience] ?? 0;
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
      setEditing(null);
      setNotice({ text: "Update saved", error: false });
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
      setDeleting(null);
      setNotice({ text: "Update deleted", error: false });
    } catch (e) {
      setDeleteError(errorMessage(e));
    } finally {
      setWorking(false);
    }
  }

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
              ? `${sentTo}, and posted on the invitation`
              : "Posted on the invitation",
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
        <Text variant="footnote" tone="tint" accessibilityRole="link" onPress={onChangeReminder}>
          Change
        </Text>
      </Text>
      {open ? (
        <View style={{ gap: spacing.md }}>
          <Text variant="footnote" tone="secondary">
            {tag
              ? `It's emailed only to guests tagged ${tag.name}. It isn't posted on the invitation.`
              : "It's emailed to guests, and anyone with the invitation's link can see it there."}
          </Text>
          <View style={{ gap: spacing.sm }}>
            <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
              Send to
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {(Object.keys(MESSAGE_AUDIENCES) as MessageAudience[]).map((value) => (
                <Chip
                  key={value}
                  label={`${MESSAGE_AUDIENCES[value].label} (${shownCounts[value] ?? 0})`}
                  selected={audience === value}
                  onPress={() => setAudience(value)}
                />
              ))}
            </View>
          </View>
          {tags.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
                Tagged
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                <Chip label="Any tag" selected={tag === null} onPress={() => setTagId(null)} />
                {sortTags(tags).map((t) => (
                  <Chip key={t.id} label={t.name} icon="tag" selected={tag?.id === t.id} onPress={() => setTagId(t.id)} />
                ))}
              </View>
            </View>
          ) : null}
          <Field label="Subject" value={subject} onChangeText={setSubject} maxLength={MAX_MESSAGE_SUBJECT_LENGTH} />
          <Field
            label="Message"
            value={body}
            onChangeText={setBody}
            multiline
            maxLength={MAX_MESSAGE_BODY_LENGTH}
            placeholder="Parking is behind the building. See you Saturday!"
          />
          <View style={{ flexDirection: "row", gap: spacing.sm, justifyContent: "flex-end", flexWrap: "wrap" }}>
            <Button title="Cancel" size="small" variant="ghost" onPress={() => setOpen(false)} />
            <Button
              title={
                reach === 0
                  ? tag
                    ? "Nobody to email"
                    : "Post on the invitation"
                  : `Send to ${reach === 1 ? "1 guest" : `${reach} guests`}`
              }
              size="small"
              icon="send"
              // A message to a tag isn't posted, so it needs someone to email.
              disabled={tag !== null && reach === 0}
              loading={sending}
              onPress={send}
            />
          </View>
        </View>
      ) : (
        <Button title="Message everyone going" icon="chat" size="medium" variant="secondary" onPress={() => setOpen(true)} />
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
          {messages.map((message) => (
            <View
              key={message.id}
              style={{ backgroundColor: theme.surfaceAlt, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm }}
            >
              {editing?.id === message.id ? (
                <View style={{ gap: spacing.md }}>
                  <Text variant="footnote" tone="secondary">
                    {message.recipients > 0
                      ? "This changes the invitation. The email guests got stays the same."
                      : "This changes the invitation."}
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
                      <Text variant="subhead" style={{ fontWeight: "600" }}>
                        {message.subject}
                      </Text>
                      <Text variant="caption" tone="tertiary">
                        {KIND_LABELS[message.kind]} · {formatSent(message.created_at)} ·{" "}
                        {message.tag_name ? `${message.tag_name} · ` : ""}
                        {message.recipients === 0 && message.kind !== "reminder"
                          ? "Invitation only"
                          : message.recipients === 1
                            ? "1 guest"
                            : `${message.recipients} guests`}
                      </Text>
                    </View>
                    {showsOnInvitation(message) ? (
                      <HeaderMenu
                        size="small"
                        accessibilityLabel={`More actions for "${message.subject}"`}
                        title={message.subject}
                        choices={[
                          { label: "Edit", icon: "edit", onPress: () => startEdit(message) },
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
            </View>
          ))}
        </View>
      ) : null}
      <ConfirmDelete
        visible={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Delete this update?"
        message={
          deleting && deleting.recipients > 0
            ? "It comes off the invitation. Guests keep the email they got."
            : "It comes off the invitation."
        }
        phrase={null}
        confirmLabel="Delete update"
        working={working}
        error={deleteError}
        onConfirm={confirmDelete}
      />
    </Card>
  );
}
