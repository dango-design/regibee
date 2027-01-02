// Server-only: reads, adds and removes the photos in an event's album
// (src/lib/event-photos.ts). The bucket is private and has no access rules, so
// everything goes through here with the service role, filtered by the event.

import { findEventBySlug } from "@/lib/event-links";
import { getEventForGuestManager } from "@/lib/events-server";
import { dateIn } from "@/lib/event-updates";
import type { EventDetails } from "@/lib/events";
import { hiddenWriters, loadViewerBlocks, type GuestAccountRef } from "@/lib/comment-blocks-server";
import { PHOTO_REFUSED_MESSAGE } from "@/lib/photo-filter";
import { photoBytesRefused } from "@/lib/photo-filter-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { commentsBySuspended, isSuspended } from "@/lib/suspensions-server";
import { getSessionUser } from "@/lib/viewer";
import {
  EVENT_ALBUMS_BUCKET,
  MAX_PHOTOS_PER_EVENT,
  PHOTO_LINK_SECONDS,
  PHOTO_SIDE,
  SMALL_PHOTO_SIDE,
  albumFullError,
  albumOpenToGuests,
  albumPhotoPaths,
  guestSeesAlbum,
  type AlbumPhoto,
  type EventAlbum,
} from "@/lib/event-photos";

const PHOTO_ID = /^[0-9a-f-]{36}$/i;
const COLUMNS = "id, guest_id, author_id, name, width, height";

interface PhotoRow {
  id: string;
  guest_id: string | null;
  author_id: string | null;
  name: string;
  width: number;
  height: number;
}

const albums = () => supabaseAdmin.storage.from(EVENT_ALBUMS_BUCKET);

/** Each photo with links that expire. One whose files are missing is left out. */
async function withLinks(eventId: string, rows: PhotoRow[], isMine: (row: PhotoRow) => boolean): Promise<AlbumPhoto[]> {
  if (rows.length === 0) return [];
  const paths = rows.map((row) => albumPhotoPaths(eventId, row.id));
  const sign = async (list: string[]) => {
    const { data, error } = await albums().createSignedUrls(list, PHOTO_LINK_SECONDS);
    if (error) throw error;
    return new Map((data ?? []).map((file) => [file.path, file.error ? null : file.signedUrl]));
  };
  const [full, small] = await Promise.all([sign(paths.map((p) => p.full)), sign(paths.map((p) => p.small))]);
  return rows.flatMap((row, i) => {
    const url = full.get(paths[i].full);
    const smallUrl = small.get(paths[i].small);
    if (!url || !smallUrl) return [];
    return [{ id: row.id, name: row.name, width: row.width, height: row.height, url, smallUrl, mine: isMine(row) }];
  });
}

/**
 * The album as this viewer sees it, or null when the host turned it off, the
 * viewer is neither a guest on their own link nor a host, or a guest is early
 * and it's empty. Photos from someone either side blocked don't show, by the
 * same rule as comments (src/lib/comment-blocks.ts), nor do a suspended
 * account's.
 */
export async function loadEventAlbum(
  event: Pick<EventDetails, "id" | "allow_photos" | "event_date" | "time_zone" | "cancelled_at">,
  viewer: {
    guestId: string | null;
    hostId: string | null;
    /** The host can't manage guests, so they only look. */
    readOnly?: boolean;
    /** The account the viewer is signed in with. */
    accountId?: string | null;
    guest?: GuestAccountRef | null;
  },
): Promise<EventAlbum | null> {
  if (!event.allow_photos) return null;
  if (!viewer.guestId && !viewer.hostId) return null;
  try {
    const [read, blocks] = await Promise.all([
      supabaseAdmin
        .from("event_photos")
        .select(COLUMNS)
        .eq("event_id", event.id)
        .order("created_at", { ascending: false })
        .limit(MAX_PHOTOS_PER_EVENT),
      loadViewerBlocks({
        accountId: viewer.hostId ?? viewer.accountId ?? null,
        guest: viewer.guestId ? (viewer.guest ?? null) : null,
        hostsEvent: Boolean(viewer.hostId),
      }),
    ]);
    if (read.error) throw read.error;
    const all = (read.data ?? []) as PhotoRow[];
    const [hidden, bySuspended] = await Promise.all([hiddenWriters(blocks, all), commentsBySuspended(all)]);
    const rows = all.filter((row) => !hidden(row) && !bySuspended.has(row.id));

    const cancelled = Boolean(event.cancelled_at);
    const open = albumOpenToGuests(event.event_date, dateIn(event.time_zone));
    if (!viewer.hostId && !guestSeesAlbum({ open, photos: rows.length, cancelled })) return null;
    const moderates = Boolean(viewer.hostId) && !viewer.readOnly;
    return {
      photos: await withLinks(
        event.id,
        rows,
        (row) =>
          Boolean((viewer.guestId && row.guest_id === viewer.guestId) || (viewer.hostId && row.author_id === viewer.hostId)),
      ),
      canAdd: !cancelled && (moderates || (Boolean(viewer.guestId) && open)),
      canModerate: moderates,
    };
  } catch (err) {
    // Without the blocks nobody can be ruled out, so show nothing.
    console.error("[event photos] Failed to load an album:", err);
    return null;
  }
}

