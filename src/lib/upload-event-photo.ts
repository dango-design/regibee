import { MAX_PHOTO_BYTES, PHOTO_SIDE } from "@/lib/event-photos";
import type { AddPhotoResult } from "@/lib/event-photos-server";
import { shrinkPhoto } from "@/lib/upload-registry-photo";

/**
 * Shrinks a photo in the browser and adds it to an event's album. Drawing it
 * again leaves out the file's other details, such as where it was taken. A
 * photo the browser can't draw is refused, not sent as it is.
 */
export async function uploadEventPhoto(input: { slug: string; token: string | null; file: File }): Promise<AddPhotoResult> {
  const unreadable = { error: "That file isn't a photo this browser can open." };
  if (!input.file.type.startsWith("image/")) return unreadable;
  const photo = await shrinkPhoto(input.file, PHOTO_SIDE);
  if (photo === input.file) return unreadable;
  if (photo.size > MAX_PHOTO_BYTES) return { error: "That photo is too large." };

  const form = new FormData();
  form.set("slug", input.slug);
  if (input.token) form.set("token", input.token);
  form.set("photo", photo, "photo.jpg");
  const response = await fetch("/api/event-photos", { method: "POST", body: form });
  return (await response.json()) as AddPhotoResult;
}
