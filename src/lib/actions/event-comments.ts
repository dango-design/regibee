"use server";

import { blockedWordsError } from "@/lib/content-filter";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { findEventBySlug } from "@/lib/event-links";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { eventHostIds, getEventForGuestManager } from "@/lib/events-server";
import { getSessionUser } from "@/lib/viewer";
import { track } from "@/lib/analytics-server";
import { tellAboutReply } from "@/lib/comment-replies-server";
import { commentPush } from "@/lib/push";
import { sendPush } from "@/lib/push-server";
import { loadCommentReactions } from "@/lib/event-comments-server";
import { blockHides } from "@/lib/comment-blocks";
import { guestAccounts, hiddenWriters, loadViewerBlocks, type ViewerBlocks } from "@/lib/comment-blocks-server";
import {
  MAX_COMMENTS_PER_GUEST_PER_DAY,
  cleanComment,
  isCommentReaction,
  type CommentReaction,
} from "@/lib/event-guest-list";
import type { EventDetails } from "@/lib/events";

// The comment wall on an invitation (src/lib/event-guest-list.ts). A guest
// posts from their own link, found by its token, so it needs no account. A
// host posts from their account. Hosts can delete any comment, and anyone can
// delete their own. Anyone who can post can react to any comment, their own
// included, with an emoji, and reply to it. A guest's comment sends the hosts
// a push on phones with notifications on. A reply also tells whoever wrote the
// comment it answers (src/lib/comment-replies-server.ts). A reaction tells
// nobody. Nobody can reply or react to a comment a block hides from them, and
// nobody hears about a comment or reply a block hides from them
// (src/lib/comment-blocks.ts). Each gets the same answer as a comment that's
// gone, so a block never shows.

const COMMENT_ID = /^[0-9a-f-]{36}$/i;

type Result<T = object> = ({ error: null } & T) | { error: string };

export interface EventCommentInput {
  slug: string;
  /** The guest's own token, from their invitation link. Leave it out to post as a host. */
  token?: string | null;
}

type Poster =
  | {
      kind: "guest";
      event: EventDetails;
      guestId: string;
      accountId: string | null;
      email: string | null;
      name: string;
    }
  | { kind: "host"; event: EventDetails; userId: string; name: string };

/** Who's posting: the guest with this token, or a signed-in host. */
async function findPoster(input: EventCommentInput): Promise<Poster | { error: string }> {
  const event = await findEventBySlug(input.slug);
  if (!event) return { error: "This event wasn't found." };
  if (!event.allow_comments) return { error: "The host turned comments off." };

  if (input.token) {
    const { data: guest } = await supabaseAdmin
      .from("event_guests")
      .select("id, name, email, rsvp_status, profile_id")
      .eq("event_id", event.id)
      .eq("token", input.token)
      .maybeSingle();
    if (!guest) return { error: "This link no longer works. Ask the host for a new one." };
    // Someone who asked to join posts once a host lets them in.
    if (guest.rsvp_status === "requested" || guest.rsvp_status === "declined") {
      return { error: "You can post once the host approves your request." };
    }
    return {
      kind: "guest",
      event,
      guestId: guest.id as string,
      accountId: (guest.profile_id as string | null) ?? null,
      email: (guest.email as string | null) ?? null,
      name: guest.name as string,
    };
  }

  const user = await getSessionUser();
  if (!user || !(await getEventForGuestManager(event.id, user.id))) {
    return { error: "Open the link in your invitation to post." };
  }
  const { data: profile } = await supabaseAdmin.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const name = (profile?.full_name as string | null)?.trim() || event.hosted_by || "Host";
  return { kind: "host", event, userId: user.id, name: name.slice(0, 100) };
}

/**
 * The blocks touching whoever's posting or reacting: a guest's link account
 * and the account they're signed in with, or a host's account.
 */
async function posterBlocks(poster: Poster): Promise<ViewerBlocks> {
  if (poster.kind === "host") return loadViewerBlocks({ accountId: poster.userId, hostsEvent: true });
  const user = await getSessionUser();
  return loadViewerBlocks({
    accountId: user?.id ?? null,
    guest: { email: poster.email, profile_id: poster.accountId },
    hostsEvent: false,
  });
}

function revalidate(event: Pick<EventDetails, "id" | "slug">) {
  revalidatePath(`/e/${event.slug}`);
  revalidatePath(`/dashboard/events/${event.id}`);
}

/** The comment a reply is to. */
interface AnsweredComment {
  id: string;
  guest_id: string | null;
  author_id: string | null;
  thread_id: string | null;
}

