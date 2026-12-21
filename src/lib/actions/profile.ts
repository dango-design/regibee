"use server";

import { revalidatePath } from "next/cache";
import { blockedWordsErrorUnlessSaved } from "@/lib/content-filter";
import { refusedNewPhotoError } from "@/lib/photo-filter-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { requireAccount } from "@/lib/require-account";
import { cleanPublicNote } from "@/lib/gift-profile";
import { parseHeaderChoice } from "@/lib/list-headers";
import { listVisibility, parseProfileAudience, profileAudienceColumns, type ProfileAudience } from "@/lib/list-access";
import { savePhotoAskClosed } from "@/lib/photo-ask-server";
import { PROFILE_PHOTOS_BUCKET, profilePhotoFileName } from "@/lib/profile-photos";

const MAX_NAME_LENGTH = 80;

function revalidateProfilePages() {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/account");
  revalidatePath("/u/[profile]", "page");
}

export async function saveProfile(formData: FormData) {
  const { user, error: authError } = await requireAccount();
  if (!user) return { error: authError };

  const update: Record<string, string | boolean | null> = {};

  // The switches save on their own as soon as they change, without the name.
  // Every form that has the name field sends it, older app builds included.
  if (formData.has("fullName")) {
    const fullName = ((formData.get("fullName") as string) || "").trim();
    if (!fullName) {
      return { error: "Add the name you'd like people to see." };
    }
    if (fullName.length > MAX_NAME_LENGTH) {
      return { error: `Names can be up to ${MAX_NAME_LENGTH} characters.` };
    }
    update.full_name = fullName;
  }
  if (formData.has("discoverable")) {
    update.discoverable = formData.get("discoverable") === "true";
  }
  if (formData.has("findableByEmail")) {
    update.findable_by_email = formData.get("findableByEmail") === "true";
  }
  if (formData.has("emailFollowRequests")) {
    update.email_follow_requests = formData.get("emailFollowRequests") === "true";
  }
  if (formData.has("showFriendsInCommon")) {
    update.show_friends_in_common = formData.get("showFriendsInCommon") === "true";
  }

  // The public note, which anyone who opens the profile sees. Older builds of
  // the phone app don't send it, and then it stays as it is.
  if (formData.has("publicNote")) {
    update.public_note = cleanPublicNote(formData.get("publicNote"));
    const refused = await blockedWordsErrorUnlessSaved([update.public_note], async () => {
      const { data } = await supabaseAdmin.from("profiles").select("public_note").eq("id", user.id).maybeSingle();
      return [data?.public_note as string | null | undefined];
    });
    if (refused) return { error: refused };
  }

  if (Object.keys(update).length === 0) return { success: true };

  // Signed-in sessions can't write these columns directly (see
  // 011_public_profiles.sql), so this goes through the service role.
  const { error } = await supabaseAdmin.from("profiles").update(update).eq("id", user.id);
  if (error) return { error: error.message };

  revalidateProfilePages();
  return { success: true };
}

/** Saves the color and pattern of the band on the account's profile (src/lib/list-headers.ts). */
export async function setProfileHeader(choice: unknown): Promise<{ error: string | null }> {
  const header = parseHeaderChoice(choice);
  if (!header) return { error: "Choose a color and a pattern." };
  const { user, error: authError } = await requireAccount();
  if (!user) return { error: authError };

  // Signed-in sessions can't write this column (the profile_header migration).
  const { error } = await supabaseAdmin
    .from("profiles")
    .update({ profile_header: { color: header.color, pattern: header.pattern } })
    .eq("id", user.id);
  if (error) return { error: "That didn't save. Try again." };

  revalidateProfilePages();
  return { error: null };
}

/**
 * Sets or clears the account's profile photo. The browser uploads the file
 * first (uploadProfilePhoto) and passes its URL here, or null to remove the
 * photo. Every other file in the account's folder is deleted, so a replaced
 * photo, or an upload that was never saved, doesn't stay in storage.
 */
