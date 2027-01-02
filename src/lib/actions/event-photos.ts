"use server";

import { revalidatePath } from "next/cache";
import { removePhoto } from "@/lib/event-photos-server";

// Adding a photo is a route, not an action, since actions take 1 MB at most
// (src/app/api/event-photos/route.ts).

/** Removes a photo from an event's album: the guest's own, or any photo for a host. */
export async function removeEventPhoto(input: {
  slug: string;
  token: string | null;
  photoId: string;
}): Promise<{ error: string | null }> {
  const result = await removePhoto(input);
  if (result.error !== null) return { error: result.error };
  revalidatePath(`/e/${result.event.slug}`);
  revalidatePath(`/dashboard/events/${result.event.id}`);
  return { error: null };
}
