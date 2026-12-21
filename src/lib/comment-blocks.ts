// Blocks and an invitation's comments: what someone sees once they, or the
// other person, blocked an account (user_blocks). The server reads the blocks
// and the accounts in src/lib/comment-blocks-server.ts and uses these rules.
// No imports, so the phone app can share it.
//
// The rule:
// - You don't see comments, replies or reactions from someone you blocked.
// - You don't see them from someone who blocked you either, except on an
//   event you host. A host always sees what's posted on their event, so a
//   guest can't block the host to post out of sight.
// - Other people's replies to a hidden comment stay, as comments of their own,
//   the same as when a comment is deleted.
// - Nothing says a comment is hidden, to either person.

export interface UserBlock {
  blocker_id: string;
  blocked_id: string;
}

/**
 * Whether a comment, reply or reaction by the account `writer` is hidden
 * from someone with the accounts `viewer`. A viewer can have two: the one
 * they're signed in with and the one their guest link belongs to. A writer
 * with no account (a guest who never signed up) is never hidden.
 */
export function blockHides(opts: {
  viewer: readonly (string | null | undefined)[];
  writer: string | null | undefined;
  blocks: readonly UserBlock[];
  /** The viewer hosts this event. */
  hostsEvent: boolean;
}): boolean {
  const { writer, blocks, hostsEvent } = opts;
  if (!writer) return false;
  const mine = new Set(opts.viewer.filter((id): id is string => Boolean(id)));
  if (mine.has(writer)) return false;
  return blocks.some(
    (block) =>
      (mine.has(block.blocker_id) && block.blocked_id === writer) ||
      (!hostsEvent && block.blocker_id === writer && mine.has(block.blocked_id)),
  );
}

/**
 * Leaves out the hidden comments. A reply whose thread or answered comment
 * was hidden keeps its place, without the link to it: a reply to a hidden
 * comment shows as a comment of its own, and a reply never says it answers
 * someone hidden.
 */
export function withoutHiddenComments<T extends { id: string; thread_id?: string | null; answers_id?: string | null }>(
  rows: readonly T[],
  hidden: (row: T) => boolean,
): T[] {
  const gone = new Set(rows.filter(hidden).map((row) => row.id));
  if (gone.size === 0) return [...rows];
  return rows
    .filter((row) => !gone.has(row.id))
    .map((row) => {
      const threadGone = Boolean(row.thread_id && gone.has(row.thread_id));
      const answersGone = Boolean(row.answers_id && gone.has(row.answers_id));
      if (!threadGone && !answersGone) return row;
      return {
        ...row,
        thread_id: threadGone ? null : row.thread_id,
        answers_id: answersGone ? null : row.answers_id,
      };
    });
}
