// Reading an invitation's comments and their reactions, on the server only.
// The rules for who sees them are in src/lib/event-guest-list.ts, and
// posting, deleting and reacting are in src/lib/actions/event-comments.ts.

import { commentsBySuspended } from "@/lib/suspensions-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  COMMENTS_SHOWN,
  MAX_COMMENTS_PER_GUEST_PER_DAY,
  RSVPS_SHOWN,
  buildFeed,
  foldPlusOnes,
  guestListGroups,
  guestListName,
  summarizeReactions,
  type CommentReaction,
  seesGuestNames,
  shownAnswers,
  type FeedRsvp,
  type InvitationComment,
  type InvitationComments,
  type ShownAnswer,
} from "@/lib/event-guest-list";
import type { EventDetails } from "@/lib/events";
import { withoutHiddenComments } from "@/lib/comment-blocks";
import { hiddenWriters, loadViewerBlocks, type GuestAccountRef, type ViewerBlocks } from "@/lib/comment-blocks-server";
import { hostsGuestsSee } from "@/lib/shown-hosts";
import type { GuestCommentRow } from "@/lib/guest-messages";

interface ReactionRow {
  comment_id: string;
  guest_id: string | null;
  author_id: string | null;
  name: string;
  emoji: string;
}

/** Who's looking: a guest on their own link, or a host's account. */
export interface ReactionViewer {
  guestId: string | null;
  hostId: string | null;
}

/**
 * The reactions on these comments, by comment id, as this viewer sees them.
 * Null when they couldn't be read, such as before the migration has run.
 * No guest or account ids leave the server: only names, counts and whether
 * the viewer added each one. With `blocks`, leaves out reactions from anyone
 * a block hides (src/lib/comment-blocks.ts).
 */
export async function loadCommentReactions(
  commentIds: string[],
  viewer: ReactionViewer,
  blocks?: ViewerBlocks,
): Promise<Map<string, CommentReaction[]> | null> {
  const byComment = new Map<string, CommentReaction[]>();
  if (commentIds.length === 0) return byComment;
  const { data, error } = await supabaseAdmin
    .from("event_comment_reactions")
    .select("comment_id, guest_id, author_id, name, emoji")
    .in("comment_id", commentIds)
    .order("created_at", { ascending: true });
  if (error) {
    // 42P01 and PGRST205: the table isn't there yet.
    if (error.code !== "42P01" && error.code !== "PGRST205") {
      console.error("[event comments] Failed to load reactions:", error);
    }
    return null;
  }
  let rows = (data || []) as ReactionRow[];
  if (blocks) {
    try {
      const hidden = await hiddenWriters(blocks, rows);
      rows = rows.filter((row) => !hidden(row));
    } catch (err) {
      console.error("[event comments] Failed to read who reacted:", err);
      return null;
    }
  }
  for (const id of commentIds) {
    const these = rows
      .filter((row) => row.comment_id === id)
      .map((row) => ({
        emoji: row.emoji,
        name: row.name,
        mine: Boolean(
          (viewer.guestId && row.guest_id === viewer.guestId) || (viewer.hostId && row.author_id === viewer.hostId),
        ),
      }));
    const reactions = summarizeReactions(these);
    if (reactions.length > 0) byComment.set(id, reactions);
  }
  return byComment;
}

interface CommentRow {
  id: string;
  guest_id: string | null;
  author_id: string | null;
  name: string;
  body: string;
  created_at: string;
  rsvp_status?: string | null;
  /** The first comment of the thread, for a reply. */
  thread_id?: string | null;
  /** The comment a reply answers. */
  answers_id?: string | null;
}

/**
 * The comments these replies belong to and answer that aren't among them: a
 * new reply can be to a comment older than the ones loaded.
 */
async function loadAnsweredComments(eventId: string, rows: CommentRow[]): Promise<CommentRow[]> {
  const have = new Set(rows.map((row) => row.id));
  const missing = [...new Set(rows.flatMap((row) => [row.thread_id, row.answers_id]))].filter(
    (id): id is string => Boolean(id) && !have.has(id!),
  );
  if (missing.length === 0) return [];
  const { data, error } = await supabaseAdmin.from("event_comments").select("*").eq("event_id", eventId).in("id", missing);
  if (error) console.error("[event comments] Failed to load the comments replied to:", error);
  return (data || []) as CommentRow[];
}

/**
 * The comments for the invitation, as this viewer sees them, or null when
 * the host turned comments off or the viewer is neither a guest on their own
 * link nor a host. Newest first, with a line for the guests who answered
 * between them when the host shows that and the viewer may see the guest
 * list. No guest or account ids leave the server, and no times when the
 * host hides them.
 */