/** Posts a comment, or with `replyTo`, a reply to that comment. */
export async function postEventComment(
  input: EventCommentInput & { body: string; replyTo?: string | null },
): Promise<Result<{ id: string }>> {
  const cleaned = cleanComment(input.body);
  if ("error" in cleaned) return { error: cleaned.error };
  const refused = blockedWordsError([cleaned.body]);
  if (refused) return { error: refused };
  const poster = await findPoster(input);
  if ("error" in poster) return { error: poster.error };
  if (poster.event.cancelled_at) return { error: "This event is cancelled." };

  let answered: AnsweredComment | null = null;
  if (input.replyTo) {
    const gone = { error: "That comment isn't here anymore." };
    if (typeof input.replyTo !== "string" || !COMMENT_ID.test(input.replyTo)) return gone;
    const { data } = await supabaseAdmin
      .from("event_comments")
      .select("id, guest_id, author_id, thread_id")
      .eq("id", input.replyTo)
      .eq("event_id", poster.event.id)
      .maybeSingle();
    if (!data) return gone;
    answered = data as AnsweredComment;
  }
  // Adding to your own comment tells nobody.
  const ownComment =
    answered !== null &&
    (poster.kind === "guest" ? answered.guest_id === poster.guestId : answered.author_id === poster.userId);

  // Blocks: a comment hidden from the poster can't be replied to, and nobody
  // hears about a comment or reply hidden from them.
  let blocks: ViewerBlocks;
  try {
    blocks = await posterBlocks(poster);
  } catch (err) {
    console.error("[event comments] Failed to load blocks:", err);
    return { error: "Your comment wasn't posted. Try again." };
  }
  // The account the new comment counts as written by, and the one it answers.
  let writerAccount: string | null = poster.kind === "host" ? poster.userId : null;
  let answeredAccount: string | null = answered?.author_id ?? null;
  if (blocks.blocks.length > 0) {
    try {
      const accounts = await guestAccounts(
        [poster.kind === "guest" ? poster.guestId : null, answered?.guest_id ?? null].filter((id): id is string => Boolean(id)),
      );
      if (poster.kind === "guest") writerAccount = accounts.get(poster.guestId) ?? null;
      if (answered?.guest_id) answeredAccount = accounts.get(answered.guest_id) ?? null;
    } catch (err) {
      console.error("[event comments] Failed to read who wrote a comment:", err);
      return { error: "Your comment wasn't posted. Try again." };
    }
    const hidden =
      answered !== null &&
      blockHides({ viewer: blocks.accounts, writer: answeredAccount, blocks: blocks.blocks, hostsEvent: blocks.hostsEvent });
    if (hidden) return { error: "That comment isn't here anymore." };
  }
  /** Whether someone with this account, and a host or not, sees what the poster writes. */
  const sees = (account: string | null, isHost: boolean) =>
    !blockHides({ viewer: [account], writer: writerAccount, blocks: blocks.blocks, hostsEvent: isHost });
  // A host can see a reply to a guest who blocked them, and that guest isn't told.
  const answeredSees = answered === null || sees(answeredAccount, Boolean(answered.author_id));

  // A guest can post a few times a day, so nobody floods the wall.
  if (poster.kind === "guest") {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count } = await supabaseAdmin
      .from("event_comments")
      .select("id", { count: "exact", head: true })
      .eq("guest_id", poster.guestId)
      .gte("created_at", since);
    if ((count ?? 0) >= MAX_COMMENTS_PER_GUEST_PER_DAY) {
      return { error: "You've posted a lot today. Try again tomorrow." };
    }
  }

  const { data, error } = await supabaseAdmin
    .from("event_comments")
    .insert({
      event_id: poster.event.id,
      guest_id: poster.kind === "guest" ? poster.guestId : null,
      author_id: poster.kind === "host" ? poster.userId : null,
      name: poster.name,
      body: cleaned.body,
      ...(answered
        ? {
            // A reply to a reply joins the same thread.
            thread_id: answered.thread_id ?? answered.id,
            answers_id: answered.id,
            reply_notice: (answered.guest_id || answered.author_id) && !ownComment && answeredSees ? "waiting" : null,
          }
        : {}),
    })
    .select("id")
    .single();
  if (error || !data) {
    console.error("[event comments] Failed to post:", error);
    return { error: "Your comment wasn't posted. Try again." };
  }
  track(
    "event_comment_posted",
    poster.kind === "host" ? { userId: poster.userId } : { guest: true },
    { from_host: poster.kind === "host", is_reply: answered !== null },
  );
  const replyTo = ownComment || !answeredSees ? null : answered;
  if (replyTo || poster.kind === "guest") {
    after(async () => {
      const told = replyTo
        ? await tellAboutReply({
            event: poster.event,
            reply: { id: data.id as string, name: poster.name, body: cleaned.body },
            answered: replyTo,
          })
        : [];
      if (poster.kind !== "guest") return;
      // A host who's on the guest list too doesn't hear about their own
      // comment, and one who was replied to has heard.
      // Nor does a host who blocked the guest.
      const hostIds = (await eventHostIds(poster.event)).filter(
        (id) => id !== poster.accountId && !told.includes(id) && sees(id, true),
      );
      await sendPush(hostIds, commentPush(poster.event, poster.name, cleaned.body), "comment");
    });
  }
  revalidate(poster.event);
  return { error: null, id: data.id as string };
}

