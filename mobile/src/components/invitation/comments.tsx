// The comments on an invitation: the website's EventComments
// (src/components/event-comments.tsx). Guests on their own link and the
// event's hosts read and post. Between the comments, one small line says who
// answered, when the host shows that. Hosts can delete any comment, and
// everyone their own. The host's event screen shows the same comments.
//
// It sends the website's own server actions, eventComments.postEventComment
// and deleteEventComment. A guest passes their token. A host passes none and
// is found by their account.

import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import {
  MAX_COMMENT_LENGTH,
  answerTag,
  feedRsvpSentences,
  type FeedItem,
  type InvitationComment,
  type InvitationComments,
} from "@shared/event-guest-list";

import { HeaderMenu } from "@/components/header-menu";
import { Icon } from "@/components/icon";
import { Button, Field, haptic, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useRunEventAction } from "@/lib/events-data";
import { radius, spacing, useTheme } from "@/lib/theme";
import { useSectionColors } from "./colors";
import { useSectionBox } from "./section-surface";

/** "Mar 5, 2:14 PM", or "Mar 5" with `dayOnly`, where the event is. */
function formatPosted(iso: string, timeZone: string | null, dayOnly = false) {
  const options: Intl.DateTimeFormatOptions = dayOnly
    ? { month: "short", day: "numeric" }
    : { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" };
  try {
    return new Date(iso).toLocaleString("en-US", { ...options, timeZone: timeZone || "UTC" });
  } catch {
    return new Date(iso).toLocaleString("en-US", { ...options, timeZone: "UTC" });
  }
}

export function CommentWall({
  slug,
  token,
  wall,
  timeZone,
  audienceNote = "Only guests and hosts see these.",
}: {
  slug: string;
  /** The guest's own token, or null for a host. */
  token: string | null;
  wall: InvitationComments;
  /** The event's time zone, for the dates. */
  timeZone: string | null;
  /** Who can read the wall, said once under the heading. */
  audienceNote?: string;
}) {
  const theme = useTheme();
  const box = useSectionBox();
  const { run } = useRunEventAction();
  const [body, setBody] = useState("");
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState("");
  // Comments posted or deleted here, shown until the reloaded page brings them back.
  const [posted, setPosted] = useState<InvitationComment[]>([]);
  const [deleted, setDeleted] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState<string | null>(null);

  const showTimes = wall.showTimes !== false;
  const mint = useSectionColors("mint");

  // An older server sent only the comments.
  const loaded: FeedItem[] = wall.feed ?? wall.comments.map((comment) => ({ kind: "comment", comment }));
  const loadedIds = new Set(loaded.flatMap((item) => (item.kind === "comment" ? [item.comment.id] : [])));
  const shown: FeedItem[] = [
    ...posted.filter((c) => !loadedIds.has(c.id)).map((comment): FeedItem => ({ kind: "comment", comment })),
    ...loaded,
  ].filter((item) => item.kind !== "comment" || !deleted.has(item.comment.id));
  const hasComments = shown.some((item) => item.kind === "comment");

  const post = async () => {
    if (!body.trim()) {
      setError("Write something first.");
      return;
    }
    setPosting(true);
    setError("");
    try {
      const result = await run<{ id: string }>("eventComments.postEventComment", { slug, token, body });
      haptic("success");
      setPosted((current) => [
        {
          id: result.id,
          name: "You",
          body: body.trim(),
          created_at: showTimes ? new Date().toISOString() : null,
          fromHost: !token,
          mine: true,
        },
        ...current,
      ]);
      setBody("");
    } catch (e) {
      haptic("warning");
      setError(errorMessage(e));
    } finally {
      setPosting(false);
    }
  };

  const remove = async (id: string) => {
    setConfirming(null);
    setError("");
    try {
      await run("eventComments.deleteEventComment", { slug, token, commentId: id });
      setDeleted((current) => new Set(current).add(id));
    } catch (e) {
      haptic("warning");
      setError(errorMessage(e));
    }
  };

  return (
    <View style={[styles.box, { borderColor: theme.border }, box]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <View style={[styles.circle, { backgroundColor: theme.surfaceAlt }]}>
          <Icon name="chat" size={17} color={theme.tint} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="headline" accessibilityRole="header">
            Comments
          </Text>
          <Text variant="footnote" tone="tertiary">
            {audienceNote}
          </Text>
        </View>
      </View>

      {wall.canPost ? (
        <View style={{ gap: spacing.sm }}>
          <Field
            accessibilityLabel="Write a comment"
            value={body}
            onChangeText={(value) => {
              setBody(value);
              setError("");
            }}
            maxLength={MAX_COMMENT_LENGTH}
            multiline
            placeholder="Can't wait! Anyone want to carpool?"
          />
          <Button title="Post" size="small" loading={posting} onPress={post} style={{ alignSelf: "flex-end" }} />
        </View>
      ) : null}
      {error ? (
        <Text variant="footnote" tone="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      {shown.length > 0 ? (
        <View style={{ gap: spacing.lg }}>
          {shown.map((item) => {
            if (item.kind === "rsvps") {
              // Who answered: one quiet line, so the comments stay in front.
              const line = feedRsvpSentences(item.rsvps).join(" · ");
              return (
                <View key={item.id} style={{ flexDirection: "row", gap: spacing.sm, paddingLeft: spacing.md }}>
                  <Icon name="check" size={13} color={theme.textTertiary} />
                  <Text variant="footnote" tone="tertiary" style={{ flex: 1 }}>
                    {item.created_at ? `${line} · ${formatPosted(item.created_at, timeZone, true)}` : line}
                  </Text>
                </View>
              );
            }
            const comment = item.comment;
            const name = comment.mine ? "You" : comment.name;
            return (
              <View key={comment.id} style={{ flexDirection: "row", gap: spacing.md }}>
                <View
                  style={[styles.avatar, { backgroundColor: comment.fromHost ? theme.tintSoft : theme.surfaceAlt }]}
                  importantForAccessibility="no-hide-descendants"
                  accessibilityElementsHidden
                >
                  <Text variant="footnote" style={{ fontWeight: "700", color: comment.fromHost ? theme.tint : theme.textSecondary }}>
                    {name.trim().charAt(0).toUpperCase() || "?"}
                  </Text>
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
                    <Text variant="callout" style={{ fontWeight: "600" }}>
                      {name}
                    </Text>
                    {comment.fromHost ? (
                      <View style={[styles.tag, { backgroundColor: theme.tintSoft }]}>
                        <Text variant="caption" style={{ color: theme.tint }}>
                          Host
                        </Text>
                      </View>
                    ) : null}
                    {comment.rsvp ? (
                      <View style={[styles.tag, { backgroundColor: comment.rsvp === "yes" ? mint.fill : theme.surfaceAlt }]}>
                        <Text
                          variant="caption"
                          style={{ color: comment.rsvp === "yes" ? mint.ink : comment.rsvp === "maybe" ? theme.textSecondary : theme.textTertiary }}
                        >
                          {answerTag(comment.rsvp)}
                        </Text>
                      </View>
                    ) : null}
                    {comment.created_at ? (
                      <Text variant="footnote" tone="tertiary">
                        {formatPosted(comment.created_at, timeZone)}
                      </Text>
                    ) : null}
                  </View>
                  <Text variant="callout" tone="secondary">
                    {comment.body}
                  </Text>
                  {comment.mine || wall.canModerate ? (
                    confirming === comment.id ? (
                      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.lg }}>
                        <Text variant="footnote" tone="secondary">
                          Delete this comment?
                        </Text>
                        <TextButton label="Delete" color={theme.danger} onPress={() => remove(comment.id)} />
                        <TextButton label="Keep" color={theme.textTertiary} onPress={() => setConfirming(null)} />
                      </View>
                    ) : null
                  ) : null}
                </View>
                {/* Delete is in a "…" menu, as on the website, so it isn't one
                    stray tap away. It still asks first, in the comment. */}
                {comment.mine || wall.canModerate ? (
                  <HeaderMenu
                    size="small"
                    accessibilityLabel={`More actions for the comment from ${comment.mine ? "you" : name}`}
                    title="Comment"
                    choices={[{ label: "Delete comment", icon: "trash", destructive: true, onPress: () => setConfirming(comment.id) }]}
                  />
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}
      {!hasComments ? (
        <Text variant="footnote" tone="tertiary">
          No comments yet.
        </Text>
      ) : null}
    </View>
  );
}

/** A small word that acts as a button, with a tap area big enough for a finger. */
function TextButton({ label, color, onPress }: { label: string; color: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={8}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => ({ minHeight: 44, justifyContent: "center", alignSelf: "flex-start", opacity: pressed ? 0.6 : 1 })}
    >
      <Text variant="footnote" style={{ fontWeight: "600", color }}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.md, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.lg },
  circle: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  tag: { borderRadius: 999, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});
