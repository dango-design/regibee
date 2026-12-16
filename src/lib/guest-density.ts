// How tightly the host's guest list is laid out. Compact gives each guest one
// short line, so a host can scroll a long list quickly. The choice is kept in
// the browser (src/components/use-compact-guests.ts) or on the phone
// (mobile/src/lib/compact-guests.ts), not in the account, and covers every
// event opened there.
//
// No imports, so the phone app can share it.

/** The key the choice is saved under. The value is "1" for compact, and nothing is saved for the usual rows. */
export const COMPACT_GUESTS_KEY = "regibee_compact_guests";

/** Reads a saved value. Anything but "1" means the usual rows. */
export function parseCompactGuests(value: string | null | undefined): boolean {
  return value === "1";
}

/**
 * What a compact row has room for: the first of several things, and how many
 * more there are. The rest goes in a tooltip on the website.
 */
export function firstAndMore<T>(items: T[]): { first: T | null; more: number } {
  return { first: items[0] ?? null, more: Math.max(items.length - 1, 0) };
}
