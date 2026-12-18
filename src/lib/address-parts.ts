// A mailing address as separate fields: name, street, apartment, city, state
// and ZIP. The website and the phone app share this file, so it has no imports.
//
// An address is saved as plain text with line breaks, as it's printed on a
// label. The fields split that text to show it, and join it again when
// someone types. Nothing else that reads an address knows about the fields.

export interface AddressParts {
  /** Who the package is for: "Remi & Max Porter". */
  name: string;
  /** "123 Main Street". */
  street: string;
  /** "Apt 4B". */
  unit: string;
  /** "New York". Outside the US and Canada, the whole last line. */
  city: string;
  state: string;
  zip: string;
}

/** The most characters each field takes. Joined, they fit in the 300 an address can have. */
export const ADDRESS_PART_LIMITS: Record<keyof AddressParts, number> = {
  name: 60,
  street: 90,
  unit: 50,
  city: 60,
  state: 20,
  zip: 12,
};

const EMPTY: AddressParts = { name: "", street: "", unit: "", city: "", state: "", zip: "" };

const ZIP = String.raw`\d{5}(?:-\d{4})?|[A-Za-z]\d[A-Za-z] ?\d[A-Za-z]\d`;
/** "New York, NY 10001", with or without the comma. */
const CITY_STATE_ZIP = new RegExp(`^(.+?),?\\s+([A-Z]{2})\\s+(${ZIP})$`);
/** "San Jose, California 95131", "San Jose, CA" and "San Jose, 95131". The comma says where the city ends. */
const CITY_LONG_STATE_ZIP = new RegExp(`^([^,]+),\\s*([A-Za-z][A-Za-z. ]*?)\\s+(${ZIP})$`);
const CITY_STATE = /^([^,\d]+),\s*([A-Z]{2})$/;
const CITY_ZIP = new RegExp(`^([^,]+),\\s*(${ZIP})$`);
const US = /^(usa|u\.s\.a\.|us|united states)$/i;
/** How a street line starts: a house number or a PO box. */
const STREET = /^(\d|p\.?\s*o\.?\s*box\b)/i;

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

function splitCity(line: string): Pick<AddressParts, "city" | "state" | "zip"> {
  let match = line.match(CITY_STATE_ZIP) ?? line.match(CITY_LONG_STATE_ZIP);
  if (match) return { city: match[1], state: match[2], zip: match[3] };
  match = line.match(CITY_STATE);
  if (match) return { city: match[1], state: match[2], zip: "" };
  match = line.match(CITY_ZIP);
  if (match) return { city: match[1], state: "", zip: match[2] };
  return { city: line, state: "", zip: "" };
}

/**
 * Splits a saved address into the fields. People typed these as free text, so
 * it's a best guess, but it never drops a word: what it can't place stays in
 * the apartment or city field.
 */
export function splitAddress(text: string): AddressParts {
  const lines = text.split(/[\r\n]+/).map(oneLine).filter(Boolean);
  // The fields are for mail within a country, so a last line of "USA" adds nothing.
  if (lines.length > 2 && US.test(lines[lines.length - 1])) lines.pop();
  if (lines.length === 0) return { ...EMPTY };

  // Lines before the house number are who it's for, unless they hold a number themselves ("Flat 2").
  let start = lines.findIndex((line) => STREET.test(line));
  if (start < 0 || lines.slice(0, start).some((line) => /\d/.test(line))) start = 0;
  const name = lines.slice(0, start).join(", ");
  const rest = lines.slice(start);

  if (rest.length === 1) {
    // All on one line: "123 Main St, San Jose, CA 95131".
    const comma = rest[0].indexOf(",");
    if (comma === -1) return { ...EMPTY, name, street: rest[0] };
    return { ...EMPTY, name, street: rest[0].slice(0, comma).trim(), ...splitCity(rest[0].slice(comma + 1).trim()) };
  }
  return {
    name,
    street: rest[0],
    unit: rest.slice(1, -1).join(", "),
    ...splitCity(rest[rest.length - 1]),
  };
}

