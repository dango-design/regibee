import { lookup } from "node:dns/promises";
import { isBlockedAddress } from "@/lib/product-page";
import {
  ITEM_LINK_REFUSE_AT,
  PHOTO_REFUSED_MESSAGE,
  REFUSE_AT,
  isStoreImage,
  photoRefused,
  uploadedPhotoPath,
  type PhotoScores,
} from "@/lib/photo-filter";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Checks a photo for nudity before it's saved where others can see it. The
// model (nsfwjs's MobileNetV2Mid, about 6 MB) runs here on Regibee's own
// server with TensorFlow.js, so photos go to no other service. Scoring one
// takes about 20 ms. See "Filtering" in .claude/rules/reports.md.
//
// If anything goes wrong, such as a link that doesn't load or a model that
// doesn't start, the photo is let through: reports are the backstop.

const FETCH_TIMEOUT_MS = 5000;
const MAX_BYTES = 15 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const SIZE = 224;

type Model = { classify: (image: unknown, topk?: number) => Promise<{ className: string; probability: number }[]> };
let model: Promise<Model> | null = null;

async function loadModel(): Promise<Model> {
  // Loaded on first use, so pages that never save a photo don't pay for it.
  const tf = await import("@tensorflow/tfjs");
  await import("@tensorflow/tfjs-backend-wasm");
  await tf.setBackend("wasm");
  await tf.ready();
  const nsfw = await import("nsfwjs");
  return (await nsfw.load("MobileNetV2Mid")) as unknown as Model;
}

function getModel(): Promise<Model> {
  if (!model) {
    model = loadModel();
    // A failed start is tried again next time.
    model.catch(() => {
      model = null;
    });
  }
  return model;
}

/** The model's scores for an image, or null when it can't be read. */
export async function scorePhoto(bytes: Uint8Array): Promise<PhotoScores | null> {
  const sharp = (await import("sharp")).default;
  // The first frame of a GIF, squeezed to the model's square, as the model was trained.
  const { data, info } = await sharp(bytes, { limitInputPixels: 50_000_000 })
    .rotate()
    .resize(SIZE, SIZE, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const tf = await import("@tensorflow/tfjs");
  const classifier = await getModel();
  const image = tf.tensor3d(new Uint8Array(data), [info.height, info.width, 3], "int32");
  try {
    const predictions = await classifier.classify(image, 5);
    const scores: PhotoScores = { Drawing: 0, Hentai: 0, Neutral: 0, Porn: 0, Sexy: 0 };
    for (const { className, probability } of predictions) {
      if (className in scores) scores[className as keyof PhotoScores] = probability;
    }
    return scores;
  } finally {
    image.dispose();
  }
}

async function fetchablePublicUrl(url: URL): Promise<boolean> {
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (url.port !== "") return false;
  try {
    const addresses = await lookup(url.hostname.replace(/^\[|\]$/g, ""), { all: true, verbatim: true });
    return addresses.length > 0 && !addresses.some((a) => isBlockedAddress(a.address));
  } catch {
    return false;
  }
}

/** A linked image's bytes, or null when it can't be fetched safely. */
async function fetchLinkedImage(link: string): Promise<Uint8Array | null> {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  // Each hop of a redirect gets the same check, so a link can't lead the
  // server to its own network.
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!(await fetchablePublicUrl(url))) return null;
    const response = await fetch(url, { signal, redirect: "manual", headers: { Accept: "image/*" } });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel();
      url = new URL(location, url);
      continue;
    }
    if (!response.ok) return null;
    if (Number(response.headers.get("content-length") ?? 0) > MAX_BYTES) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    return bytes.byteLength > MAX_BYTES ? null : bytes;
  }
  return null;
}

async function photoBytes(url: string): Promise<Uint8Array | null> {
  const uploaded = uploadedPhotoPath(url, process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  if (uploaded) {
    const { data } = await supabaseAdmin.storage.from(uploaded.bucket).download(uploaded.path);
    return data ? new Uint8Array(await data.arrayBuffer()) : null;
  }
  if (isStoreImage(url)) return null;
  return fetchLinkedImage(url);
}

/** Whether a photo's own bytes are refused, for one checked before it's stored. Let through when it can't be checked. */
export async function photoBytesRefused(bytes: Uint8Array): Promise<boolean> {
  try {
    const scores = await scorePhoto(bytes);
    return scores !== null && photoRefused(scores);
  } catch (error) {
    console.warn("[photo-filter] Couldn't check a photo, so it was let through:", error);
    return false;
  }
}

/** What the photo is for. An item's photo link is held to a higher line (ITEM_LINK_REFUSE_AT). */
type PhotoUse = { item?: boolean };

/**
 * The message to show when a photo about to be saved is refused, or null when
 * it can be saved. A refused upload is deleted from storage.
 */
export async function refusedPhotoError(url: string | null | undefined, use: PhotoUse = {}): Promise<string | null> {
  if (!url) return null;
  const isUpload = uploadedPhotoPath(url, process.env.NEXT_PUBLIC_SUPABASE_URL ?? "") !== null;
  const line = use.item && !isUpload ? ITEM_LINK_REFUSE_AT : REFUSE_AT;
  let refused = false;
  try {
    const bytes = await photoBytes(url);
    if (!bytes) return null;
    const scores = await scorePhoto(bytes);
    refused = scores !== null && photoRefused(scores, line);
  } catch (error) {
    console.warn("[photo-filter] Couldn't check a photo, so it was let through:", error);
    return null;
  }
  if (!refused) return null;

  const uploaded = uploadedPhotoPath(url, process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  if (uploaded) {
    const { error } = await supabaseAdmin.storage.from(uploaded.bucket).remove([uploaded.path]);
    if (error) console.warn("[photo-filter] Couldn't delete a refused upload:", error);
  }
  return PHOTO_REFUSED_MESSAGE;
}

/** Like refusedPhotoError, but lets a photo through without checking when it's already the saved one. */
export async function refusedNewPhotoError(
  url: string | null | undefined,
  saved: string | null | undefined,
  use: PhotoUse = {},
): Promise<string | null> {
  if (!url || url === saved) return null;
  return refusedPhotoError(url, use);
}
