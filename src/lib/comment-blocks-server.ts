// Server-only: reads the blocks and accounts that decide which comments,
// replies and reactions on an invitation someone sees. The rule is in
// src/lib/comment-blocks.ts. Account ids never leave the server.

import { blockHides, type UserBlock } from "@/lib/comment-blocks";
import { accountsByEmail } from "@/lib/guest-follows";
import { supabaseAdmin } from "@/lib/supabase-admin";

/** Who wrote a comment or added a reaction: a guest row, or a host's account. */
export interface CommentWriter {
  guest_id: string | null;
  author_id: string | null;
}

/** A guest row's account: the one it's linked to, or the one with its confirmed address. */
export interface GuestAccountRef {
  email: string | null;
  profile_id: string | null;
}

/** The blocks that touch someone reading the comments, with their accounts. */
export interface ViewerBlocks {
  accounts: string[];
  blocks: UserBlock[];
  hostsEvent: boolean;
}

/** Keeps each `in` filter's URL short. */
const CHUNK = 100;

/** The account behind each of these guest rows, by guest id. Guests with no account aren't in the map. */
export async function guestAccounts(guestIds: string[]): Promise<Map<string, string>> {
  const ids = [...new Set(guestIds)];
  const result = new Map<string, string>();
  if (ids.length === 0) return result;
  const chunks = Array.from({ length: Math.ceil(ids.length / CHUNK) }, (_, i) => ids.slice(i * CHUNK, (i + 1) * CHUNK));
  const reads = await Promise.all(
    chunks.map((chunk) => supabaseAdmin.from("event_guests").select("id, email, profile_id").in("id", chunk)),
  );
  const rows = reads.flatMap(({ data, error }) => {
    if (error) throw error;
    return (data || []) as ({ id: string } & GuestAccountRef)[];
  });
  const byEmail = await accountsByEmail([
    ...new Set(rows.filter((r) => !r.profile_id && r.email).map((r) => r.email!.trim().toLowerCase())),
  ]);
  for (const r of rows) {
    const account = r.profile_id ?? (r.email ? byEmail.get(r.email.trim().toLowerCase()) : undefined);
    if (account) result.set(r.id, account);
  }
  return result;
}

/**
 * The blocks touching someone reading an invitation's comments. Their
 * accounts are the one they're signed in with, if any, and the one their
 * guest link belongs to. Throws when the blocks can't be read, so the caller
 * shows nothing rather than something that should be hidden.
 */
export async function loadViewerBlocks(viewer: {
  accountId?: string | null;
  guest?: GuestAccountRef | null;
  hostsEvent: boolean;
}): Promise<ViewerBlocks> {
  const accounts = new Set<string>();
  if (viewer.accountId) accounts.add(viewer.accountId);
  if (viewer.guest?.profile_id) accounts.add(viewer.guest.profile_id);
  else if (viewer.guest?.email) {
    const address = viewer.guest.email.trim().toLowerCase();
    const account = (await accountsByEmail([address])).get(address);
    if (account) accounts.add(account);
  }
  const ids = [...accounts];
  if (ids.length === 0) return { accounts: [], blocks: [], hostsEvent: viewer.hostsEvent };
  const list = ids.join(",");
  const { data, error } = await supabaseAdmin
    .from("user_blocks")
    .select("blocker_id, blocked_id")
    .or(`blocker_id.in.(${list}),blocked_id.in.(${list})`);
  if (error) throw error;
  return { accounts: ids, blocks: (data || []) as UserBlock[], hostsEvent: viewer.hostsEvent };
}

/**
 * Which of these writers the viewer doesn't see. Reads the guests' accounts
 * only when the viewer has a block at all, which is rare.
 */
export async function hiddenWriters(
  viewer: ViewerBlocks,
  writers: CommentWriter[],
): Promise<(writer: CommentWriter) => boolean> {
  if (viewer.blocks.length === 0) return () => false;
  const accounts = await guestAccounts(writers.flatMap((w) => (w.guest_id ? [w.guest_id] : [])));
  return (writer) =>
    blockHides({
      viewer: viewer.accounts,
      writer: writer.author_id ?? (writer.guest_id ? accounts.get(writer.guest_id) : null),
      blocks: viewer.blocks,
      hostsEvent: viewer.hostsEvent,
    });
}
