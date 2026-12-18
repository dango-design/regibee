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
