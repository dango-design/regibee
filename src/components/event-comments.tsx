"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck, Loader2, MessageCircle, SmilePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { TextArea } from "@/components/base/textarea/textarea";
import { SITE_UPDATED_COPY, answerFrom } from "@/lib/action-answer";
import { deleteEventComment, postEventComment, toggleCommentReaction } from "@/lib/actions/event-comments";
import {
  COMMENT_REACTIONS,
  MAX_COMMENT_LENGTH,
  answerTag,
  feedRsvpSentences,
  reactionLabel,
  toggleReaction,
  type CommentReaction,
  type CommentReactionEmoji,
  type FeedItem,
  type InvitationComment,
  type InvitationComments,
  type ShownAnswer,
} from "@/lib/event-guest-list";
import { SECTION_CARD } from "@/lib/invitation-style";
import { cx } from "@/lib/utils/cx";

export interface EventCommentsProps {
  slug: string;
  /** The guest's own token, or null for a host. */
  token: string | null;
  wall: InvitationComments;
  /** The event's time zone, for the dates. */
  timeZone: string | null;
  /** Who can read the wall, said once under the heading. */
  audienceNote?: string;
  postAction?: typeof postEventComment;
  deleteAction?: typeof deleteEventComment;
  reactAction?: typeof toggleCommentReaction;
}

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

const ANSWER_TAG: Record<ShownAnswer, string> = {
  yes: "bg-mint-50 text-mint-900 dark:bg-mint-500/10 dark:text-mint-200",
  maybe: "bg-secondary text-secondary",
  no: "bg-secondary text-tertiary",
};

/** The first letter of a name, in a circle beside the comment. */
function Avatar({ name, host }: { name: string; host: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
        host ? "bg-brand-primary text-brand-secondary" : "bg-secondary text-secondary",
      )}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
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
}: {
  reactions: CommentReaction[];
  canReact: boolean;
  onToggle: (emoji: CommentReactionEmoji) => void;
}) {
  const [picking, setPicking] = useState(false);
  if (reactions.length === 0 && !canReact) return null;

  const chip = "inline-flex h-7 items-center gap-1 rounded-full border px-2 text-sm max-sm:h-9";
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {reactions.map((reaction) => {
        const label = reactionLabel(reaction);
        const look = reaction.mine
          ? "border-brand bg-brand-primary text-brand-secondary"
          : "border-secondary bg-primary text-secondary";
        return canReact ? (
          <button
            key={reaction.emoji}
            type="button"
            aria-pressed={reaction.mine}
            aria-label={label}
            title={label}
            onClick={() => onToggle(reaction.emoji)}
            className={cx(chip, look, "cursor-pointer hover:border-primary")}
          >
            <span aria-hidden="true">{reaction.emoji}</span>
            <span aria-hidden="true" className="font-medium tabular-nums">
              {reaction.count}
            </span>
          </button>
        ) : (
          <span key={reaction.emoji} role="img" aria-label={label} title={label} className={cx(chip, look)}>
            <span aria-hidden="true">{reaction.emoji}</span>
            <span aria-hidden="true" className="font-medium tabular-nums">
              {reaction.count}
            </span>
          </span>
        );
      })}
      {canReact &&
        (picking ? (
          <div
            role="group"
            aria-label="Pick a reaction"
            className="inline-flex items-center gap-0.5 rounded-full border border-secondary bg-primary p-0.5 shadow-xs"
            onKeyDown={(event) => {
              if (event.key === "Escape") setPicking(false);
            }}
          >
            {COMMENT_REACTIONS.map((emoji, index) => (
              <button
                key={emoji}
                type="button"
                aria-label={`React with ${emoji}`}
                autoFocus={index === 0}
                onClick={() => {
                  setPicking(false);
                  // Picking one already added leaves it, rather than taking it away.
                  if (!reactions.some((r) => r.emoji === emoji && r.mine)) onToggle(emoji);
                }}
                className="flex size-8 cursor-pointer items-center justify-center rounded-full text-base hover:bg-secondary max-sm:size-10"
              >
                <span aria-hidden="true">{emoji}</span>
              </button>
            ))}
          </div>
        ) : (
          <button
            type="button"
            aria-label="Add a reaction"
            title="Add a reaction"
            onClick={() => setPicking(true)}
            className={cx(chip, "cursor-pointer border-transparent text-tertiary hover:border-secondary hover:text-secondary")}
          >
            <SmilePlus aria-hidden="true" className="size-4" />
          </button>
        ))}
    </div>
  );
}

