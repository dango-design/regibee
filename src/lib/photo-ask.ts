// The one line that asks someone without a profile photo to add one, right
// after something that shows their face to another person: following someone,
// letting someone follow them, or inviting someone.
//
// The server decides whether to ask (photoAskFor in
// src/lib/photo-ask-server.ts) and sends `photoAsk` with the action's result.
// The page or screen then shows the line where the person just tapped. Only
// one shows at a time, so following three people in a row doesn't leave three.
//
// The phone app shares this file, so it has no imports.

/** Sent with an action's result when the person has no photo and never said "Not now". */
export interface PhotoAsk {
  /** The account's own public id, which names its photo folder. */
  publicId: string;
}

/** What the line says. With a name, for one person who's about to see who asked. */
export function photoAskText(name?: string | null): string {
  // "can see" fits a couple's name as well as one person's.
  return `Add a photo so ${name || "they"} can see it's you.`;
}

export interface ShownPhotoAsk {
  /** Which place on the page shows it. */
  spot: string;
  publicId: string;
  text: string;
}

let shown: ShownPhotoAsk | null = null;
const listeners = new Set<() => void>();

function set(next: ShownPhotoAsk | null) {
  if (next === shown) return;
  shown = next;
  for (const listener of listeners) listener();
}

export function subscribePhotoAsk(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function shownPhotoAsk(): ShownPhotoAsk | null {
  return shown;
}

/**
 * Shows the line in `spot` when the action's result asks for it, instead of
 * wherever it showed before. Does nothing with any other result, so callers
 * can pass every result through.
 */
export function offerPhotoAsk(spot: string, result: unknown, name?: string | null) {
  const ask = result && typeof result === "object" ? (result as { photoAsk?: PhotoAsk | null }).photoAsk : null;
  if (!ask?.publicId) return;
  set({ spot, publicId: ask.publicId, text: photoAskText(name) });
}

/** Takes the line away. With a spot, only if that's where it is. */
export function hidePhotoAsk(spot?: string) {
  if (spot === undefined || shown?.spot === spot) set(null);
}
