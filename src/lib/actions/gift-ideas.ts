"use server";

import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/require-account";
import { isUuid } from "@/lib/extension";
import { RECIPIENT_MAX, parseGiftIdea, recipientKey, type GiftIdeaInput } from "@/lib/gift-ideas";
import { dropUnusedLinks, followedPeople } from "@/lib/gift-idea-people-server";
import { linkToSave } from "@/lib/clean-link";
import { gtinChange, normalizeGtin } from "@/lib/gtin";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { track } from "@/lib/analytics-server";

// Saving, changing and deleting gift ideas from the website. These run as the
// signed-in account, so the table's access rules keep each account to its
// own ideas (supabase/migrations/20261115094644_gift_ideas.sql).

export type GiftIdeaResult = { error: string } | { success: true; id: string };

const IDEAS_PATH = "/dashboard/saved/ideas";

/** Saves a new idea, or changes the one with this id. */
export async function saveGiftIdea(input: GiftIdeaInput, id?: string): Promise<GiftIdeaResult> {
  const { user, supabase, error } = await requireAccount();
  if (error || !user) return { error: error || "You need an account to do this." };

  const parsed = parseGiftIdea(input);
  if (parsed.error !== undefined) return { error: parsed.error };

  // A barcode belongs to the link it was read from (src/lib/gtin.ts).
  const gtin = normalizeGtin(input?.gtin);

  if (id !== undefined) {
    if (!isUuid(id)) return { error: "That gift idea doesn't exist." };
    // Without a new barcode, the saved one stays only if the link does.
    const { data: saved } = await supabase
      .from("gift_ideas")
      .select("external_url")
      .eq("id", id)
      .eq("owner_id", user.id)
      .maybeSingle();
    const savedLink = (saved?.external_url as string | null | undefined) ?? null;
    const newLink = linkToSave(parsed.fields.external_url, savedLink);
    const { data, error: updateError } = await supabase
      .from("gift_ideas")
      .update({ ...parsed.fields, external_url: newLink, ...gtinChange(gtin, savedLink, newLink) })
      .eq("id", id)
      .eq("owner_id", user.id)
      .select("id")
      .maybeSingle();
    if (updateError) {
      console.error("[gift-ideas] Failed to change an idea:", updateError);
      return { error: "Your changes weren't saved. Try again in a moment." };
    }
    if (!data) return { error: "That gift idea was deleted." };
    // It may have been the last idea under its old name.
    await dropUnusedLinks(user.id);
    revalidatePath(IDEAS_PATH);
    return { success: true, id: data.id as string };
  }

  const { data, error: insertError } = await supabase
    .from("gift_ideas")
    .insert({ ...parsed.fields, external_url: linkToSave(parsed.fields.external_url), ...(gtin ? { gtin } : {}), owner_id: user.id })
    .select("id")
    .single();
  if (insertError || !data) {
    console.error("[gift-ideas] Failed to save an idea:", insertError);
    return { error: "The idea wasn't saved. Try again in a moment." };
  }
  // Only that an idea was saved: nothing about the idea itself.
  track("gift_idea_saved", { userId: user.id }, {});
  revalidatePath(IDEAS_PATH);
  return { success: true, id: data.id as string };
}

/** Marks an idea as bought, or back to still an idea. */
export async function setGiftIdeaBought(id: string, bought: boolean): Promise<GiftIdeaResult> {
  const { user, supabase, error } = await requireAccount();
  if (error || !user) return { error: error || "You need an account to do this." };
  if (!isUuid(id)) return { error: "That gift idea doesn't exist." };

  const { data, error: updateError } = await supabase
    .from("gift_ideas")
    .update({ bought_at: bought ? new Date().toISOString() : null })
    .eq("id", id)
    .eq("owner_id", user.id)
    .select("id")
    .maybeSingle();
  if (updateError) {
    console.error("[gift-ideas] Failed to mark an idea:", updateError);
    return { error: "That didn't save. Try again in a moment." };
  }
  if (!data) return { error: "That gift idea was deleted." };
  revalidatePath(IDEAS_PATH);
  return { success: true, id };
}

export async function deleteGiftIdea(id: string): Promise<GiftIdeaResult> {
  const { user, supabase, error } = await requireAccount();
  if (error || !user) return { error: error || "You need an account to do this." };
  if (!isUuid(id)) return { error: "That gift idea doesn't exist." };

  const { error: deleteError } = await supabase.from("gift_ideas").delete().eq("id", id).eq("owner_id", user.id);
  if (deleteError) {
    console.error("[gift-ideas] Failed to delete an idea:", deleteError);
    return { error: "The idea wasn't deleted. Try again in a moment." };
  }
  await dropUnusedLinks(user.id);
  revalidatePath(IDEAS_PATH);
  return { success: true, id };
}

/**
 * Says which account a name in Gift ideas stands for, among the people this
 * account follows, or that it stands for nobody (null). The person isn't
 * told, and nothing is sent to analytics: a link says that ideas exist.
 */
export async function linkGiftIdeaPerson(
  recipient: string,
  publicId: string | null,
): Promise<{ error: string } | { success: true }> {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error || "You need an account to do this." };

  const key = typeof recipient === "string" && recipient.length <= RECIPIENT_MAX ? recipientKey(recipient) : "";
  if (!key) return { error: "Say who the ideas are for first." };

  // The browser can't write this table, so this runs with the service-role
  // client, on this account's own rows only.
  if (publicId === null) {
    const { error: deleteError } = await supabaseAdmin
      .from("gift_idea_people")
      .delete()
      .eq("owner_id", user.id)
      .eq("recipient_key", key);
    if (deleteError) {
      console.error("[gift-ideas] Failed to unlink a name:", deleteError);
      return { error: "That didn't save. Try again in a moment." };
    }
  } else {
    const person = (await followedPeople(user.id)).find((followed) => followed.public_id === publicId);
    if (!person) return { error: "You can only link someone you follow." };
    const { error: saveError } = await supabaseAdmin
      .from("gift_idea_people")
      .upsert({ owner_id: user.id, recipient_key: key, person_id: person.id }, { onConflict: "owner_id,recipient_key" });
    if (saveError) {
      console.error("[gift-ideas] Failed to link a name:", saveError);
      return { error: "That didn't save. Try again in a moment." };
    }
  }
  revalidatePath(IDEAS_PATH);
  return { success: true };
}