export async function setProfilePhoto(photoUrl: string | null) {
  const { user, error: authError } = await requireAccount();
  if (!user) return { error: authError };
  if (photoUrl !== null && typeof photoUrl !== "string") {
    return { error: "That photo wasn't uploaded to your profile. Upload it again." };
  }

  const { data: profile, error: readError } = await supabaseAdmin
    .from("profiles")
    .select("public_id, avatar_url")
    .eq("id", user.id)
    .single();
  if (readError || !profile?.public_id) return { error: "Your profile didn't load. Try again." };
  const folder = profile.public_id as string;

  const storage = supabaseAdmin.storage.from(PROFILE_PHOTOS_BUCKET);
  const { data: files, error: listError } = await storage.list(folder, { limit: 100 });
  if (listError) return { error: "The photo didn't save. Try again." };
  // Folders have no id. The upload rule keeps them out, but skip any anyway.
  const names = (files ?? []).filter((file) => file.id).map((file) => file.name);

  // Only a photo in this account's folder, so a profile can't show any image
  // on the web, and only one that's really there.
  let keep: string | null = null;
  if (photoUrl !== null) {
    keep = profilePhotoFileName({ public_id: folder, avatar_url: photoUrl });
    if (!keep || !names.includes(keep)) {
      return { error: "That photo wasn't uploaded to your profile. Upload it again." };
    }
    const refused = await refusedNewPhotoError(photoUrl, profile.avatar_url as string | null);
    if (refused) return { error: refused };
  }

  // Signed-in sessions can't write avatar_url directly
  // (20261121210131_profile_photos.sql), so this goes through the service role.
  const { error } = await supabaseAdmin.from("profiles").update({ avatar_url: photoUrl }).eq("id", user.id);
  if (error) return { error: error.message };

  const old = names.filter((name) => name !== keep).map((name) => `${folder}/${name}`);
  if (old.length > 0) {
    // The photo is saved either way. A file left behind goes next time.
    const { error: removeError } = await storage.remove(old);
    if (removeError) console.error(`Removing old profile photos: ${removeError.message}`);
  }
  // Someone who takes their photo off doesn't want one, so don't ask for it.
  if (photoUrl === null) await savePhotoAskClosed(user.id);

  revalidateProfilePages();
  return { success: true };
}

/** "Not now" on the line that asks for a photo (src/lib/photo-ask.ts). It doesn't come back. */
export async function closePhotoAsk() {
  const { user, error: authError } = await requireAccount();
  if (!user) return { error: authError };
  if (!(await savePhotoAskClosed(user.id))) return { error: "That didn't save. Try again." };
  return { success: true };
}

/**
 * Chooses who sees one of the account's lists on its profile: nobody,
 * friends, followers or everyone (src/lib/list-access.ts).
 */
export async function setRegistryProfileAudience(registryId: string, audience: ProfileAudience) {
  const { user, supabase, error: authError } = await requireAccount();
  if (!user) return { error: authError };
  if (!parseProfileAudience(audience)) return { error: "Choose who sees this list on your profile." };

  const { data: list } = await supabase
    .from("registries")
    .select("is_public, is_private")
    .eq("id", registryId)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (!list) return { error: "Only lists you own can be shown on your profile." };

  const visibility = listVisibility(list);
  if (visibility === "private" && audience !== "hidden") {
    return { error: "Private lists can't be shown on your profile." };
  }
  if (audience === "everyone" && visibility !== "public") {
    return { error: "Only a public list can show to everyone on your profile." };
  }

  const { error } = await supabase
    .from("registries")
    .update(profileAudienceColumns(audience, visibility))
    .eq("id", registryId)
    .eq("owner_id", user.id);
  if (error) return { error: error.message };

  revalidateProfilePages();
  revalidatePath(`/dashboard/registry/${registryId}`);
  return { success: true };
}

/**
 * Older versions of the phone app call this. It puts a list on the profile or
 * takes it off, and leaves who sees it there as it was.
 */
export async function setRegistryListed(registryId: string, listed: boolean) {
  const { user, supabase, error: authError } = await requireAccount();
  if (!user) return { error: authError };

  // Private lists can't be on a profile. The database refuses it too.
  let update = supabase.from("registries").update({ listed_on_profile: listed }).eq("id", registryId).eq("owner_id", user.id);
  if (listed) update = update.eq("is_private", false);
  const { data, error } = await update.select("id");

  if (error) return { error: error.message };
  if (!data || data.length === 0) {
    return { error: "Only lists you own, and that aren't private, can be shown on your profile." };
  }

  revalidateProfilePages();
  revalidatePath(`/dashboard/registry/${registryId}`);
  return { success: true };
}
