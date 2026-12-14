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
  noEmailNotice,
  postsForEveryone,
  showsOnInvitation,
  type EventMessage,
  type MessageAudience,
} from "@shared/event-updates";
import { stoppedNotice } from "@shared/email-bounces";
import { sortTags } from "@shared/guest-tags";

import { ConfirmDelete } from "@/components/confirm-delete";
import { PreviewEmailToggle } from "@/components/event/email-preview";
import { HeaderMenu } from "@/components/header-menu";
import { ChoiceSheet } from "@/components/choice-sheet";
import { Button, Card, Divider, Field, haptic, Text } from "@/components/ui";
import { ValueRow } from "@/components/value-row";
import { errorMessage } from "@/lib/data";
import { useRunEventAction } from "@/lib/events-data";
import { radius, spacing, useTheme } from "@/lib/theme";

function guestCount(count: number) {
  return count === 1 ? "1 guest" : `${count} guests`;
}

const KIND_LABELS = { message: "Message", change: "New details", reminder: "Day-before reminder" } as const;

function formatSent(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** Who a sent message went to, as the website's Sent list says it. */
function sentTo(message: EventMessage): string {
  if (message.audience === "guest") return message.guest_name ? `To ${message.guest_name}` : "To 1 guest";
  if (message.recipients === 0 && message.kind !== "reminder") return "Invitation only";
  return message.recipients === 1 ? "1 guest" : `${message.recipients} guests`;
}

export function MessagesPanel({ data, onChangeReminder }: { data: EventPageData; onChangeReminder: () => void }) {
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
        <Text variant="footnote" tone="tint" accessibilityRole="link" onPress={onChangeReminder}>
          Change
        </Text>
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
      ) : (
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
                        {sentTo(message)}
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
