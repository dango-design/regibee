import { AUTH_SETTINGS_PATH, enabledSignInProviders, type SignInProvider } from "@/lib/sign-in-providers";

/**
 * The sign-in providers turned on in Supabase, for the sign-in and sign-up
 * pages. Read again every 5 minutes, so turning one on or off in the Supabase
 * dashboard shows on the pages without a deploy. If Supabase doesn't answer,
 * the pages show only email and password.
 */
export async function getSignInProviders(): Promise<SignInProvider[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return [];
  try {
    const response = await fetch(`${url}${AUTH_SETTINGS_PATH}`, {
      headers: { apikey: key },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return [];
    return enabledSignInProviders(await response.json());
  } catch {
    return [];
  }
}
