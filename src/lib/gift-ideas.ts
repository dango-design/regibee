// Gift ideas: things someone might give another person, saved where only they
// can see them. Someone sees a good gift for their mom and saves it for her
// next birthday, and Mom never finds out. An idea isn't on any list and has no
// link. The access rules in supabase/migrations/20261115094644_gift_ideas.sql
// let only the account that saved it read it.
//
// This file has no imports, so the website, the browser extension and the
// unit tests (gift-ideas.test.ts) can all use it.

export const RECIPIENT_MAX = 80;
export const TITLE_MAX = 300;
export const NOTES_MAX = 1000;
const URL_MAX = 2048;
/** The column is numeric(12, 2). */
const PRICE_MAX = 9_999_999_999.99;

export interface GiftIdea {
  id: string;
  /** Who it's for, as the owner typed it: "Mom". Empty when they didn't say. */
  recipient: string;
  title: string;
  externalUrl: string | null;
  imageUrl: string | null;
  price: number | null;
  notes: string | null;
  /** When the owner marked it as bought, or null while it's still an idea. */
  boughtAt: string | null;
  createdAt: string;
}

export interface GiftIdeaRow {
  id: string;
  recipient: string;
  title: string;
  external_url: string | null;
  image_url: string | null;
  price: number | string | null;
  notes: string | null;
  bought_at: string | null;
  created_at: string;
}

export const GIFT_IDEA_COLUMNS = "id, recipient, title, external_url, image_url, price, notes, bought_at, created_at";

export function toGiftIdea(row: GiftIdeaRow): GiftIdea {
  // Supabase returns numeric columns as numbers, but a string is possible.
  const price = row.price === null ? null : Number(row.price);
  return {
    id: row.id,
    recipient: row.recipient,
    title: row.title,
    externalUrl: row.external_url,
    imageUrl: row.image_url,
    price: price !== null && Number.isFinite(price) ? price : null,
    notes: row.notes,
    boughtAt: row.bought_at,
    createdAt: row.created_at,
  };
}

/** What the website's form, the extension and the app send to save an idea. */
export interface GiftIdeaInput {
  /** Who it's for. Optional: leave it empty to decide later. */
  recipient?: string | null;
  title: string;
  url?: string | null;
  imageUrl?: string | null;
  /** A number, or what was typed in the price field, like "$1,299.99". */
  price?: number | string | null;
  notes?: string | null;
  /**
   * The product's barcode number, read from `url`. The server action checks
   * it (src/lib/gtin.ts); parseGiftIdea leaves it alone.
   */
  gtin?: string | null;
}

/** The columns to write, checked and cleaned up. */
export interface GiftIdeaFields {
  /** Empty when the owner didn't say who it's for. */
  recipient: string;
  title: string;
  external_url: string | null;
  image_url: string | null;
  price: number | null;
  notes: string | null;
}

/** Text on one line, with runs of spaces made single. */
function oneLine(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

/**
 * A web link, or null when there's none. A link typed without "https://" gets
 * it. Returns false when there's something that isn't a web link.
 */
function webLink(value: unknown): string | null | false {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    if (!url.hostname.includes(".")) return false;
    const href = url.toString();
    return href.length <= URL_MAX ? href : false;
  } catch {
    return false;
  }
}

/** A price, null when there's none, or false when it isn't a usable number. */
function parsePrice(value: unknown): number | null | false {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0 || value > PRICE_MAX) return false;
    return Math.round(value * 100) / 100;
  }
  if (typeof value !== "string") return false;
  const text = value.replace(/[$,\s]/g, "");
  if (!text) return null;
  if (!/^\d*\.?\d+$|^\d+\.$/.test(text)) return false;
  return parsePrice(Number(text));
}

/**
 * Checks what was sent to save an idea. Only its name is required. Who it's
 * for can be left empty, to decide later. A bad picture link is dropped, since
 * the owner can't fix it from the form. A bad product link or price is an
 * error, since they can.
 */
export function parseGiftIdea(input: unknown): { fields: GiftIdeaFields; error?: undefined } | { error: string; fields?: undefined } {
  const value = input && typeof input === "object" ? (input as Record<string, unknown>) : {};

  const recipient = oneLine(value.recipient);
  if (recipient.length > RECIPIENT_MAX) return { error: `Keep who it's for under ${RECIPIENT_MAX} characters.` };

  const title = oneLine(value.title);
  if (!title) return { error: "Give the idea a name." };
  if (title.length > TITLE_MAX) return { error: `Keep the name under ${TITLE_MAX} characters.` };

  const externalUrl = webLink(value.url);
  if (externalUrl === false) return { error: "That link doesn't look right. Check it, or leave it out." };

  const price = parsePrice(value.price);
  if (price === false) return { error: "Enter the price as a number, like 24.99." };

  const notes = typeof value.notes === "string" ? value.notes.trim() : "";
  if (notes.length > NOTES_MAX) return { error: `Keep the note under ${NOTES_MAX} characters.` };

  const imageUrl = webLink(value.imageUrl);

  return {
    fields: {
      recipient,
      title,
      external_url: externalUrl,
      image_url: imageUrl || null,
      price,
      notes: notes || null,
    },
  };
}

/**
 * What ideas are grouped by: the name without case or extra spaces, so "mom"
 * and "Mom" are one person. Ideas saved without a name all have the key "".
 */
export function recipientKey(name: string): string {
  return oneLine(name).toLowerCase();
}

