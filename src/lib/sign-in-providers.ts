// Signing in with Google or Apple, on the website and in the phone app, which
// shares this file. It has no imports so the app can use it.
//
// A provider shows only once it's turned on in Supabase (Authentication →
// Sign In / Providers). Supabase's public settings endpoint says which are:
// GET <supabase url>/auth/v1/settings, with the anon key, answers
// { external: { google: true, apple: false, ... } }.

export const SIGN_IN_PROVIDERS = ["google", "apple"] as const;
export type SignInProvider = (typeof SIGN_IN_PROVIDERS)[number];

export const PROVIDER_LABELS: Record<SignInProvider, string> = {
  google: "Continue with Google",
  apple: "Continue with Apple",
};

/** The providers turned on, from Supabase's settings answer. Anything unexpected means none. */
export function enabledSignInProviders(settings: unknown): SignInProvider[] {
  if (!settings || typeof settings !== "object") return [];
  const external = (settings as { external?: unknown }).external;
  if (!external || typeof external !== "object") return [];
  return SIGN_IN_PROVIDERS.filter((provider) => (external as Record<string, unknown>)[provider] === true);
}

/** The path of Supabase's settings endpoint, under the project's URL. */
export const AUTH_SETTINGS_PATH = "/auth/v1/settings";

// An account made by this sign-in, not an older one signing in again.
// Supabase makes the account just before it sends the browser back.
const NEW_ACCOUNT_MS = 10 * 60 * 1000;

export function isNewAccount(createdAt: string | null | undefined, now = Date.now()): boolean {
  const made = createdAt ? Date.parse(createdAt) : NaN;
  return Number.isFinite(made) && now - made < NEW_ACCOUNT_MS;
}

// How long after an account is made its first visit still counts as new. Some
// people confirm their email in one place and sign in somewhere else later.
const FIRST_VISIT_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * A confirmed account made in the last few days. noteNewAccount
 * (src/lib/new-accounts.ts) checks this before it asks the database whether
 * the account was counted already. Guests' anonymous sessions aren't accounts.
 */
export function mayBeNewAccount(
  user: { created_at?: string | null; email_confirmed_at?: string | null; is_anonymous?: boolean },
  now = Date.now(),
): boolean {
  if (user.is_anonymous || !user.email_confirmed_at) return false;
  const made = user.created_at ? Date.parse(user.created_at) : NaN;
  return Number.isFinite(made) && now - made < FIRST_VISIT_MS;
}

/**
 * The person's name from what Google or Apple sent. Google sends `full_name`
 * and `name`. Apple sends a name only the first time someone signs in to the
 * app, and Supabase keeps it only when the app passes it on.
 */
export function nameFromMetadata(metadata: unknown): string {
  if (!metadata || typeof metadata !== "object") return "";
  const meta = metadata as Record<string, unknown>;
  for (const key of ["full_name", "name"]) {
    const value = meta[key];
    if (typeof value === "string" && value.trim()) return value.trim().slice(0, 80);
  }
  return "";
}

/** Apple's name parts as one name, or "" when Apple sent none. */
export function joinNameParts(parts: (string | null | undefined)[]): string {
  return parts
    .map((part) => (part ?? "").trim())
    .filter(Boolean)
    .join(" ")
    .slice(0, 80);
}
