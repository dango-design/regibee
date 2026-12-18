// Counts a new account once and sends its welcome email, however it was made.
//
// The auth callback alone would miss some: the phone app's Google and Apple
// sign-ins never go through it, and a confirmation link opened in another
// browser (or from a sign-up in the app) reaches it without a session. So
// every place that learns who's signed in calls noteNewAccount: the callback,
// the signed-in pages and the app's routes. profiles.welcome_emailed_at is
// claimed first, so only one of them counts it and sends the email.

import { after } from "next/server";
import type { User } from "@supabase/supabase-js";
import { track, type AnalyticsPlatform } from "@/lib/analytics-server";
import { sendWelcomeEmail } from "@/lib/email";
import { mayBeNewAccount } from "@/lib/sign-in-providers";
import { readSignupSource } from "@/lib/signup-source";
import { supabaseAdmin } from "@/lib/supabase-admin";

/**
 * Call with whoever is signed in. It returns at once, and does nothing for an older account.
 *
 * Where the account came from (src/lib/signup-source.ts) is saved on it by the
 * email form, since the confirmation link may open in another browser. Google
 * and Apple can't save it, so the callback's link or the app's header says it,
 * as `source`. Both come from the browser, so only words on the list count.
 */
export function noteNewAccount(user: User, platform: AnalyticsPlatform = "web", source?: string | null): void {
  if (!mayBeNewAccount(user)) return;
  after(async () => {
    try {
      const { data: claimed, error } = await supabaseAdmin
        .from("profiles")
        .update({ welcome_emailed_at: new Date().toISOString() })
        .eq("id", user.id)
        .is("welcome_emailed_at", null)
        .select("full_name");
      if (error) throw error;
      if (!claimed || claimed.length === 0) return;
      track(
        "account_confirmed",
        { userId: user.id },
        { source: readSignupSource(user.user_metadata?.signup_source) ?? readSignupSource(source) ?? "unknown" },
        { platform },
      );
      await sendWelcomeEmail({ userId: user.id, fullName: claimed[0].full_name as string | null });
    } catch (err) {
      console.error("[accounts] Failed to note a new account:", err);
    }
  });
}
