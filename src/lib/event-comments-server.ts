// Reading an invitation's comments, on the server only. The rules for who
// sees them are in src/lib/event-guest-list.ts, and posting and deleting are
// in src/lib/actions/event-comments.ts.

import { supabaseAdmin } from "@/lib/supabase-admin";
import { COMMENTS_SHOWN, type InvitationComment, type InvitationComments } from "@/lib/event-guest-list";
import type { EventDetails } from "@/lib/events";

interface CommentRow {
  id: string;
  guest_id: string | null;
  author_id: string | null;
  name: string;
  body: string;
  created_at: string;
}

/**
 * The comment wall for the invitation, as this viewer sees it, or null when
 * the host turned comments off or the viewer is neither a guest on their own
 * link nor a host. Newest first. No guest or account ids leave the server.
 */
export async function loadInvitationComments(
  event: Pick<EventDetails, "id" | "allow_comments" | "cancelled_at">,
  /**
   * readOnly: the host can only view (src/lib/event-host-roles.ts). They
   * read the wall but can't delete, and post only as a guest on their own link.
   */
  viewer: { guestId: string | null; hostId: string | null; readOnly?: boolean },
): Promise<InvitationComments | null> {
  if (!event.allow_comments) return null;
  if (!viewer.guestId && !viewer.hostId) return null;
  const { data, error } = await supabaseAdmin
    .from("event_comments")
    .select("id, guest_id, author_id, name, body, created_at")
    .eq("event_id", event.id)
    .order("created_at", { ascending: false })
    .limit(COMMENTS_SHOWN);
  if (error) {
    console.error("[event comments] Failed to load comments:", error);
    return null;
  }
  const comments: InvitationComment[] = ((data || []) as CommentRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    body: row.body,
    created_at: row.created_at,
    fromHost: Boolean(row.author_id),
    mine: Boolean(
      (viewer.guestId && row.guest_id === viewer.guestId) || (viewer.hostId && row.author_id === viewer.hostId),
    ),
  }));
  return {
    comments,
    // A cancelled event's wall stays up to read, but takes no new comments.
    canPost: !event.cancelled_at && (Boolean(viewer.guestId) || !viewer.readOnly),
    canModerate: Boolean(viewer.hostId) && !viewer.readOnly,
  };
}
