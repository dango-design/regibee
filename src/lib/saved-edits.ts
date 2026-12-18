// What a page shows between a save and the refreshed data arriving. Each saved
// value stands in for the one the page still has. Once the page's own value
// moves on from that one, it's the newer of the two, and it's used instead.
//
// This file has no imports, so it runs in the tests and could be shared.

export type SavedEdits = Readonly<Record<string, { from: unknown; to: unknown }>>;

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** The edits with a save's changes added. `page` is the row as the page has it now. */
export function addSavedEdits(edits: SavedEdits, page: object, changes: object): SavedEdits {
  const next: Record<string, { from: unknown; to: unknown }> = { ...edits };
  for (const [column, to] of Object.entries(changes)) {
    next[column] = { from: (page as Record<string, unknown>)[column], to };
  }
  return next;
}

/**
 * The edits the page hasn't caught up with. Drop the others, or a value set
 * back later, such as by another host, would still show the edit.
 */
export function pendingEdits(page: object, edits: SavedEdits): SavedEdits {
  const entries = Object.entries(edits);
  const pending = entries.filter(([column, { from }]) => same((page as Record<string, unknown>)[column], from));
  return pending.length === entries.length ? edits : Object.fromEntries(pending);
}

/** The row as it was last saved. */
export function withSavedEdits<T extends object>(page: T, edits: SavedEdits): T {
  const shown = { ...page } as Record<string, unknown>;
  for (const [column, { from, to }] of Object.entries(edits)) {
    if (same(shown[column], from)) shown[column] = to;
  }
  return shown as T;
}
