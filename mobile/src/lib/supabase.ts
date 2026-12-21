// The app talks to Supabase directly as the signed-in user, under the same
// access rules (RLS) as the website. It uses only the public anon key; the
// service-role key never leaves the website's server.

import { kvStorage } from "@/lib/kv-storage";

import { createClient } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY must be set. See mobile/README.md."
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: kvStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

/**
 * A guest's anonymous session, for a signed-out phone that reserves a gift
 * or RSVPs on a native guest screen (guestAccessToken in src/lib/api.ts). The
 * website gives a guest the same kind of session. It's saved under its own
 * key, apart from the account's, so the app never treats it as signed in and
 * signing in or out leaves it alone. The server lets it call only the guest
 * actions (src/lib/app-guest-calls.ts on the website).
 */
export const guestSupabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: kvStorage,
    storageKey: "regibee-guest-session",
    // Refreshed when it's next used, not in the background.
    autoRefreshToken: false,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

/**
 * A client that saves nothing, for checking someone's current password before
 * it changes (changeAccountPassword in src/lib/auth.tsx). The phone stays
 * signed in with its own session.
 */
export function passwordCheckClient() {
  return unsavedClient("regibee-password-check");
}

/**
 * A client that saves nothing, for asking whether the account's session has
 * ended (signOutIfSessionEnded in src/lib/api.ts). Asked on the main client,
 * an ended session is dropped at once, before signing out can remove this
 * phone's push token.
 */
export function sessionCheckClient() {
  return unsavedClient("regibee-session-check");
}

function unsavedClient(storageKey: string) {
  return createClient(supabaseUrl!, supabaseAnonKey!, {
    auth: {
      storageKey,
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

// Refresh the session only while the app is in front.
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (state) => {
    if (state === "active") supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** The website, for pages the app links to (the guest view, settings it doesn't have). */
export const SITE_URL = (process.env.EXPO_PUBLIC_SITE_URL || "https://www.regibee.com").replace(/\/$/, "");

export function registryShareUrl(slug: string) {
  return `${SITE_URL}/r/${slug}`;
}
