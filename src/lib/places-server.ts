// Google's Places API (New), for the place suggestions on the event form
// and in mailing addresses (src/lib/place-search.ts). Only the server calls it, so the key never
// reaches a browser or the phone app.
//
// GOOGLE_PLACES_API_KEY needs the "Places API (New)" turned on in its Google
// Cloud project. Without it, the form shows plain fields and no suggestions.
//
// Billing: each request for suggestions is billed (10,000 a month free, then
// $2.83 per 1,000). A session that ends with a pick gets its requests after
// the 12th free. The pick asks only for formattedAddress, which is in the
// cheapest Place Details tier. The business's name comes from the suggestion
// itself, since asking Google for it costs more.

import { isBusinessPlace, type PlaceSuggestion } from "@/lib/place-search";

const API = "https://places.googleapis.com/v1";
const TIMEOUT_MS = 5000;
/** How far from the person's rough location Google should prefer places, in meters (the most it allows). */
const BIAS_RADIUS = 50000;

export function placesEnabled(): boolean {
  return Boolean(process.env.GOOGLE_PLACES_API_KEY);
}

/** Where the person roughly is, from their IP address, to suggest nearby places first. */
export interface RoughLocation {
  latitude: number;
  longitude: number;
  /** Two-letter country code, like "US". */
  country: string | null;
}

interface AutocompleteResponse {
  suggestions?: {
    placePrediction?: {
      placeId?: string;
      text?: { text?: string };
      structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } };
      types?: string[];
    };
  }[];
}

/** Up to five places that match what the host typed, or null if Google didn't answer. */
export async function placeSuggestions(
  query: string,
  sessionToken: string,
  near: RoughLocation | null,
): Promise<PlaceSuggestion[] | null> {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch(`${API}/places:autocomplete`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask":
          "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat,suggestions.placePrediction.types",
      },
      body: JSON.stringify({
        input: query,
        sessionToken,
        languageCode: "en",
        ...(near && {
          locationBias: { circle: { center: { latitude: near.latitude, longitude: near.longitude }, radius: BIAS_RADIUS } },
        }),
        ...(near?.country && { regionCode: near.country.toLowerCase() }),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error("[places] Autocomplete failed:", res.status, await res.text().catch(() => ""));
      return null;
    }
    const json = (await res.json()) as AutocompleteResponse;
    const suggestions: PlaceSuggestion[] = [];
    for (const { placePrediction: place } of json.suggestions ?? []) {
      const placeId = place?.placeId;
      const name = place?.structuredFormat?.mainText?.text ?? place?.text?.text;
      if (!placeId || !name) continue;
      suggestions.push({
        placeId,
        name,
        detail: place?.structuredFormat?.secondaryText?.text ?? "",
        isBusiness: isBusinessPlace(place?.types),
      });
    }
    return suggestions.slice(0, 5);
  } catch (error) {
    console.error("[places] Autocomplete failed:", error);
    return null;
  }
}

/** The address Google has for a place, as one line, or null if Google didn't answer. Ends the session. */
export async function placeAddress(placeId: string, sessionToken: string): Promise<string | null> {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) return null;
  try {
    const params = new URLSearchParams({ sessionToken, languageCode: "en" });
    const res = await fetch(`${API}/places/${encodeURIComponent(placeId)}?${params}`, {
      headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "formattedAddress" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error("[places] Place details failed:", res.status, await res.text().catch(() => ""));
      return null;
    }
    const json = (await res.json()) as { formattedAddress?: string };
    return json.formattedAddress?.trim() || null;
  } catch (error) {
    console.error("[places] Place details failed:", error);
    return null;
  }
}

/**
 * Where a request came from, roughly, from the headers Vercel adds. Null
 * running locally, where there are none.
 */
export function roughLocationFrom(headers: Headers): RoughLocation | null {
  const latitude = Number(headers.get("x-vercel-ip-latitude"));
  const longitude = Number(headers.get("x-vercel-ip-longitude"));
  if (!headers.get("x-vercel-ip-latitude") || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const country = headers.get("x-vercel-ip-country");
  return { latitude, longitude, country: country && /^[A-Z]{2}$/.test(country) ? country : null };
}
