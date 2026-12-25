"use server";

import { revalidatePath } from "next/cache";
import { track } from "@/lib/analytics-server";
import { isUuid } from "@/lib/extension";
import { INSPIRATION_COLUMNS, parseInspiration, toInspiration, type Inspiration, type InspirationInput } from "@/lib/inspiration";
import { requireAccount } from "@/lib/require-account";

// Saving, changing and deleting inspiration, from the website and the phone
// app. These run as the signed-in account, so the table's access rules keep
// each account to its own saves (supabase/migrations/*_inspirations.sql).

/** `already` is true when this link was saved before. `save` is then the first one, unchanged. */
export type SaveInspirationResult = { error: string } | { success: true; save: Inspiration; already: boolean };

const INSPIRATION_PATH = "/dashboard/saved/inspiration";
const NOT_SAVED = "It wasn't saved. Try again in a moment.";

export async function saveInspiration(input: InspirationInput): Promise<SaveInspirationResult> {
  const { user, supabase, error } = await requireAccount();
  if (error || !user) return { error: error || "You need an account to do this." };

  const parsed = parseInspiration(input);
  if (parsed.error !== undefined) return { error: parsed.error };

  const { data, error: insertError } = await supabase
    .from("inspirations")
    .insert({ ...parsed.fields, owner_id: user.id })
    .select(INSPIRATION_COLUMNS)
    .single();

  // 23505: this account has the link already (inspirations_owner_url_key).
  if (insertError?.code === "23505" && parsed.fields.url) {
    const { data: first } = await supabase
      .from("inspirations")
      .select(INSPIRATION_COLUMNS)
      .eq("owner_id", user.id)
      .eq("url", parsed.fields.url)
      .maybeSingle();
    if (first) return { success: true, save: toInspiration(first), already: true };
  }
  if (insertError || !data) {
    console.error("[inspiration] Failed to save:", insertError);
    return { error: NOT_SAVED };
  }

  // Only that something was saved: nothing about what.
  track("inspiration_saved", { userId: user.id }, {});
  revalidatePath(INSPIRATION_PATH);
  return { success: true, save: toInspiration(data), already: false };
}

/** Changes a save's name and note. Its link stays as it was saved. */
export async function updateInspiration(
  id: string,
  input: Pick<InspirationInput, "title" | "note">,
): Promise<{ error: string } | { success: true }> {
  const { user, supabase, error } = await requireAccount();
  if (error || !user) return { error: error || "You need an account to do this." };
  if (!isUuid(id)) return { error: "That save doesn't exist." };

  const { data: saved, error: readError } = await supabase
    .from("inspirations")
    .select("url")
    .eq("id", id)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (readError) {
    console.error("[inspiration] Failed to read a save:", readError);
    return { error: "Your changes weren't saved. Try again in a moment." };
  }
  if (!saved) return { error: "That save was deleted." };

  const parsed = parseInspiration({ url: saved.url, title: input?.title, note: input?.note });
  if (parsed.error !== undefined) return { error: parsed.error };

  const { error: updateError } = await supabase
    .from("inspirations")
    .update({ title: parsed.fields.title, note: parsed.fields.note })
    .eq("id", id)
    .eq("owner_id", user.id);
  if (updateError) {
    console.error("[inspiration] Failed to change a save:", updateError);
    return { error: "Your changes weren't saved. Try again in a moment." };
  }
  revalidatePath(INSPIRATION_PATH);
  return { success: true };
}

export async function deleteInspiration(id: string): Promise<{ error: string } | { success: true }> {
  const { user, supabase, error } = await requireAccount();
  if (error || !user) return { error: error || "You need an account to do this." };
  if (!isUuid(id)) return { error: "That save doesn't exist." };

  const { error: deleteError } = await supabase.from("inspirations").delete().eq("id", id).eq("owner_id", user.id);
  if (deleteError) {
    console.error("[inspiration] Failed to delete a save:", deleteError);
    return { error: "It wasn't deleted. Try again in a moment." };
  }
  revalidatePath(INSPIRATION_PATH);
  return { success: true };
}