/**
 * Deletes a comment: the guest's or host's own, or any comment for a host.
 * Other people's replies to it stay, as comments of their own.
 */
export async function deleteEventComment(input: EventCommentInput & { commentId: string }): Promise<Result> {
  if (typeof input.commentId !== "string" || !COMMENT_ID.test(input.commentId)) {
    return { error: "That comment wasn't found." };
  }
  const event = await findEventBySlug(input.slug);
  if (!event) return { error: "This event wasn't found." };
  const { data: comment } = await supabaseAdmin
    .from("event_comments")
    .select("id, guest_id, author_id")
    .eq("id", input.commentId)
    .eq("event_id", event.id)
    .maybeSingle();
  if (!comment) return { error: "That comment wasn't found." };

  // A host can delete any comment on their event, from the invitation or
  // their own page, even with comments turned off since.
  const user = await getSessionUser();
  const isHost = Boolean(user && (await getEventForGuestManager(event.id, user.id)));
  let allowed = isHost;
  if (!allowed && input.token) {
    const { data: guest } = await supabaseAdmin
      .from("event_guests")
      .select("id")
      .eq("event_id", event.id)
      .eq("token", input.token)
      .maybeSingle();
    allowed = Boolean(guest && comment.guest_id === guest.id);
  }
  if (!allowed) return { error: "You can only delete your own comments." };

  const { error } = await supabaseAdmin.from("event_comments").delete().eq("id", comment.id);
  if (error) return { error: "The comment wasn't deleted. Try again." };
  revalidate(event);
  return { error: null };
}

/**
 * Adds the viewer's emoji to a comment, their own included, or takes it away if
 * they'd already added it. Anyone who can post can react: a guest on their
 * own link, or a host who manages the guests. Hands back the comment's reactions as
 * the viewer now sees them.
 */
export async function toggleCommentReaction(
  input: EventCommentInput & { commentId: string; emoji: string },
): Promise<Result<{ reactions: CommentReaction[] }>> {
  if (typeof input.commentId !== "string" || !COMMENT_ID.test(input.commentId)) {
    return { error: "That comment wasn't found." };
  }
  if (!isCommentReaction(input.emoji)) return { error: "Pick one of the emoji shown." };
  const poster = await findPoster(input);
  if ("error" in poster) return { error: poster.error };
  if (poster.event.cancelled_at) return { error: "This event is cancelled." };

  const { data: comment } = await supabaseAdmin
    .from("event_comments")
    .select("id, guest_id, author_id")
    .eq("id", input.commentId)
    .eq("event_id", poster.event.id)
    .maybeSingle();
  if (!comment) return { error: "That comment wasn't found." };
  // A comment a block hides from the poster can't be reacted to.
  let blocks: ViewerBlocks;
  try {
    blocks = await posterBlocks(poster);
    if ((await hiddenWriters(blocks, [comment]))(comment)) return { error: "That comment wasn't found." };
  } catch (err) {
    console.error("[event comments] Failed to load blocks:", err);
    return { error: "Your reaction wasn't saved. Try again." };
  }

  const who =
    poster.kind === "guest"
      ? { column: "guest_id", id: poster.guestId }
      : { column: "author_id", id: poster.userId };
  const { data: existing, error: readError } = await supabaseAdmin
    .from("event_comment_reactions")
    .select("id")
    .eq("comment_id", comment.id)
    .eq(who.column, who.id)
    .eq("emoji", input.emoji)
    .maybeSingle();
  if (readError) {
    console.error("[event comments] Failed to read a reaction:", readError);
    return { error: "Your reaction wasn't saved. Try again." };
  }

  if (existing) {
    const { error } = await supabaseAdmin.from("event_comment_reactions").delete().eq("id", existing.id);
    if (error) {
      console.error("[event comments] Failed to remove a reaction:", error);
      return { error: "Your reaction wasn't removed. Try again." };
    }
  } else {
    const { error } = await supabaseAdmin.from("event_comment_reactions").insert({
      comment_id: comment.id,
      guest_id: poster.kind === "guest" ? poster.guestId : null,
      author_id: poster.kind === "host" ? poster.userId : null,
      name: poster.name,
      emoji: input.emoji,
    });
    // 23505: a second tap that raced the first already added it.
    if (error && error.code !== "23505") {
      console.error("[event comments] Failed to add a reaction:", error);
      return { error: "Your reaction wasn't saved. Try again." };
    }
  }

  const viewer =
    poster.kind === "guest" ? { guestId: poster.guestId, hostId: null } : { guestId: null, hostId: poster.userId };
  const reactions = await loadCommentReactions([comment.id], viewer, blocks);
  revalidate(poster.event);
  return { error: null, reactions: reactions?.get(comment.id) ?? [] };
}