export async function loadInvitationComments(
  event: Pick<
    EventDetails,
    | "id"
    | "allow_comments"
    | "cancelled_at"
    | "show_guest_list"
    | "guest_list_shows"
    | "guest_list_groups"
    | "guest_list_after_rsvp"
    | "feed_rsvps"
    | "feed_times"
  > &
    Partial<Pick<EventDetails, "hosts_shown" | "owner_id">>,
  viewer: {
    guestId: string | null;
    /** The guest's answer, on their own link. */
    guestStatus?: string | null;
    hostId: string | null;
    /**
     * The host can only view (src/lib/event-host-roles.ts). They read the
     * wall but can't delete, and post only as a guest on their own link.
     */
    readOnly?: boolean;
    /** The host's own event page, which always shows times. */
    hostPage?: boolean;
    /** The account the viewer is signed in with, when they are. A host's is hostId. */
    accountId?: string | null;
    /** The viewer's guest row, for the account their link belongs to. */
    guest?: GuestAccountRef | null;
  },
): Promise<InvitationComments | null> {
  if (!event.allow_comments) return null;
  if (!viewer.guestId && !viewer.hostId) return null;

  // Who answered shows only to someone who may see the guest list, and only
  // for the answers it lists.
  const seesNames =
    Boolean(event.show_guest_list) &&
    seesGuestNames({
      isHost: Boolean(viewer.hostId),
      guestStatus: viewer.guestStatus ?? (viewer.guestId ? "pending" : null),
      afterRsvp: Boolean(event.guest_list_after_rsvp),
    });
  const answers = shownAnswers(guestListGroups(event));
  const shown = (status: string | null | undefined): ShownAnswer | null =>
    seesNames && answers.includes(status as ShownAnswer) ? (status as ShownAnswer) : null;
  const withRsvps = seesNames && event.feed_rsvps !== false;
  const showTimes = Boolean(viewer.hostPage) || event.feed_times !== false;

  const [commentRead, guestRead, blocks] = await Promise.all([
    supabaseAdmin
      .from("event_comments")
      .select("*")
      .eq("event_id", event.id)
      .order("created_at", { ascending: false })
      .limit(COMMENTS_SHOWN),
    withRsvps
      ? supabaseAdmin
          .from("event_guests")
          .select("id, name, unnamed, household_id, rsvp_status, responded_at")
          .eq("event_id", event.id)
          .in("rsvp_status", answers)
          .not("responded_at", "is", null)
          .order("responded_at", { ascending: false })
          .limit(RSVPS_SHOWN)
      : Promise.resolve({ data: [], error: null }),
    // Comments from someone either side blocked don't show (src/lib/comment-blocks.ts).
    loadViewerBlocks({
      accountId: viewer.hostId ?? viewer.accountId ?? null,
      guest: viewer.guestId ? (viewer.guest ?? null) : null,
      hostsEvent: Boolean(viewer.hostId),
    }).catch((err) => {
      console.error("[event comments] Failed to load blocks:", err);
      return null;
    }),
  ]);
  if (commentRead.error) {
    console.error("[event comments] Failed to load comments:", commentRead.error);
    return null;
  }
  // Without the blocks, nobody can be ruled out, so show nothing.
  if (!blocks) return null;
  if (guestRead.error) console.error("[event comments] Failed to load answers:", guestRead.error);

  const newest = (commentRead.data || []) as CommentRow[];
  const loaded = [...newest, ...(await loadAnsweredComments(event.id, newest))];
  let rows: CommentRow[];
  try {
    rows = withoutHiddenComments(loaded, await hiddenWriters(blocks, loaded));
  } catch (err) {
    console.error("[event comments] Failed to read who wrote the comments:", err);
    return null;
  }
  const byId = new Map(rows.map((row) => [row.id, row]));
  const isMine = (row: CommentRow) =>
    Boolean((viewer.guestId && row.guest_id === viewer.guestId) || (viewer.hostId && row.author_id === viewer.hostId));
  // The page shows a thread's first comment right above its replies, so only
  // a reply to another reply says who it answers.
  const answering = (row: CommentRow): string | null => {
    const answered = row.answers_id && row.answers_id !== row.thread_id ? byId.get(row.answers_id) : undefined;
    return answered ? (isMine(answered) ? "You" : answered.name) : null;
  };
  const reactions = await loadCommentReactions(
    rows.map((row) => row.id),
    { guestId: viewer.guestId, hostId: viewer.hostId },
    blocks,
  );
  // Only the hosts the "Hosted by" line names show as hosts (hostsGuestsSee).
  // A co-host who helps, such as with the games, posts under their own name
  // with no tag. An event from before the line was a list shows every host as one.
  const onLine = event.owner_id ? hostsGuestsSee({ owner_id: event.owner_id, hosts_shown: event.hosts_shown }) : null;
  const shownAsHost = (authorId: string | null) => Boolean(authorId) && (onLine === null || onLine.has(authorId!));
  const comments: (InvitationComment & { created_at: string })[] = rows.map((row) => ({
    id: row.id,
    name: row.name,
    body: row.body,
    created_at: row.created_at,
    fromHost: shownAsHost(row.author_id),
    mine: isMine(row),
    rsvp: shown(row.rsvp_status),
    reactions: reactions?.get(row.id) ?? [],
    threadId: row.thread_id ?? null,
    answering: answering(row),
  }));

  // A suspended account's comments don't show (see "Support actions" in
  // .claude/rules/support-view.md). Replies to them stay, as comments of their own.
  const bySuspended = await commentsBySuspended(rows);
  const shownComments = bySuspended.size > 0 ? comments.filter((c) => !bySuspended.has(c.id)) : comments;

  // A guest whose comment already carries their answer gets no line of their own.
  const tagged = new Set(rows.filter((row) => row.guest_id && row.rsvp_status).map((row) => `${row.guest_id}:${row.rsvp_status}`));
  const guests = (guestRead.data || []) as {
    id: string;
    name: string;
    unnamed: boolean | null;
    household_id: string | null;
    rsvp_status: string;
    responded_at: string;
  }[];
  // Someone added without a name is a "+1" here too, as on the guest list.
  const rsvps: (FeedRsvp & { at: string })[] = answers
    .flatMap((answer) => foldPlusOnes(guests.filter((g) => g.rsvp_status === answer), viewer.guestId))
    .filter(({ guest: g }) => !tagged.has(`${g.id}:${g.rsvp_status}`))
    .map(({ guest: g, plusOnes }) => ({
      name: guestListName({ name: g.name, extra: plusOnes, isYou: false }),
      status: g.rsvp_status as ShownAnswer,
      isYou: g.id === viewer.guestId,
      at: g.responded_at,
    }));

  // A cancelled event's wall stays up to read, but takes no new comments or reactions.
  const canPost = !event.cancelled_at && (Boolean(viewer.guestId) || !viewer.readOnly);

  return {
    comments: showTimes ? shownComments : shownComments.map((c) => ({ ...c, created_at: null })),
    feed: buildFeed(shownComments, rsvps, { showTimes }),
    showTimes,
    canPost,
    canModerate: Boolean(viewer.hostId) && !viewer.readOnly,
    // Whoever can post can react to any comment, once reactions can be saved.
    canReact: canPost && reactions !== null,
    canReply: canPost,
    hostTag: shownAsHost(viewer.hostId),
  };
}