/** What the page calls the group of ideas saved without saying who they're for. */
export const NO_RECIPIENT_LABEL = "Not sure who yet";

export interface RecipientGroup {
  /** "" for the ideas saved without saying who they're for. */
  key: string;
  /** The name as it was typed on the newest idea. "" for the ideas saved without one. */
  name: string;
  ideas: GiftIdea[];
  /** Ideas not bought yet. */
  openCount: number;
}

function newestFirst(a: { createdAt: string }, b: { createdAt: string }) {
  return b.createdAt.localeCompare(a.createdAt);
}

/**
 * Ideas grouped by who they're for, the person with the newest idea first.
 * Ideas saved without saying who they're for come last, in one group with the
 * key "". In each group, ideas not bought yet come first, newest first, then
 * the bought ones, most recently bought first.
 */
export function groupByRecipient(ideas: GiftIdea[]): RecipientGroup[] {
  const groups = new Map<string, RecipientGroup>();
  for (const idea of [...ideas].sort(newestFirst)) {
    const key = recipientKey(idea.recipient);
    let group = groups.get(key);
    if (!group) {
      group = { key, name: oneLine(idea.recipient), ideas: [], openCount: 0 };
      groups.set(key, group);
    }
    group.ideas.push(idea);
    if (!idea.boughtAt) group.openCount++;
  }
  for (const group of groups.values()) {
    group.ideas.sort((a, b) => {
      if (!a.boughtAt !== !b.boughtAt) return a.boughtAt ? 1 : -1;
      if (a.boughtAt && b.boughtAt) return b.boughtAt.localeCompare(a.boughtAt);
      return newestFirst(a, b);
    });
  }
  const unnamed = groups.get("");
  groups.delete("");
  return unnamed ? [...groups.values(), unnamed] : [...groups.values()];
}

/** A group's heading: "For Mom", or "Not sure who yet". */
export function groupHeading(group: Pick<RecipientGroup, "key" | "name">): string {
  return group.key ? `For ${group.name}` : NO_RECIPIENT_LABEL;
}

/** A group's name on its own, as in the buttons that pick whose ideas to show: "Mom", or "Not sure who yet". */
export function groupName(group: Pick<RecipientGroup, "key" | "name">): string {
  return group.key ? group.name : NO_RECIPIENT_LABEL;
}

/** The people ideas were saved for, one name each, most recently used first. For suggestions in the form. */
export function recentRecipients(ideas: Pick<GiftIdea, "recipient" | "createdAt">[], limit = 8): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const idea of [...ideas].sort(newestFirst)) {
    const key = recipientKey(idea.recipient);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    names.push(oneLine(idea.recipient));
    if (names.length === limit) break;
  }
  return names;
}

/** "1 idea", "3 ideas". */
export function ideaCount(count: number): string {
  return `${count} ${count === 1 ? "idea" : "ideas"}`;
}

// ── Who a name stands for ────────────────────────────────────
// The owner can say which account a name is, among the people they follow:
// "Mom" is Linda Chen (gift_idea_people). Then they're reminded of the ideas
// where Linda's occasions come up. Linda never learns of it.

/** Someone the owner follows, who a name can stand for. */
export interface IdeaPerson {
  /** The id in their profile's link. */
  publicId: string;
  name: string;
  photoUrl: string | null;
}

/** Which of `people` each linked name stands for. */
export interface IdeaPeople {
  /** Everyone the owner follows who approved it, by name. */
  people: IdeaPerson[];
  /** A list, not an object by name: the names are whatever the owner typed. */
  links: { recipientKey: string; publicId: string }[];
}

/** What a reminder says about the ideas for one person. Never which ideas. */
export interface SavedIdeas {
  /** What the owner calls them: "Mom". */
  name: string;
  /** Ideas not bought yet. At least 1. */
  count: number;
}

/** "You saved 2 gift ideas for Mom". */
export function savedIdeasText({ name, count }: SavedIdeas): string {
  return `You saved ${count} gift ${count === 1 ? "idea" : "ideas"} for ${name}`;
}

/**
 * The ideas not bought yet for each linked person, by their account id. Two
 * names for one person, such as "Mom" and "Linda", are added up under the
 * name on the newest idea. A person with nothing left to buy isn't there.
 */
export function savedIdeasByPerson(
  ideas: Pick<GiftIdea, "recipient" | "boughtAt" | "createdAt">[],
  links: { recipientKey: string; personId: string }[],
): Map<string, SavedIdeas> {
  const personOf = new Map(links.map((link) => [link.recipientKey, link.personId]));
  const found = new Map<string, SavedIdeas>();
  for (const idea of [...ideas].sort(newestFirst)) {
    const person = idea.boughtAt ? undefined : personOf.get(recipientKey(idea.recipient));
    if (!person) continue;
    const saved = found.get(person);
    if (saved) saved.count++;
    else found.set(person, { name: oneLine(idea.recipient), count: 1 });
  }
  return found;
}

/**
 * The people a name could stand for, the likeliest first: anyone with a word
 * of the name in theirs ("Sam" and Sam Lee), then the rest in their order.
 */
export function likeliestFirst(people: IdeaPerson[], recipient: string): IdeaPerson[] {
  const words = new Set(recipientKey(recipient).split(" ").filter(Boolean));
  const matches = (person: IdeaPerson) => recipientKey(person.name).split(" ").some((word) => words.has(word));
  return [...people.filter(matches), ...people.filter((person) => !matches(person))];
}
