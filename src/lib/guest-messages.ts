// The one message the host's guest list shows for each guest.
// The phone app can share this file, so it has no imports.

/**
 * Where a guest's message came from:
 * - "note": the private note they sent with their RSVP. Only hosts see it.
 * - "rsvp": the public message they posted to the comments with their RSVP.
 * - "comment": a comment they posted on the invitation some other time.
 */
export type GuestMessageSource = "note" | "rsvp" | "comment";

export interface GuestMessage {
  text: string;
  from: GuestMessageSource;
}

/** A guest's comment, as the host's page loader reads it. */
export interface GuestCommentRow {
  guest_id: string | null;
  body: string;
  /** Set when the comment was posted with an RSVP. */
  rsvp_status?: string | null;
  created_at: string;
}

/**
 * Each guest's message, by guest id. The message they left with their RSVP
 * comes first: the private note, then the public message. A guest who left
 * neither gets their newest comment. Guests with nothing are left out.
 */
export function guestMessages(
  guests: { id: string; rsvp_note: string | null }[],
  comments: GuestCommentRow[],
): Map<string, GuestMessage> {
  const newestFirst = [...comments].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const rsvpComment = new Map<string, string>();
  const anyComment = new Map<string, string>();
  for (const comment of newestFirst) {
    const body = comment.body.trim();
    if (!comment.guest_id || !body) continue;
    if (comment.rsvp_status && !rsvpComment.has(comment.guest_id)) rsvpComment.set(comment.guest_id, body);
    if (!anyComment.has(comment.guest_id)) anyComment.set(comment.guest_id, body);
  }

  const messages = new Map<string, GuestMessage>();
  for (const guest of guests) {
    const note = guest.rsvp_note?.trim();
    const rsvp = rsvpComment.get(guest.id);
    const comment = anyComment.get(guest.id);
    if (note) messages.set(guest.id, { text: note, from: "note" });
    else if (rsvp) messages.set(guest.id, { text: rsvp, from: "rsvp" });
    else if (comment) messages.set(guest.id, { text: comment, from: "comment" });
  }
  return messages;
}

/**
 * The message to show for a guest. Pages from older servers, and the demo,
 * have no `message`, so the private note stands in for it.
 */
export function messageOf(guest: { rsvp_note: string | null; message?: GuestMessage | null }): GuestMessage | null {
  if (guest.message) return guest.message;
  const note = guest.rsvp_note?.trim();
  return note ? { text: note, from: "note" } : null;
}

/** What each kind of message is, for its icon's label. */
export const MESSAGE_SOURCE_LABELS: Record<GuestMessageSource, string> = {
  note: "Only the hosts can see this",
  rsvp: "Posted in the comments with their RSVP",
  comment: "Posted in the comments",
};
