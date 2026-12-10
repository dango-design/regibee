// Signing in with Google or Apple, as on the website's sign-in and sign-up
// pages. The rules and words are shared (src/lib/sign-in-providers.ts).
//
// - Apple on an iPhone or iPad uses the system's own Sign in with Apple
//   sheet, and gives Supabase the token Apple returns (signInWithIdToken).
//   Supabase's Apple provider must list the app's bundle id,
//   com.regibee.app, as a client id.
// - Google, and Apple on Android, open Supabase's sign-in page in the
//   system's browser sheet (ASWebAuthenticationSession on iOS, a Custom Tab
//   on Android). It comes back to regibee://auth-callback with the session
//   in the link's fragment. Supabase's redirect URLs must allow regibee://**.
//
// A provider shows only once it's turned on in Supabase. The app asks the
// same settings endpoint the website does.

import { useQuery } from "@tanstack/react-query";
import * as AppleAuthentication from "expo-apple-authentication";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";

import { AUTH_SETTINGS_PATH, enabledSignInProviders, joinNameParts, type SignInProvider } from "@shared/sign-in-providers";

import { supabase } from "@/lib/supabase";

/** Where Supabase sends the browser back to. +native-intent.ts keeps it from opening a screen. */
export const AUTH_CALLBACK_URL = "regibee://auth-callback";

/** The providers to offer: those turned on in Supabase, Apple first on Apple's devices. */
export function useSignInProviders(): SignInProvider[] {
  const { data } = useQuery({
    queryKey: ["sign-in-providers"],
    queryFn: fetchSignInProviders,
    staleTime: 5 * 60 * 1000,
  });
  const providers = data ?? [];
  if (Platform.OS !== "ios") return providers;
  return (["apple", "google"] as const).filter((provider) => providers.includes(provider));
}

async function fetchSignInProviders(): Promise<SignInProvider[]> {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return [];
  try {
    const response = await fetch(`${url}${AUTH_SETTINGS_PATH}`, { headers: { apikey: key } });
    if (!response.ok) return [];
    return enabledSignInProviders(await response.json());
  } catch {
    return [];
  }
}

/** True where the system's Sign in with Apple sheet is used. */
export const NATIVE_APPLE = Platform.OS === "ios";

/** Signs in, or makes an account. "cancelled" when the person closed the sheet. */
export async function signInWithProvider(provider: SignInProvider): Promise<"signed-in" | "cancelled"> {
  if (provider === "apple" && NATIVE_APPLE) return signInWithAppleSheet();
  return signInInBrowser(provider);
}

async function signInWithAppleSheet(): Promise<"signed-in" | "cancelled"> {
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
    });
  } catch (e) {
    if ((e as { code?: string }).code === "ERR_REQUEST_CANCELED") return "cancelled";
    throw e;
  }
  if (!credential.identityToken) throw new Error("Apple didn't finish signing you in. Try again.");
  const { data, error } = await supabase.auth.signInWithIdToken({ provider: "apple", token: credential.identityToken });
  if (error) throw error;

  // Apple sends the name only the first time someone signs in to the app, and
  // not in the token, so Supabase doesn't have it. The profile was made
  // without one a moment ago (handle_new_user), so save it there too. Only
  // when the profile has none: a name the person chose stays.
  const name = joinNameParts([credential.fullName?.givenName, credential.fullName?.middleName, credential.fullName?.familyName]);
  if (name && data.user) {
    await supabase.auth.updateUser({ data: { full_name: name } }).catch(() => {});
    await supabase.from("profiles").update({ full_name: name }).eq("id", data.user.id).eq("full_name", "");
  }
  return "signed-in";
}

async function signInInBrowser(provider: SignInProvider): Promise<"signed-in" | "cancelled"> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: AUTH_CALLBACK_URL, skipBrowserRedirect: true },
  });
  if (error) throw error;
  const result = await WebBrowser.openAuthSessionAsync(data.url, AUTH_CALLBACK_URL);
  if (result.type !== "success") return "cancelled";

  const params = callbackParams(result.url);
  if (params.error_description || params.error) throw new Error(params.error_description || params.error);
  if (!params.access_token || !params.refresh_token) throw new Error("Sign-in didn't finish. Try again.");
  const { error: sessionError } = await supabase.auth.setSession({
    access_token: params.access_token,
    refresh_token: params.refresh_token,
  });
  if (sessionError) throw sessionError;
  return "signed-in";
}

/** The values in the link's query and fragment. Supabase puts the session in the fragment. */
function callbackParams(url: string): Record<string, string> {
  const hash = url.indexOf("#");
  const beforeHash = hash >= 0 ? url.slice(0, hash) : url;
  const question = beforeHash.indexOf("?");
  const query = question >= 0 ? beforeHash.slice(question + 1) : "";
  const fragment = hash >= 0 ? url.slice(hash + 1) : "";
  const params: Record<string, string> = {};
  for (const part of [query, fragment]) {
    for (const [key, value] of new URLSearchParams(part)) params[key] = value;
  }
  return params;
}
