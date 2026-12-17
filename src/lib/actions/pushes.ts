"use server";

import { pushRef } from "@/lib/push";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getSessionUser } from "@/lib/viewer";

/**
 * Records that someone tapped a push (push_sends.opened_at). The app calls it
 * with the id the push carried. Only the first tap counts, and only on a push
 * that went to the signed-in account.
 */
export async function recordPushOpen(ref: string): Promise<{ error: string | null }> {
  const id = pushRef(ref);
  const user = id ? await getSessionUser() : null;
  if (!id || !user) return { error: "That notification wasn't found." };
  const { error } = await supabaseAdmin
    .from("push_sends")
    .update({ opened_at: new Date().toISOString() })
    .eq("ref", id)
    .eq("user_id", user.id)
    .is("opened_at", null);
  if (error) console.error("[push] Couldn't record a tap:", error.message);
  return { error: null };
}