/** The guest on this link, unless they're still asking to join. */
async function guestOnLink(eventId: string, token: string) {
  const { data } = await supabaseAdmin
    .from("event_guests")
    .select("id, name, rsvp_status")
    .eq("event_id", eventId)
    .eq("token", token)
    .maybeSingle();
  if (!data || data.rsvp_status === "requested" || data.rsvp_status === "declined") return null;
  return { id: data.id as string, name: data.name as string };
}

type Adder = { guestId: string; name: string } | { hostId: string; name: string };

/** Who's adding: a host, or the guest with this token once the album is open to guests. */
async function findAdder(event: EventDetails, token: string | null): Promise<Adder | { error: string }> {
  const user = await getSessionUser();
  const isHost = Boolean(user && (await getEventForGuestManager(event.id, user.id)));
  const guest = token ? await guestOnLink(event.id, token) : null;
  if (guest) {
    if (!isHost) {
      if (await isSuspended(event.owner_id)) return { error: "This event wasn't found." };
      if (!albumOpenToGuests(event.event_date, dateIn(event.time_zone))) {
        return { error: "You can add photos from the day of the event." };
      }
    }
    return { guestId: guest.id, name: guest.name };
  }
  if (!isHost || !user) return { error: "Open the link in your invitation to add photos." };
  const { data: profile } = await supabaseAdmin.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const name = (profile?.full_name as string | null)?.trim() || event.hosted_by || "Host";
  return { hostId: user.id, name: name.slice(0, 100) };
}

/**
 * The photo as it's kept: turned the right way up, shrunk, and saved again as
 * JPEG, which leaves out everything else in the file, such as where it was
 * taken. Null when it isn't a photo this can read.
 */
async function preparePhoto(bytes: Uint8Array) {
  const sharp = (await import("sharp")).default;
  const open = () => sharp(bytes, { limitInputPixels: 50_000_000 });
  try {
    const { format } = await open().metadata();
    if (!["jpeg", "png", "webp"].includes(format ?? "")) return null;
    const shrink = (side: number, quality: number) =>
      open()
        .rotate()
        .flatten({ background: "#ffffff" })
        .resize(side, side, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality })
        .toBuffer({ resolveWithObject: true });
    const [full, small] = await Promise.all([shrink(PHOTO_SIDE, 82), shrink(SMALL_PHOTO_SIDE, 75)]);
    return { full: full.data, small: small.data, width: full.info.width, height: full.info.height };
  } catch {
    return null;
  }
}

export type AddPhotoResult =
  | { error: null; photo: AlbumPhoto }
  /** `stop` means the next photo would be refused too. */
  | { error: string; stop?: boolean };

const NOT_ADDED = "The photo wasn't added. Try again.";

