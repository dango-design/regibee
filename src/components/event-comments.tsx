"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/base/textarea/textarea";
import { deleteEventComment, postEventComment } from "@/lib/actions/event-comments";
import { MAX_COMMENT_LENGTH, type InvitationComment, type InvitationComments } from "@/lib/event-guest-list";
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
}

/** "Mar 5, 2:14 PM", where the event is. */
function formatPosted(iso: string, timeZone: string | null) {
  const options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" };
  try {
    return new Date(iso).toLocaleString("en-US", { ...options, timeZone: timeZone || "UTC" });
  } catch {
    return new Date(iso).toLocaleString("en-US", { ...options, timeZone: "UTC" });
  }
}

/**
 * The comment wall on the invitation: guests on their own link and the
 * event's hosts read and post. Hosts can delete any comment, and everyone
 * their own. The host's page shows the same wall.
 */
export function EventComments({
  slug,
  token,
  wall,
  timeZone,
  audienceNote = "Only guests and hosts see these.",
  postAction = postEventComment,
  deleteAction = deleteEventComment,
}: EventCommentsProps) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState("");
  // Comments posted or deleted here, shown until the refreshed page brings them back.
  const [posted, setPosted] = useState<InvitationComment[]>([]);
  const [deleted, setDeleted] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState<string | null>(null);

  const shown = [...posted, ...wall.comments.filter((c) => !posted.some((p) => p.id === c.id))].filter(
    (c) => !deleted.has(c.id),
  );

  const post = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!body.trim()) {
      setError("Write something first.");
      return;
    }
    setPosting(true);
    setError("");
    const result = await postAction({ slug, token, body });
    setPosting(false);
    if (result.error !== null) {
      setError(result.error);
      return;
    }
    setPosted((current) => [
      { id: result.id, name: "You", body: body.trim(), created_at: new Date().toISOString(), fromHost: !token, mine: true },
      ...current,
    ]);
    setBody("");
    router.refresh();
  };

  const remove = async (id: string) => {
    setConfirming(null);
    setError("");
    const result = await deleteAction({ slug, token, commentId: id });
    if (result.error !== null) {
      setError(result.error);
      return;
    }
    setDeleted((current) => new Set(current).add(id));
    router.refresh();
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

      {shown.length > 0 ? (
        <ol className="flex flex-col divide-y divide-secondary">
          {shown.map((comment) => (
            <li key={comment.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <p className="font-medium text-primary">{comment.mine ? "You" : comment.name}</p>
                {comment.fromHost && (
                  <span className="rounded-full bg-brand-primary px-2 py-0.5 text-xs font-medium text-brand-secondary">
                    Host
                  </span>
                )}
                <p className="text-sm text-tertiary">
                  <time dateTime={comment.created_at}>{formatPosted(comment.created_at, timeZone)}</time>
                </p>
              </div>
              <p className="whitespace-pre-line text-secondary">{comment.body}</p>
              {(comment.mine || wall.canModerate) &&
                (confirming === comment.id ? (
                  <p className="flex items-center gap-3 text-sm">
                    <span className="text-secondary">Delete this comment?</span>
                    <button
                      type="button"
                      onClick={() => remove(comment.id)}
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
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirming(comment.id)}
                    className="self-start cursor-pointer text-sm font-medium text-tertiary hover:text-secondary hover:underline max-sm:min-h-11"
                  >
                    Delete
                  </button>
                ))}
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-tertiary">No comments yet.</p>
      )}
    </section>
  );
}
