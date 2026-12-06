"use server";

// Changing an account's email address (src/lib/account-email.ts). Asking for
// the change goes straight to Supabase Auth from the browser or the phone
// app, like signing up. Supabase has no way to take a request back, so this
// does, for the website and the app (as accountEmail.cancelEmailChange).

import { revalidatePath } from "next/cache";
import { EMAIL_CHANGE_WORDS } from "@/lib/account-email";
import { requireAccount } from "@/lib/require-account";
import { supabaseAdmin } from "@/lib/supabase-admin";

/** Forgets the new address the account is waiting on, so its link stops working. */
export async function cancelEmailChange(): Promise<{ error?: string; success?: boolean }> {
  const { user, error: accountError } = await requireAccount();
  if (!user) return { error: accountError };

  // 20261206233713_account_email_change.sql. Only the service role may call it.
  const { error } = await supabaseAdmin.rpc("cancel_email_change", { p_user_id: user.id });
  if (error) {
    console.error("cancelEmailChange failed:", error.message);
    return { error: EMAIL_CHANGE_WORDS.cancelFailed };
  }
  revalidatePath("/dashboard/account");
  return { success: true };
}
