// The comments on an invitation: the website's EventComments
// (src/components/event-comments.tsx). Guests on their own link and the
// event's hosts read and post, and reply and react to each other's comments.
// Replies sit under the comment that started the thread. Between the comments, one small line says who answered, when the
// host shows that. Hosts can delete any comment, and everyone their own. The
// host's event screen shows the same comments.
//
// It sends the website's own server actions, eventComments.postEventComment
// (with `replyTo` for a reply), deleteEventComment and toggleCommentReaction. A guest passes their token. A
// host passes none and is found by their account. Everyone else's comments
// can be reported from their "…" menu (ReportSheet). A phone has no pointer
// to hover with, so the menu and Reply always show, in gray.

import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import {
  COMMENT_REACTIONS,
  MAX_COMMENT_LENGTH,
  answerTag,
  feedRsvpSentences,
  reactionLabel,
  threadFeed,
  toggleReaction,
  type CommentReaction,
  type CommentReactionEmoji,
  type FeedItem,
  type InvitationComment,
  type InvitationComments,
} from "@shared/event-guest-list";

import { GuestAgreeToTerms } from "@/components/agree-to-terms";
import { HeaderMenu } from "@/components/header-menu";
import { ReportSheet } from "@/components/report-sheet";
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
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [reporting, setReporting] = useState<InvitationComment | null>(null);
  // Reactions changed here, by comment, shown until the reloaded page brings them back.
  const [reacted, setReacted] = useState<Record<string, CommentReaction[]>>({});
  const [reactedFor, setReactedFor] = useState(wall);
  if (reactedFor !== wall) {
    setReactedFor(wall);
    setReacted({});
  }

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
  const threads = threadFeed(shown);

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
          fromHost: !token && wall.hostTag !== false,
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

  const reply = async (to: InvitationComment, text: string): Promise<string | null> => {
    try {
      const result = await run<{ id: string }>("eventComments.postEventComment", { slug, token, body: text, replyTo: to.id });
      haptic("success");
      setPosted((current) => [
        {
          id: result.id,
          name: "You",
          body: text.trim(),
          created_at: showTimes ? new Date().toISOString() : null,
          fromHost: !token && wall.hostTag !== false,
          mine: true,
          threadId: to.threadId ?? to.id,
          answering: to.threadId ? (to.mine ? "You" : to.name) : null,
        },
        ...current,
      ]);
      setReplyingTo(null);
      return null;
    } catch (e) {
      haptic("warning");
      return errorMessage(e);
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

  const react = async (comment: InvitationComment, emoji: CommentReactionEmoji) => {
    const before = reacted[comment.id] ?? comment.reactions ?? [];
    setError("");
    setReacted((current) => ({ ...current, [comment.id]: toggleReaction(before, emoji) }));
    try {
      const result = await run<{ reactions: CommentReaction[] }>("eventComments.toggleCommentReaction", {
        slug,
        token,
        commentId: comment.id,
        emoji,
      });
      setReacted((current) => ({ ...current, [comment.id]: result.reactions }));
    } catch (e) {
      haptic("warning");
      setReacted((current) => ({ ...current, [comment.id]: before }));
      setError(errorMessage(e));
    }
  };

  /** One comment or reply, without the replies under it. */
  const renderComment = (comment: InvitationComment) => {
    const name = comment.mine ? "You" : comment.name;
    return (
      <View style={{ flexDirection: "row", gap: spacing.md }}>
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
            {comment.answering ? (
              <Text variant="footnote" tone="tertiary">
                to {comment.answering === "You" ? "you" : comment.answering}
              </Text>
            ) : null}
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
          <CommentReactions
            reactions={reacted[comment.id] ?? comment.reactions ?? []}
            canReact={Boolean(wall.canReact)}
            onToggle={(emoji) => react(comment, emoji)}
          >
            {wall.canReply ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Reply to ${comment.mine ? "your comment" : comment.name}`}
                hitSlop={6}
                onPress={() => {
                  haptic();
                  setReplyingTo(comment.id);
                }}
                style={({ pressed }) => [styles.chip, { borderColor: "transparent", opacity: pressed ? 0.6 : 1 }]}
              >
                <Icon name="reply" size={14} color={theme.textTertiary} />
                <Text variant="footnote" tone="tertiary" style={{ fontWeight: "600" }}>
                  Reply
                </Text>
              </Pressable>
            ) : null}
          </CommentReactions>
          {replyingTo === comment.id ? (
            <ReplyForm
              name={comment.mine ? "your comment" : comment.name}
              onPost={(text) => reply(comment, text)}
              onClose={() => setReplyingTo(null)}
            />
          ) : null}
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
            stray tap away. It still asks first, in the comment. Everyone
            else's comments can be reported from it. */}
        <HeaderMenu
          size="small"
          color={theme.textTertiary}
          accessibilityLabel={`More actions for the comment from ${comment.mine ? "you" : name}`}
          title="Comment"
          choices={[
            ...(comment.mine ? [] : [{ label: "Report comment", icon: "flag" as const, onPress: () => setReporting(comment) }]),
            ...(comment.mine || wall.canModerate
              ? [{ label: "Delete comment", icon: "trash" as const, destructive: true, onPress: () => setConfirming(comment.id) }]
              : []),
          ]}
        />
      </View>
    );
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
          <GuestAgreeToTerms by="commenting" />
        </View>
      ) : null}
      {error ? (
        <Text variant="footnote" tone="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      {threads.length > 0 ? (
        <View style={{ gap: spacing.lg }}>
          {threads.map((item) => {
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
            return (
              <View key={item.comment.id} style={{ gap: spacing.md }}>
                {renderComment(item.comment)}
                {item.replies.length > 0 ? (
                  <View style={[styles.replies, { borderLeftColor: theme.border }]}>
                    {item.replies.map((answer) => (
                      <View key={answer.id}>{renderComment(answer)}</View>
                    ))}
                  </View>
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
      {reporting ? (
        <ReportSheet
          visible
          onClose={() => setReporting(null)}
          target={{ kind: "comment", slug, token, commentId: reporting.id }}
          name={reporting.name}
        />
      ) : null}
    </View>
  );
}

/**
 * A comment's emoji reactions, and a button to add one. Each chip toggles the
 * viewer's own reaction. When they can't react, the chips only show.
 */
function CommentReactions({
  reactions,
  canReact,
  onToggle,
  children,
}: {
  reactions: CommentReaction[];
  canReact: boolean;
  onToggle: (emoji: CommentReactionEmoji) => void;
  /** After the reactions, on the same line: the Reply button. */
  children?: ReactNode;
}) {
  const theme = useTheme();
  const [picking, setPicking] = useState(false);
  if (reactions.length === 0 && !canReact && !children) return null;

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
      {reactions.map((reaction) => {
        const look = {
          borderColor: reaction.mine ? theme.tint : theme.border,
          backgroundColor: reaction.mine ? theme.tintSoft : "transparent",
        };
        const content = (
          <>
            <Text variant="footnote">{reaction.emoji}</Text>
            <Text variant="footnote" style={{ fontWeight: "600", color: reaction.mine ? theme.tint : theme.textSecondary }}>
              {reaction.count}
            </Text>
          </>
        );
        return canReact ? (
          <Pressable
            key={reaction.emoji}
            accessibilityRole="button"
            accessibilityLabel={reactionLabel(reaction)}
            accessibilityState={{ selected: reaction.mine }}
            hitSlop={4}
            onPress={() => {
              haptic();
              onToggle(reaction.emoji);
            }}
            style={({ pressed }) => [styles.chip, look, { opacity: pressed ? 0.6 : 1 }]}
          >
            {content}
          </Pressable>
        ) : (
          <View key={reaction.emoji} accessible accessibilityLabel={reactionLabel(reaction)} style={[styles.chip, look]}>
            {content}
          </View>
        );
      })}
      {canReact ? (
        picking ? (
          <View
            accessibilityLabel="Pick a reaction"
            style={[styles.picker, { borderColor: theme.border, backgroundColor: theme.surface }]}
          >
            {COMMENT_REACTIONS.map((emoji) => (
              <Pressable
                key={emoji}
                accessibilityRole="button"
                accessibilityLabel={`React with ${emoji}`}
                onPress={() => {
                  haptic();
                  setPicking(false);
                  // Picking one already added leaves it, rather than taking it away.
                  if (!reactions.some((r) => r.emoji === emoji && r.mine)) onToggle(emoji);
                }}
                style={({ pressed }) => [styles.pickerEmoji, { opacity: pressed ? 0.5 : 1 }]}
              >
                <Text variant="headline">{emoji}</Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add a reaction"
            hitSlop={6}
            onPress={() => {
              haptic();
              setPicking(true);
            }}
            style={({ pressed }) => [styles.chip, { borderColor: "transparent", opacity: pressed ? 0.6 : 1 }]}
          >
            <Icon name="addReaction" size={16} color={theme.textTertiary} />
          </Pressable>
        )
      ) : null}
      {children}
    </View>
  );
}

/** The box under a comment to reply to it. It keeps its own words, so each one starts empty. */
function ReplyForm({
  name,
  onPost,
  onClose,
}: {
  /** Who it answers, or "your comment". */
  name: string;
  /** Posts the reply, and hands back an error to show. */
  onPost: (body: string) => Promise<string | null>;
  onClose: () => void;
}) {
  const [body, setBody] = useState("");
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState("");

  const post = async () => {
    if (!body.trim()) {
      setError("Write something first.");
      return;
    }
    setPosting(true);
    const failed = await onPost(body);
    // Once it's posted, the form is gone.
    if (failed === null) return;
    setPosting(false);
    setError(failed);
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <Field
        accessibilityLabel={`Reply to ${name}`}
        value={body}
        onChangeText={(value) => {
          setBody(value);
          setError("");
        }}
        maxLength={MAX_COMMENT_LENGTH}
        multiline
        autoFocus
      />
      {error ? (
        <Text variant="footnote" tone="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: spacing.sm }}>
        <Button title="Cancel" size="small" variant="ghost" disabled={posting} onPress={onClose} />
        <Button title="Post reply" size="small" loading={posting} onPress={post} />
      </View>
      <GuestAgreeToTerms by="commenting" />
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
  replies: { gap: spacing.md, marginLeft: spacing.lg, paddingLeft: spacing.md, borderLeftWidth: 2 },
  box: { gap: spacing.md, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.lg },
  circle: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  tag: { borderRadius: 999, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: 32,
    paddingHorizontal: spacing.sm,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  picker: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 2,
  },
  pickerEmoji: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
});
