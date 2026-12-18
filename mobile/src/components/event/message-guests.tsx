// A message to guests without the composer: the website's MessageGuestsDialog
// (src/components/guest-messages.tsx). "New message" on the Messages tab opens
// it in the demo, which has no composer, and on a server that can't write a
// message in the composer yet (canComposeMessages). A message goes by email
// with each guest's own RSVP link, and also shows on the invitation. One to
// the guests with a tag (src/lib/guest-tags.ts) is emailed only.

import { useState } from "react";
import { View } from "react-native";

import { stoppedNotice } from "@shared/email-bounces";
import {
  MAX_MESSAGE_BODY_LENGTH,
  MAX_MESSAGE_SUBJECT_LENGTH,
  MESSAGE_AUDIENCES,
  noEmailNotice,
  postsForEveryone,
  type MessageAudience,
} from "@shared/event-updates";
import type { EventPageData } from "@shared/events-page-types";
import { sortTags } from "@shared/guest-tags";
import { messageConfirm } from "@shared/send-confirm";

import { ChoiceSheet } from "@/components/choice-sheet";
import { PreviewEmailToggle } from "@/components/event/email-preview";
import { Button, Divider, Field, haptic, Text } from "@/components/ui";
import { ValueRow } from "@/components/value-row";
import { errorMessage } from "@/lib/data";
import { askToSend, startHeldSend } from "@/lib/event-sends-data";
import { useRunEventAction } from "@/lib/events-data";
import { spacing } from "@/lib/theme";

function guestCount(count: number) {
  return count === 1 ? "1 guest" : `${count} guests`;
}

export function MessageGuestsForm({ data, onClose }: { data: EventPageData; onClose: () => void }) {
  const { run } = useRunEventAction();
  const { event, audienceCounts: counts, audienceTotals: totals } = data;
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
  const [error, setError] = useState<string | null>(null);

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
      setError("Write your message.");
      return;
    }
    setSending(true);
    setError(null);
    const input = { audience, subject, body, tagId: tag?.id ?? null };
    try {
      // The last look: who each email goes to, then it waits for Undo.
      const check = await run<{ names: string[]; emails: number }>("eventMessages.checkEventMessage", event.id, input);
      const yes = await askToSend(messageConfirm({ names: check.names, emails: check.emails, subject, everyone }));
      if (!yes) return;
      const held = await run<{ heldId: string; emails: number }>("eventMessages.holdEventMessage", event.id, input);
      haptic("success");
      const toEveryone = everyone;
      startHeldSend({
        eventId: event.id,
        heldId: held.heldId,
        emails: held.emails,
        sentLine: (result) => {
          const sentTo = `Sent to ${guestCount(result.sent)}`;
          if (result.posted === false) return sentTo;
          if (result.sent > 0) return `${sentTo}${toEveryone ? ", and posted on the invitation" : ""}`;
          return toEveryone ? "Posted on the invitation" : "Posted on their invitations";
        },
      });
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  return (
    <>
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
          <Button title="Cancel" size="small" variant="ghost" disabled={sending} onPress={onClose} />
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
        {error ? (
          <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        <Divider />
      </View>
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
    </>
  );
}
