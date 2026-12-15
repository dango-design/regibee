// The words about a list kept in sync with Elfster, for its manage page on
// the website (src/components/elfster-sync.tsx) and in the phone app
// (mobile/src/components/elfster-sync-row.tsx). The phone app shares this
// file, so it only imports others it shares.

/** The question before the sync stops, and its buttons. */
export const STOP_ELFSTER_SYNC = {
  button: "Stop syncing",
  title: "Stop syncing with Elfster?",
  description: "Your guests could then choose gifts already bought on Elfster.",
  confirm: "Stop syncing",
  cancel: "Keep syncing",
} as const;

/** "Just now" and "Yesterday" in the middle of a sentence. A date such as "Nov 2" stays as it is. */
function inSentence(ago: string): string {
  return ago === "Just now" || ago === "Yesterday" ? ago.toLowerCase() : ago;
}

/**
 * The line that says when the list last synced. `ago` is that time in words
 * (timeAgo in src/lib/home-feed.ts).
 */
export function elfsterSyncLine(wishlists: number, ago: string): string {
  return `Syncs with ${wishlists === 1 ? "Elfster" : `${wishlists} Elfster wishlists`} · Last synced ${inSentence(ago)}`;
}
