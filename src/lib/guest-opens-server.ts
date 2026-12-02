// Server-only: records that a guest opened their own invitation link
// (src/lib/guest-opens.ts says what counts). loadInvitationPage calls it
// after the page is sent, so a slow write never holds up the invitation.

import { headers } from "next/headers";
import { supabaseAdmin } from "@/lib/supabase-admin";

/**
 * Who's asking for the page, as countsAsOpen reads it: the user agent, and
 * whether it's a prefetch. On the phone app's data route, these are the app's
 * own request headers. Read while the request is served: after() can't.
 */
export async function requestSource(): Promise<{ userAgent: string | null; prefetch: boolean }> {
  try {
    const list = await headers();
    const prefetch =
      list.get("next-router-prefetch") === "1" ||
      list.get("purpose") === "prefetch" ||
      (list.get("sec-purpose") ?? "").includes("prefetch") ||
      list.get("x-purpose") === "preview";
    return { userAgent: list.get("user-agent"), prefetch };
  } catch {
    // Outside a request (a script or a test), there's nobody to count.
    return { userAgent: null, prefetch: false };
  }
}

/**
 * Sets the guest's first open, if this is it, and their latest. Runs on its
 * own, after the page, so the invitation never waits on it and still shows
 * before the migration has run.
 */
export async function recordGuestOpen(guestId: string): Promise<void> {
  const now = new Date().toISOString();
  const first = await supabaseAdmin
    .from("event_guests")
    .update({ first_opened_at: now, last_opened_at: now })
    .eq("id", guestId)
    .is("first_opened_at", null)
    .select("id");
  if (first.error) {
    console.error("[event] Failed to record an invitation open:", first.error.message);
    return;
  }
  if ((first.data ?? []).length > 0) return;
  const { error } = await supabaseAdmin.from("event_guests").update({ last_opened_at: now }).eq("id", guestId);
  if (error) console.error("[event] Failed to record an invitation open:", error.message);
}
