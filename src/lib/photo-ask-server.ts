import type { PhotoAsk } from "@/lib/photo-ask";
import { profilePhotoUrl } from "@/lib/profile-photos";
import { supabaseAdmin } from "@/lib/supabase-admin";

/**
 * Whether to ask this account for a profile photo: it has none, and never said
 * "Not now". Follow and invite actions add the answer to their result. It's an
 * extra, so when it can't be read (say the column isn't there yet) the action
 * still succeeds and nobody is asked.
 */
export async function photoAskFor(userId: string): Promise<{ photoAsk?: PhotoAsk }> {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("public_id, avatar_url, photo_ask_closed_at")
    .eq("id", userId)
    .maybeSingle();
  if (error || !data?.public_id) return {};
  if (data.photo_ask_closed_at || profilePhotoUrl(data)) return {};
  return { photoAsk: { publicId: data.public_id as string } };
}

/** Remembers that the account doesn't want to be asked for a photo. */
export async function savePhotoAskClosed(userId: string) {
  const { error } = await supabaseAdmin
    .from("profiles")
    .update({ photo_ask_closed_at: new Date().toISOString() })
    .eq("id", userId);
  if (error) console.error(`Closing the photo ask: ${error.message}`);
  return !error;
}
