// The comment wall on an invitation: the website's EventComments
// (src/components/event-comments.tsx). Guests on their own link and the
// event's hosts read and post. Hosts can delete any comment, and everyone
// their own. The host's event screen shows the same wall.
//
// It sends the website's own server actions, eventComments.postEventComment
// and deleteEventComment. A guest passes their token. A host passes none and
// is found by their account.

import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { MAX_COMMENT_LENGTH, type InvitationComment, type InvitationComments } from "@shared/event-guest-list";

import { Icon } from "@/components/icon";
import { Button, Field, haptic, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useRunEventAction } from "@/lib/events-data";
import { radius, spacing, useTheme } from "@/lib/theme";
import { useSectionBox } from "./section-surface";

/** "Mar 5, 2:14 PM", where the event is. */
function formatPosted(iso: string, timeZone: string | null) {
  const options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" };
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

  const shown = [...posted, ...wall.comments.filter((c) => !posted.some((p) => p.id === c.id))].filter((c) => !deleted.has(c.id));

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
        { id: result.id, name: "You", body: body.trim(), created_at: new Date().toISOString(), fromHost: !token, mine: true },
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
        <View>
          {shown.map((comment, index) => (
            <View
              key={comment.id}
              style={{
                gap: 4,
                paddingVertical: spacing.md,
                borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                borderTopColor: theme.border,
              }}
            >
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
                <Text variant="callout" style={{ fontWeight: "600" }}>
                  {comment.mine ? "You" : comment.name}
                </Text>
                {comment.fromHost ? (
                  <View style={[styles.hostTag, { backgroundColor: theme.tintSoft }]}>
                    <Text variant="caption" style={{ color: theme.tint }}>
                      Host
                    </Text>
                  </View>
                ) : null}
                <Text variant="footnote" tone="tertiary">
                  {formatPosted(comment.created_at, timeZone)}
                </Text>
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
                ) : (
                  <TextButton label="Delete" color={theme.textTertiary} onPress={() => setConfirming(comment.id)} />
                )
              ) : null}
            </View>
          ))}
        </View>
      ) : (
        <Text variant="footnote" tone="tertiary">
          No comments yet.
        </Text>
      )}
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
  hostTag: { borderRadius: 999, paddingHorizontal: spacing.sm, paddingVertical: 2 },
});
