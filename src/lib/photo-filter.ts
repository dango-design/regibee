// The rules for refusing a photo, apart from the model that scores it
// (src/lib/photo-filter-server.ts), so they can be tested. See "Filtering" in
// .claude/rules/reports.md.

/** What a form says when it refuses a photo. */
export const PHOTO_REFUSED_MESSAGE = "That photo can't be used on Regibee. Choose a different one.";

/** The model's five scores for a photo, which add up to 1. */
export type PhotoScores = { Drawing: number; Hentai: number; Neutral: number; Porn: number; Sexy: number };

/**
 * How sure the model must be that a photo is porn, drawn or photographed, to
 * refuse it. The "Sexy" score is left out, so maternity, swimsuit and wedding
 * photos get through. The 304 illustrations in public/ all score under 0.2.
 */
export const REFUSE_AT = 0.8;

/**
 * The line for an item's photo when it's a link rather than an upload. These
 * are almost always a store's product photos, and the model scores a few of
 * them high: in a test of baby gear photos from stores, a nursing pillow
 * scored 0.85 and a high chair's buckle 0.82. None scored 0.9 or more.
 */
export const ITEM_LINK_REFUSE_AT = 0.95;

export function photoRefused(scores: PhotoScores, line = REFUSE_AT): boolean {
  return scores.Porn + scores.Hentai >= line;
}

/** The buckets people upload photos to. Their files are checked from storage, not over the web. */
export const UPLOAD_BUCKETS = ["registry-photos", "event-images", "profile-photos"] as const;
export type UploadBucket = (typeof UPLOAD_BUCKETS)[number];

/** The bucket and path of an uploaded photo's public URL, or null for any other URL. */
export function uploadedPhotoPath(url: string, supabaseUrl: string): { bucket: UploadBucket; path: string } | null {
  if (!supabaseUrl) return null;
  for (const bucket of UPLOAD_BUCKETS) {
    const prefix = `${supabaseUrl}/storage/v1/object/public/${bucket}/`;
    if (!url.startsWith(prefix)) continue;
    const path = url.slice(prefix.length).split(/[?#]/)[0];
    if (!path || path.split("/").some((part) => part === "" || part === "." || part === "..")) return null;
    return { bucket, path };
  }
  return null;
}

// Where the big stores keep their product pictures. Autofill and the
// extension fill these in from a store's own page, so they aren't fetched to
// check: it would slow down adding items, and they're never a problem.
const STORE_IMAGE_HOSTS = [
  "media-amazon.com",
  "ssl-images-amazon.com",
  "scene7.com",
  "walmartimages.com",
  "target.com",
  "bbystatic.com",
  "costco-static.com",
  "kohls.com",
  "pbimgs.com",
  "pkimgs.com",
  "potterybarnkids.com",
  "crateandbarrel.com",
  "ikea.com",
  "babylist.com",
  "buybuybaby.com",
  "nordstrommedia.com",
  "wayfair.com",
  "wfcdn.com",
  "etsystatic.com",
];

/** Whether an image's address is on a big store's own picture server. */
export function isStoreImage(url: string): boolean {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return STORE_IMAGE_HOSTS.some((store) => host === store || host.endsWith(`.${store}`));
}
