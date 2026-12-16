"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { findEventBySlug } from "@/lib/event-links";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { eventHostIds, getEventForGuestManager } from "@/lib/events-server";
import { getSessionUser } from "@/lib/viewer";
import { track } from "@/lib/analytics-server";
import { commentPush } from "@/lib/push";
import { sendPush } from "@/lib/push-server";
import { loadCommentReactions } from "@/lib/event-comments-server";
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
// included, with an emoji. A guest's comment sends the hosts a push on phones
// with notifications on. Nobody is emailed about a comment, and a reaction
// tells nobody.

type Result<T = object> = ({ error: null } & T) | { error: string };

export interface EventCommentInput {
  slug: string;
  /** The guest's own token, from their invitation link. Leave it out to post as a host. */
  token?: string | null;
}

type Poster =
  | { kind: "guest"; event: EventDetails; guestId: string; accountId: string | null; name: string }
  | { kind: "host"; event: EventDetails; userId: string; name: string };

/** Who's posting: the guest with this token, or a signed-in host. */
async function findPoster(input: EventCommentInput): Promise<Poster | { error: string }> {
  const event = await findEventBySlug(input.slug);
  if (!event) return { error: "This event wasn't found." };
  if (!event.allow_comments) return { error: "The host turned comments off." };

  if (input.token) {
    const { data: guest } = await supabaseAdmin
      .from("event_guests")
      .select("id, name, rsvp_status, profile_id")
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

function revalidate(event: Pick<EventDetails, "id" | "slug">) {
  revalidatePath(`/e/${event.slug}`);
  revalidatePath(`/dashboard/events/${event.id}`);
}

export async function postEventComment(input: EventCommentInput & { body: string }): Promise<Result<{ id: string }>> {
  const cleaned = cleanComment(input.body);
  if ("error" in cleaned) return { error: cleaned.error };
  const poster = await findPoster(input);
  if ("error" in poster) return { error: poster.error };
  if (poster.event.cancelled_at) return { error: "This event is cancelled." };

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
    { from_host: poster.kind === "host" },
  );
  if (poster.kind === "guest") {
    after(async () => {
      // A host who's on the guest list too doesn't hear about their own comment.
      const hostIds = (await eventHostIds(poster.event)).filter((id) => id !== poster.accountId);
      await sendPush(hostIds, commentPush(poster.event, poster.name, cleaned.body), "comment");
    });
  }
  revalidate(poster.event);
  return { error: null, id: data.id as string };
}

/** Deletes a comment: the guest's or host's own, or any comment for a host. */
export async function deleteEventComment(input: EventCommentInput & { commentId: string }): Promise<Result> {
  if (typeof input.commentId !== "string" || !/^[0-9a-f-]{36}$/i.test(input.commentId)) {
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

const COMMENT_ID = /^[0-9a-f-]{36}$/i;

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
  const reactions = await loadCommentReactions([comment.id], viewer);
  revalidate(poster.event);
  return { error: null, reactions: reactions?.get(comment.id) ?? [] };
}
