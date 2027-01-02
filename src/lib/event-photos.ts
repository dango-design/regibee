// The photo album on an event: who can add to it, when guests see it, and its
// limits. See .claude/rules/event-photos.md. No imports, so the phone app can
// share it.

export const EVENT_ALBUMS_BUCKET = "event-albums";

/** Photos one guest can have in an album. Hosts share the album's own limit. */
export const MAX_PHOTOS_PER_GUEST = 30;
/** Photos in one album, everyone's together. */
export const MAX_PHOTOS_PER_EVENT = 500;
/** The longer side of a full photo and of the small one in the grid, in pixels. */
export const PHOTO_SIDE = 1600;
export const SMALL_PHOTO_SIDE = 400;
/** The largest file the server takes. Vercel refuses a request over 4.5 MB. */
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
/** How long a photo's links work, in seconds. Opening the page again makes new ones. */
export const PHOTO_LINK_SECONDS = 4 * 60 * 60;

/** One photo, as a viewer sees it. No guest or account ids. */
export interface AlbumPhoto {
  id: string;
  /** Who added it. */
  name: string;
  width: number;
  height: number;
  /** Links that expire (PHOTO_LINK_SECONDS). */
  url: string;
  smallUrl: string;
  mine: boolean;
}

export interface EventAlbum {
  /** Newest first. */
  photos: AlbumPhoto[];
  canAdd: boolean;
  /** A host who can remove anyone's. */
  canModerate: boolean;
}

/**
 * Whether guests can add photos yet: from the day of the event, in the
 * event's own time zone, or always when it has no date. `today` is the date
 * there (dateIn in src/lib/event-updates.ts). Hosts can add them any time.
 */
export function albumOpenToGuests(eventDate: string | null, today: string): boolean {
  return !eventDate || today >= eventDate;
}

/** Whether a guest sees the album: once they can add to it, or someone already has. */
export function guestSeesAlbum(opts: { open: boolean; photos: number; cancelled: boolean }): boolean {
  return opts.photos > 0 || (opts.open && !opts.cancelled);
}

/** Why someone can't add another photo, or null when they can. `own` is null for a host. */
export function albumFullError(counts: { own: number | null; all: number }): string | null {
  if (counts.own !== null && counts.own >= MAX_PHOTOS_PER_GUEST) {
    return `You can add up to ${MAX_PHOTOS_PER_GUEST} photos.`;
  }
  if (counts.all >= MAX_PHOTOS_PER_EVENT) return "This album is full.";
  return null;
}

export function albumPhotoPaths(eventId: string, photoId: string): { full: string; small: string } {
  return { full: `${eventId}/${photoId}.jpg`, small: `${eventId}/${photoId}-small.jpg` };
}

/** What the page says after some of the photos picked weren't added. */
export function notAddedText(failed: number, picked: number, reason: string): string {
  if (picked === 1) return reason;
  return `${failed} of ${picked} photos weren't added. ${reason}`;
}
