"use server";

// Place suggestions for the event form's Place and Address fields and for
// mailing addresses, on the website and in the phone app
// (src/lib/place-search.ts). Only signed-in
// accounts can ask, since each request costs money past Google's free amount.

import { headers } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { cleanPlaceId, cleanPlaceSession, placePick, placeQuery, type PlacePick, type PlaceSuggestion } from "@/lib/place-search";
import { placeAddress, placeSuggestions, placesEnabled, roughLocationFrom } from "@/lib/places-server";

async function signedIn(): Promise<boolean> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return Boolean(user && !user.is_anonymous);
}

/**
 * Places that match what the host typed. `off` means this site has no
 * Google key, so the form should stop asking. A failed request answers with
 * no suggestions, so the host can keep typing.
 */
export async function suggestPlaces(
  text: string,
  session: string,
): Promise<{ suggestions: PlaceSuggestion[]; off?: boolean } | { error: string }> {
  if (!placesEnabled()) return { suggestions: [], off: true };
  if (!(await signedIn())) return { error: "Log in to see suggestions." };
  const query = placeQuery(String(text ?? ""));
  const token = cleanPlaceSession(session);
  if (!query || !token) return { suggestions: [] };
  const near = roughLocationFrom(await headers());
  return { suggestions: (await placeSuggestions(query, token, near)) ?? [] };
}

/**
 * What picking a suggestion fills in: a business's name, address and place
 * id, or a plain address alone. Null when Google didn't answer, and the form
 * keeps what the host typed.
 */
export async function pickPlace(
  suggestion: PlaceSuggestion,
  session: string,
): Promise<{ pick: PlacePick | null } | { error: string }> {
  if (!placesEnabled()) return { pick: null };
  if (!(await signedIn())) return { error: "Log in to see suggestions." };
  const placeId = cleanPlaceId(suggestion?.placeId);
  const token = cleanPlaceSession(session);
  if (!placeId || !token || typeof suggestion.name !== "string") return { pick: null };
  const address = await placeAddress(placeId, token);
  if (!address) return { pick: null };
  return {
    pick: placePick(
      { placeId, name: suggestion.name, detail: "", isBusiness: Boolean(suggestion.isBusiness) },
      address,
    ),
  };
}