/** The fields as the text to save, a line each for the name, street, apartment and city. Empty ones are left out. */
export function joinAddress(parts: AddressParts): string {
  const region = [parts.state, parts.zip].map(oneLine).filter(Boolean).join(" ");
  const last = [oneLine(parts.city), region].filter(Boolean).join(", ");
  return [oneLine(parts.name), oneLine(parts.street), oneLine(parts.unit), last].filter(Boolean).join("\n");
}

/**
 * The fields after picking an address from Google's suggestions, which comes
 * as the street and the rest on two lines (formatPlaceAddress). The name and
 * apartment stay as they were typed.
 */
export function withPickedAddress(parts: AddressParts, picked: string): AddressParts {
  const [street = "", ...rest] = picked.split("\n").map(oneLine).filter(Boolean);
  return { ...parts, street, ...splitCity(rest.join(", ")) };
}

/** The fields' labels, on the website and in the app. */
export const ADDRESS_PART_LABELS: Record<keyof AddressParts, string> = {
  name: "Name (optional)",
  street: "Street address",
  unit: "Apt, suite or unit (optional)",
  city: "City",
  state: "State",
  zip: "ZIP code",
};

// ── City and state ───────────────────────────────────────────

const STATES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut",
  DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois",
  IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana",
  NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York",
  NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania",
  PR: "Puerto Rico", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas",
  UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
  AB: "Alberta", BC: "British Columbia", MB: "Manitoba", NB: "New Brunswick", NL: "Newfoundland and Labrador",
  NS: "Nova Scotia", NT: "Northwest Territories", NU: "Nunavut", ON: "Ontario", PE: "Prince Edward Island",
  QC: "Quebec", SK: "Saskatchewan", YT: "Yukon",
};
const STATE_NAMES = new Set(Object.values(STATES).map((name) => name.toLowerCase()));
const COUNTRY = /^(usa|u\.s\.a\.|us|u\.s\.|united states|united states of america|canada)$/i;
const TRAILING_ZIP = new RegExp(`(?:^|\\s+)(?:${ZIP})$`);
/** Words that mean the "city" still holds part of the street, as in "Elm Lane Berkeley". */
const STREET_WORD =
  /\b(street|avenue|ave|road|rd|lane|ln|boulevard|blvd|drive|dr|court|ct|way|place|pl|circle|cir|terrace|ter|highway|hwy|parkway|pkwy|apt|apartment|suite|ste|unit|floor|fl|building|bldg|box)\b|\S\s+st\b/i;
const CITY = /^\p{L}[\p{L} .'’-]{1,39}$/u;

const isState = (text: string) => Object.hasOwn(STATES, text.toUpperCase().replace(/\./g, "")) || STATE_NAMES.has(text.toLowerCase());

/**
 * The city and state in an address, as "Berkeley, CA", for someone who may
 * not see the rest of it. People type addresses as free text, so this returns
 * null whenever it isn't sure: showing no city is better than showing part of
 * a street. It knows US states and Canadian provinces.
 */
export function cityAndState(address: string | null | undefined): string | null {
  const parts = (address ?? "").split(/[\r\n,]+/).map(oneLine).filter(Boolean);
  if (parts.length > 1 && COUNTRY.test(parts[parts.length - 1])) parts.pop();
  if (parts.length === 0) return null;

  // The ZIP ends the last part, or is a part of its own.
  const last = parts.pop()!.replace(TRAILING_ZIP, "").trim();
  if (last) parts.push(last);
  const end = parts.pop();
  if (!end) return null;

  let city: string | undefined;
  let state: string;
  if (isState(end)) {
    city = parts.pop();
    state = end;
  } else {
    // "San Jose CA", with no comma. Only a code in capitals counts here.
    const match = end.match(/^(.+)\s([A-Z]{2})$/);
    if (!match || !isState(match[2])) return null;
    city = match[1];
    state = match[2];
  }
  if (!city || !CITY.test(city)) return null;
  if (STREET_WORD.test(city) && city.toLowerCase() !== "federal way") return null;
  return `${city}, ${state}`;
}