export async function addEventPhoto(input: { slug: string; token: string | null; bytes: Uint8Array }): Promise<AddPhotoResult> {
  const event = await findEventBySlug(input.slug);
  if (!event) return { error: "This event wasn't found.", stop: true };
  if (!event.allow_photos) return { error: "The host turned photos off.", stop: true };
  if (event.cancelled_at) return { error: "This event is cancelled.", stop: true };
  const adder = await findAdder(event, input.token);
  if ("error" in adder) return { error: adder.error, stop: true };

  const count = () => supabaseAdmin.from("event_photos").select("id", { count: "exact", head: true }).eq("event_id", event.id);
  const [all, own] = await Promise.all([count(), "guestId" in adder ? count().eq("guest_id", adder.guestId) : null]);
  if (all.error || own?.error) {
    console.error("[event photos] Failed to count an album:", all.error ?? own?.error);
    return { error: NOT_ADDED };
  }
  const full = albumFullError({ all: all.count ?? 0, own: own ? (own.count ?? 0) : null });
  if (full) return { error: full, stop: true };

  const prepared = await preparePhoto(input.bytes);
  if (!prepared) return { error: "That file isn't a photo Regibee can read." };
  // Checked before it's stored, so a refused photo is never kept.
  if (await photoBytesRefused(prepared.full)) return { error: PHOTO_REFUSED_MESSAGE };

  const id = crypto.randomUUID();
  const paths = albumPhotoPaths(event.id, id);
  const options = { contentType: "image/jpeg", cacheControl: "31536000" };
  const uploads = await Promise.all([
    albums().upload(paths.full, prepared.full, options),
    albums().upload(paths.small, prepared.small, options),
  ]);
  const uploadError = uploads.find((u) => u.error)?.error;
  const row: PhotoRow = {
    id,
    guest_id: "guestId" in adder ? adder.guestId : null,
    author_id: "hostId" in adder ? adder.hostId : null,
    name: adder.name,
    width: prepared.width,
    height: prepared.height,
  };
  const saveError = uploadError ?? (await supabaseAdmin.from("event_photos").insert({ ...row, event_id: event.id })).error;
  if (saveError) {
    console.error("[event photos] Failed to add a photo:", saveError);
    await removeFiles([paths.full, paths.small]);
    return { error: NOT_ADDED };
  }
  const [photo] = await withLinks(event.id, [row], () => true).catch(() => []);
  return photo ? { error: null, photo } : { error: "The photo was added. Reload the page to see it." };
}

async function removeFiles(paths: string[]) {
  const { error } = await albums().remove(paths);
  if (error) console.error("[event photos] Failed to delete files:", error);
}

/** Removes a photo: the viewer's own, or anyone's for a host who can manage guests. */
export async function removePhoto(input: { slug: string; token: string | null; photoId: string }): Promise<
  { error: null; event: EventDetails } | { error: string }
> {
  const gone = { error: "That photo isn't here anymore." };
  if (typeof input.photoId !== "string" || !PHOTO_ID.test(input.photoId)) return gone;
  const event = await findEventBySlug(input.slug);
  if (!event) return { error: "This event wasn't found." };
  const { data: photo } = await supabaseAdmin
    .from("event_photos")
    .select("id, guest_id")
    .eq("id", input.photoId)
    .eq("event_id", event.id)
    .maybeSingle();
  if (!photo) return gone;

  const user = await getSessionUser();
  let allowed = Boolean(user && (await getEventForGuestManager(event.id, user.id)));
  if (!allowed && input.token) {
    const guest = await guestOnLink(event.id, input.token);
    allowed = Boolean(guest && photo.guest_id === guest.id);
  }
  if (!allowed) return { error: "You can only remove your own photos." };

  // The files go first: a row without files doesn't show, and can be removed
  // again. Files without a row would stay for good.
  const paths = albumPhotoPaths(event.id, photo.id as string);
  const { error: fileError } = await albums().remove([paths.full, paths.small]);
  const error = fileError ?? (await supabaseAdmin.from("event_photos").delete().eq("id", photo.id)).error;
  if (error) {
    console.error("[event photos] Failed to remove a photo:", error);
    return { error: "The photo wasn't removed. Try again." };
  }
  return { error: null, event };
}

/** Deletes every file in an event's album, once the event is gone. */
export async function deleteEventAlbum(eventId: string): Promise<void> {
  try {
    for (;;) {
      const { data, error } = await albums().list(eventId, { limit: 1000 });
      if (error) throw error;
      const paths = (data ?? []).filter((file) => file.id).map((file) => `${eventId}/${file.name}`);
      if (paths.length === 0) return;
      const removed = await albums().remove(paths);
      if (removed.error) throw removed.error;
    }
  } catch (err) {
    console.error("[event photos] Failed to delete an event's album:", err);
  }
}