/**
 * The comments on the invitation: guests on their own link and the event's
 * hosts read and post, and react to each other's comments. Between the
 * comments, one small line says who answered, when the host shows that. Hosts
 * can delete any comment, and everyone their own. The host's page shows the
 * same comments.
 */
export function EventComments({
  slug,
  token,
  wall,
  timeZone,
  audienceNote = "Only guests and hosts see these.",
  postAction = postEventComment,
  deleteAction = deleteEventComment,
  reactAction = toggleCommentReaction,
}: EventCommentsProps) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState("");
  // Comments posted or deleted here, shown until the refreshed page brings them back.
  const [posted, setPosted] = useState<InvitationComment[]>([]);
  const [deleted, setDeleted] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState<string | null>(null);
  // Reactions changed here, by comment, shown until the refreshed page brings them back.
  const [reacted, setReacted] = useState<Record<string, CommentReaction[]>>({});
  const [reactedFor, setReactedFor] = useState(wall);
  if (reactedFor !== wall) {
    setReactedFor(wall);
    setReacted({});
  }
  const showTimes = wall.showTimes !== false;

  // An older server sent only the comments.
  const loaded: FeedItem[] = wall.feed ?? wall.comments.map((comment) => ({ kind: "comment", comment }));
  const loadedIds = new Set(loaded.flatMap((item) => (item.kind === "comment" ? [item.comment.id] : [])));
  const shown: FeedItem[] = [
    ...posted.filter((c) => !loadedIds.has(c.id)).map((comment): FeedItem => ({ kind: "comment", comment })),
    ...loaded,
  ].filter((item) => item.kind !== "comment" || !deleted.has(item.comment.id));
  const hasComments = shown.some((item) => item.kind === "comment");

  const post = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!body.trim()) {
      setError("Write something first.");
      return;
    }
    setPosting(true);
    setError("");
    const result = await answerFrom(
      postAction({ slug, token, body }),
      "Your comment may have been posted. Reload the page to check before you try again.",
      SITE_UPDATED_COPY,
    );
    setPosting(false);
    if (result.error !== null) {
      setError(result.error);
      return;
    }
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
    router.refresh();
  };

  const remove = async (id: string) => {
    setConfirming(null);
    setError("");
    const result = await answerFrom(deleteAction({ slug, token, commentId: id }));
    if (result.error !== null) {
      setError(result.error);
      return;
    }
    setDeleted((current) => new Set(current).add(id));
    router.refresh();
  };

  const react = async (comment: InvitationComment, emoji: CommentReactionEmoji) => {
    const before = reacted[comment.id] ?? comment.reactions ?? [];
    setError("");
    setReacted((current) => ({ ...current, [comment.id]: toggleReaction(before, emoji) }));
    const result = await answerFrom(reactAction({ slug, token, commentId: comment.id, emoji }));
    if (result.error !== null) {
      setReacted((current) => ({ ...current, [comment.id]: before }));
      setError(result.error);
      return;
    }
    setReacted((current) => ({ ...current, [comment.id]: result.reactions }));
  };

  return (
    <section aria-labelledby="comments-heading" className={cx("flex flex-col gap-4 rounded-2xl border border-secondary p-4 sm:p-5", SECTION_CARD)}>
      <div className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary">
          <MessageCircle aria-hidden="true" className="size-4.5 text-brand-tertiary" />
        </span>
        <div className="min-w-0">
          <h2 id="comments-heading" className="font-medium text-primary">
            Comments
          </h2>
          <p className="text-sm text-tertiary">{audienceNote}</p>
        </div>
      </div>

      {wall.canPost && (
        <form onSubmit={post} className="flex flex-col gap-2">
          <TextArea
            aria-label="Write a comment"
            value={body}
            onChange={(value) => {
              setBody(value);
              setError("");
            }}
            maxLength={MAX_COMMENT_LENGTH}
            rows={2}
            placeholder="Can't wait! Anyone want to carpool?"
          />
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={posting}>
              <span className="inline-flex items-center gap-1.5">
                {posting && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
                {posting ? "Posting…" : "Post"}
              </span>
            </Button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-error-primary">
          {error}
        </p>
      )}

      {shown.length > 0 && (
        <ol className="flex flex-col gap-4">
          {shown.map((item) =>
            item.kind === "rsvps" ? (
              // Who answered: one quiet line, so the comments stay in front.
              <li key={item.id} className="flex items-start gap-2 pl-3 text-sm text-tertiary">
                <CalendarCheck aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                <p>
                  {feedRsvpSentences(item.rsvps).join(" · ")}
                  {item.created_at && (
                    <>
                      {" · "}
                      <time dateTime={item.created_at}>{formatPosted(item.created_at, timeZone, true)}</time>
                    </>
                  )}
                </p>
              </li>
            ) : (
              <li key={item.comment.id} className="flex gap-3">
                <Avatar name={item.comment.mine ? "You" : item.comment.name} host={item.comment.fromHost} />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="font-medium text-primary">{item.comment.mine ? "You" : item.comment.name}</p>
                    {item.comment.fromHost && (
                      <span className="rounded-full bg-brand-primary px-2 py-0.5 text-xs font-medium text-brand-secondary">
                        Host
                      </span>
                    )}
                    {item.comment.rsvp && (
                      <span className={cx("rounded-full px-2 py-0.5 text-xs font-medium", ANSWER_TAG[item.comment.rsvp])}>
                        {answerTag(item.comment.rsvp)}
                      </span>
                    )}
                    {item.comment.created_at && (
                      <p className="text-sm text-tertiary">
                        <time dateTime={item.comment.created_at}>{formatPosted(item.comment.created_at, timeZone)}</time>
                      </p>
                    )}
                  </div>
                  <p className="whitespace-pre-line text-secondary">{item.comment.body}</p>
                  <CommentReactions
                    reactions={reacted[item.comment.id] ?? item.comment.reactions ?? []}
                    canReact={Boolean(wall.canReact)}
                    onToggle={(emoji) => react(item.comment, emoji)}
                  />
                  {(item.comment.mine || wall.canModerate) &&
                    (confirming === item.comment.id ? (
                      <p className="flex items-center gap-3 text-sm">
                        <span className="text-secondary">Delete this comment?</span>
                        <button
                          type="button"
                          onClick={() => remove(item.comment.id)}
                          className="cursor-pointer font-medium text-error-primary hover:underline max-sm:min-h-11"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirming(null)}
                          className="cursor-pointer font-medium text-tertiary hover:underline max-sm:min-h-11"
                        >
                          Keep
                        </button>
                      </p>
                    ) : null)}
                </div>
                {/* Delete is in a "…" menu, so it isn't one stray click away.
                    It still asks first, in the comment. */}
                {(item.comment.mine || wall.canModerate) && (
                  <RowActionsMenu
                    label={`More actions for the comment from ${item.comment.mine ? "you" : item.comment.name}`}
                    className="-mt-1 shrink-0"
                    actions={[{ id: "delete", label: "Delete comment", icon: Trash2, destructive: true }]}
                    onAction={() => setConfirming(item.comment.id)}
                  />
                )}
              </li>
            ),
          )}
        </ol>
      )}
      {!hasComments && <p className="text-sm text-tertiary">No comments yet.</p>}
    </section>
  );
}
