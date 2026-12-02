// Place suggestions for an event's Place and Address fields, and the maps
// links for its place. The website's event form and the phone app's both use
// this file, so it has no imports.
//
// The server asks Google's Places API (src/lib/places-server.ts) through the
// server actions in src/lib/actions/places.ts. Picking a suggestion fills in:
// - a business or venue, like Costco: the Place, the Address and Google's id
//   for the place, which maps links use to open that exact place;
// - a plain address: only the Address. The Place stays as the host typed it,
//   such as "Sandra and Chris'".

/** One suggestion under the field. */
export interface PlaceSuggestion {
  /** Google's id for the place. */
  placeId: string;
  /** The first line: "Costco Wholesale", or "123 Main St". */
  name: string;
  /** The second line: "Mountain View, CA, USA". */
  detail: string;
  /** A business or venue, as opposed to a plain address. */
  isBusiness: boolean;
}

/** Shortest text worth asking Google about. */
export const MIN_PLACE_QUERY = 3;
/** Longest text sent to Google: the Place field's own limit. */
export const MAX_PLACE_QUERY = 120;
/** How long typing has to pause before the form asks for suggestions. */
export const PLACE_SEARCH_DELAY_MS = 300;

/**
 * The text to ask Google about, or null when there's too little to search.
 * Several spaces count as one.
 */
export function placeQuery(text: string): string | null {
  const query = text.replace(/\s+/g, " ").trim();
  return query.length >= MIN_PLACE_QUERY ? query.slice(0, MAX_PLACE_QUERY) : null;
}

/** A place id as Google writes them, or null for anything else. */
export function cleanPlaceId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim();
  return /^[A-Za-z0-9_-]{10,400}$/.test(id) ? id : null;
}

/**
 * A session token for one search: the typing and the pick that ends it.
 * Google bills a session as one search instead of one per keystroke. It's
 * not a secret, only a label, so Math.random is fine here.
 */
export function newPlaceSession(): string {
  const hex = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, "0");
  return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-${hex()}-${hex()}${hex()}${hex()}`;
}

/** A session token as newPlaceSession makes them. */
export function cleanPlaceSession(value: unknown): string | null {
  return typeof value === "string" && /^[A-Za-z0-9_-]{8,36}$/.test(value) ? value : null;
}

/** Google's place types for businesses and venues, as opposed to addresses. */
const BUSINESS_TYPES = new Set(["establishment", "point_of_interest"]);

/** Whether a suggestion with these Google place types is a business or venue. */
export function isBusinessPlace(types: readonly string[] | undefined): boolean {
  return Boolean(types?.some((type) => BUSINESS_TYPES.has(type)));
}

/** Country names Google ends a US address with. */
const US_SUFFIX = /,\s*(USA|United States)$/;

/**
 * An address from Google, written the way the Address field shows one:
 * the street on the first line, the rest on the second.
 * "123 Main St, San Francisco, CA 94102, USA" →
 * "123 Main St\nSan Francisco, CA 94102". A US address drops the country.
 */
export function formatPlaceAddress(formatted: string): string {
  const address = formatted.trim().replace(US_SUFFIX, "");
  const comma = address.indexOf(",");
  if (comma === -1) return address;
  return `${address.slice(0, comma).trim()}\n${address.slice(comma + 1).trim()}`;
}

/** What picking a suggestion changes in the form. */
export interface PlacePick {
  /** The new Place, or null to leave it as the host typed it. */
  name: string | null;
  address: string;
  placeId: string | null;
}

/**
 * What a picked suggestion fills in, given the address Google sent for it.
 * A business fills in its name and keeps its id. A plain address fills in
 * only the address and has no id, so maps links search the address alone.
 */
export function placePick(suggestion: PlaceSuggestion, formattedAddress: string): PlacePick {
  const address = formatPlaceAddress(formattedAddress);
  return suggestion.isBusiness
    ? { name: suggestion.name.slice(0, MAX_PLACE_QUERY), address, placeId: suggestion.placeId }
    : { name: null, address, placeId: null };
}

// ── Maps links ───────────────────────────────────────────────

/** An event's place, as the maps links read it. */
export interface MapPlace {
  location_name: string | null;
  location_address: string | null;
  location_place_id?: string | null;
}

/**
 * What a maps app should search for, or null when the event has no address.
 * Usually that's the address alone. A place name like "Sandra and Chris'"
 * sends Maps looking for a business that doesn't exist. The name is added
 * only when the host picked the place from Google's suggestions
 * (location_place_id), because then it's a real place Maps knows, like Costco.
 */
export function mapSearchText(event: MapPlace): string | null {
  const address = event.location_address?.trim().replace(/\s*\n\s*/g, ", ");
  if (!address) return null;
  const name = event.location_place_id ? event.location_name?.trim() : null;
  return name ? `${name}, ${address}` : address;
}

/**
 * A Google Maps link for the event's place, or null when it has no address.
 * A place picked from Google's suggestions opens that exact place.
 */
export function mapsUrl(event: MapPlace): string | null {
  const query = mapSearchText(event);
  if (!query) return null;
  const params = new URLSearchParams({ api: "1", query });
  if (event.location_place_id) params.set("query_place_id", event.location_place_id);
  return `https://www.google.com/maps/search/?${params}`;
}

/** An Apple Maps link for the event's place, or null when it has no address. */
export function appleMapsUrl(event: MapPlace): string | null {
  const query = mapSearchText(event);
  return query ? `https://maps.apple.com/?q=${encodeURIComponent(query)}` : null;
}