/**
 * Every guest's comments on the event, newest first, for the host's guest
 * list (src/lib/guest-messages.ts). Hosts only. Empty when they couldn't be
 * read.
 */
export async function loadGuestComments(eventId: string): Promise<GuestCommentRow[]> {
  const { data, error } = await supabaseAdmin
    .from("event_comments")
    .select("guest_id, body, rsvp_status, created_at")
    .eq("event_id", eventId)
    .not("guest_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) {
    console.error("[event comments] Failed to load guests' comments:", error);
    return [];
  }
  return (data || []) as GuestCommentRow[];
}

/**
 * Posts the public message a guest wrote with their RSVP to the comments,
 * tagged with their answer. The RSVP is already saved, so a problem here is
 * logged and the RSVP still stands. Counts toward the guest's comments a day.
 */
export async function postRsvpComment(
  event: Pick<EventDetails, "id" | "allow_comments" | "cancelled_at">,
  guest: { id: string; name: string },
  body: string,
  answer: ShownAnswer | null,
): Promise<boolean> {
  if (!event.allow_comments || event.cancelled_at) return false;
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await supabaseAdmin
    .from("event_comments")
    .select("id", { count: "exact", head: true })
    .eq("guest_id", guest.id)
    .gte("created_at", since);
  if ((count ?? 0) >= MAX_COMMENTS_PER_GUEST_PER_DAY) return false;
  const row = { event_id: event.id, guest_id: guest.id, author_id: null, name: guest.name, body };
  let { error } = await supabaseAdmin.from("event_comments").insert({ ...row, rsvp_status: answer });
  // Before the migration runs there's no rsvp_status: post the message without its tag.
  if (error?.code === "42703" || error?.code === "PGRST204") ({ error } = await supabaseAdmin.from("event_comments").insert(row));
  if (error) {
    console.error("[event comments] Failed to post an RSVP's message:", error);
    return false;
  }
  return true;
}
