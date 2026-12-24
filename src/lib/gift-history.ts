// Gift history: what people gave the viewer and what the viewer gave them,
// by person or couple. It's the Friends tab's Gifts view, a page for each
// person or couple, and "Gifts between you" on a friend's profile.
//
// A gift is either written down by the viewer (`noted`) or was given on
// Regibee (`regibee`). The server works the second kind out from the lists
// each time and leaves out what a list still hides from its owner
// (src/lib/gift-history-server.ts).
//
// Everything here is private to the viewer. The people in it are never told.
// See "Gift history" in .claude/rules/gift-history.md.
//
// It imports only shared files, so the phone app can share it.

import { recipientKey } from "./gift-ideas.ts";
import { cleanPersonName, defaultHouseholdName, firstName, inFamilyOrder, namesList, parseHouseholdName } from "./households.ts";

/** The Gifts view of the Friends tab. A person's page and a round-up's are below it. */
export const GIFTS_PATH = "/dashboard/following/gifts";

export function entryPath(key: string): string {
  return `${GIFTS_PATH}/${encodeURIComponent(key)}`;
}

export function roundupPath(key: string): string {
  return `${GIFTS_PATH}/round-up/${key}`;
}

/** The page a link opens, read back from its path. The phone app shows these pages on its own screens. */
export type GiftsLink = { page: "gifts" } | { page: "entry" | "roundup"; key: string };

/** What a path from the three above opens, or null for any other path. */
export function readGiftsPath(path: string): GiftsLink | null {
  const [pathname] = path.split(/[?#]/);
  if (pathname === GIFTS_PATH) return { page: "gifts" };
  const match = pathname.match(new RegExp(`^${GIFTS_PATH}/(round-up/)?([^/]+)$`));
  if (!match) return null;
  try {
    return { page: match[1] ? "roundup" : "entry", key: decodeURIComponent(match[2]) };
  } catch {
    return null;
  }
}

export const GIFT_TITLE_MAX = 200;
export const GIFT_NOTE_MAX = 500;
export const OCCASION_MAX = 60;
/** The most people one gift can be from or for. */
export const MAX_GIFT_PEOPLE = 10;

/** "in" came to the viewer. "out" is one they gave. */
export type GiftWay = "in" | "out";
/** Whose it was on the viewer's side: them and their partner, or one of the two. */
export type GiftOurs = "both" | "me" | "partner";

/** One person in the viewer's gift history. */
export interface HistoryPerson {
  /** Names the person on the page: their row's id, or one made for someone who has none yet. */
  key: string;
  /** Their row's id. Null for someone known only from gifts on Regibee. */
  id: string | null;
  name: string;
  /** People with the same household are a couple or a family. */
  household: string | null;
  position: number | null;
  /** Their profile's id and page. Null unless the viewer follows them. */
  publicId: string | null;
  path: string | null;
  photoUrl: string | null;
  /** Other names for them, as nameKey writes them. */
  alsoNames: string[];
  /** The one person the viewer gives and gets gifts with. */
  isPartner: boolean;
}

export interface HistoryGift {
  /** The gift's id, or the purchase's or group gift's on Regibee. */
  id: string;
  source: "noted" | "regibee";
  way: GiftWay;
  title: string;
  note: string | null;
  /** "Christmas". Null for none. */
  occasion: string | null;
  year: number;
  month: number | null;
  /** Who it's from or for, by key. */
  people: string[];
  ours: GiftOurs;
  imageUrl: string | null;
  giftArt: string | null;
  /** The list it was given on. */
  list: { title: string; href: string | null; isRegistry: boolean } | null;
  /** The event it was given for, when the giver came from its invitation. */
  eventId: string | null;
  /** The viewer has said thanks. Only for gifts that came to them. */
  thanked: boolean;
  /** Set when Regibee can email the giver a thank-you (canThankGift). */
  thank: { registryId: string; giverName: string; message: string | null } | null;
  createdAt: string;
}

/** Someone the viewer follows, to pick for a gift. */
export interface FollowedChoice {
  publicId: string;
  name: string;
  path: string;
  photoUrl: string | null;
}

export interface GiftHistory {
  people: HistoryPerson[];
  gifts: HistoryGift[];
  /** Everyone the viewer follows, by name. */
  followed: FollowedChoice[];
}

/** A person or a couple, with every gift one of them was part of. */
export interface HistoryEntry {
  /** The household's id, or the person's key. Names the entry's page. */
  key: string;
  name: string;
  people: HistoryPerson[];
  /** Newest first. */
  gifts: HistoryGift[];
}

/** What people and names are matched by: without case or extra spaces. */
export function nameKey(name: string): string {
  return recipientKey(name);
}

// ── Occasions and dates ──────────────────────────────────────

interface GiftOccasion {
  label: string;
  /** The month it always falls in. Its gifts are dated by the year alone. */
  month?: number;
  /** How people write it. */
  words: string;
}

/** What a gift can be for, in the order the form lists them. */
export const GIFT_OCCASIONS: readonly GiftOccasion[] = [
  { label: "Christmas", month: 12, words: "christmas|xmas|x-mas" },
  { label: "Hanukkah", month: 12, words: "hanukkah|chanukah|hannukah" },
  { label: "Birthday", words: "birthday|bday|b-day" },
  { label: "Baby shower", words: "baby shower" },
  { label: "Bridal shower", words: "bridal shower" },
  { label: "Engagement", words: "engagement(?: party)?" },
  { label: "Wedding", words: "wedding" },
  { label: "Anniversary", words: "anniversary" },
  { label: "Housewarming", words: "housewarming|house warming" },
  { label: "Graduation", words: "graduation" },
  { label: "Valentine's Day", month: 2, words: "valentine['’]?s(?: day)?" },
  { label: "Easter", month: 4, words: "easter" },
  { label: "Mother's Day", month: 5, words: "mother['’]?s day" },
  { label: "Father's Day", month: 6, words: "father['’]?s day" },
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function occasionMonth(label: string | null): number | null {
  if (!label) return null;
  return GIFT_OCCASIONS.find((o) => o.label === label)?.month ?? null;
}

/** Whether an occasion comes on the same date each year, so its month goes without saying. */
export function hasOwnMonth(label: string | null): boolean {
  return occasionMonth(label) !== null;
}

type Dated = Pick<HistoryGift, "occasion" | "year" | "month">;

/** "Christmas 2026", "Baby shower, Nov 2026", or "Nov 2026" for no occasion. */
export function occasionLine({ occasion, year, month }: Dated): string {
  const when = month ? `${MONTHS[month - 1]} ${year}` : String(year);
  if (!occasion) return when;
  return hasOwnMonth(occasion) ? `${occasion} ${year}` : `${occasion}, ${when}`;
}

/** A number that sorts gifts by when they were given. */
function giftTime(gift: Dated): number {
  return gift.year * 100 + (gift.month ?? occasionMonth(gift.occasion) ?? 0);
}

/** Newest first. */
export function byNewestGift(a: HistoryGift, b: HistoryGift): number {
  return giftTime(b) - giftTime(a) || b.createdAt.localeCompare(a.createdAt);
}

/**
 * The year and month a gift for an occasion gets when nobody said. Christmas
 * is the closest one, so it's this year's in December and last year's in
 * January. Everything else is now. `today` is YYYY-MM-DD.
 */
export function startingDate(occasion: string | null, today: string): { year: number; month: number | null } {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const own = occasionMonth(occasion);
  if (own === null) return { year, month };
  // Up to two months early counts as this year's.
  return { year: own - month > 2 ? year - 1 : year, month: null };
}

// ── Entries ──────────────────────────────────────────────────

const TITLES = /^(?:aunt|auntie|uncle|cousin|grandma|grandpa|granny|nana|great|mr|mrs|ms|miss|dr|the)\.?$/i;

/** What to call someone in a short line: "Glinda" for Glinda Upland, but all of "Aunt Rose". */
export function shortName(name: string): string {
  return TITLES.test(firstName(name)) ? name.trim() : firstName(name);
}

/** Someone's name as an entry shows it: "Glinda & Fiyero", or a person's own name. */
export function entryName(people: Pick<HistoryPerson, "name">[]): string {
  if (people.length === 2) return namesList(people.map((person) => shortName(person.name)));
  return defaultHouseholdName(people.map(({ name }) => ({ name })));
}

/**
 * The history by person or couple, the newest gift first. People with no gift
 * come last, by name. A gift from two people who aren't a couple is on both
 * their entries.
 */
export function historyEntries({ people, gifts }: Pick<GiftHistory, "people" | "gifts">): HistoryEntry[] {
  const groups = new Map<string, HistoryPerson[]>();
  for (const person of people) {
    const key = person.household ?? person.key;
    groups.set(key, [...(groups.get(key) ?? []), person]);
  }
  const groupOf = new Map(people.map((person) => [person.key, person.household ?? person.key]));
  const giftsOf = new Map<string, HistoryGift[]>();
  for (const gift of gifts) {
    for (const key of new Set(gift.people.flatMap((person) => groupOf.get(person) ?? []))) {
      giftsOf.set(key, [...(giftsOf.get(key) ?? []), gift]);
    }
  }
  return [...groups]
    .map(([key, members]) => {
      const inOrder = inFamilyOrder(
        members.map((person) => ({ ...person, id: person.key, household_id: person.household, household_position: person.position })),
      ).map((row) => members.find((person) => person.key === row.id)!);
      return {
        key,
        name: entryName(inOrder),
        people: inOrder,
        gifts: withChristmas(giftsOf.get(key) ?? []).sort(byNewestGift),
      };
    })
    .sort((a, b) => {
      if (a.gifts.length === 0 || b.gifts.length === 0) {
        return b.gifts.length - a.gifts.length || a.name.localeCompare(b.name);
      }
      return byNewestGift(a.gifts[0], b.gifts[0]) || a.name.localeCompare(b.name);
    });
}

/**
 * A wishlist gift from November or December has no occasion of its own. When
 * the same people have a gift written down for that Christmas, it goes with it,
 * so one Christmas isn't split in two.
 */
function withChristmas(gifts: HistoryGift[]): HistoryGift[] {
  const years = new Set(gifts.filter((g) => g.source === "noted" && g.occasion === "Christmas").map((g) => g.year));
  return gifts.map((gift) => (isWinterWishlistGift(gift) && years.has(gift.year) ? { ...gift, occasion: "Christmas" } : gift));
}

/** Given on a wishlist in November or December, for no event. */
export function isWinterWishlistGift(gift: HistoryGift): boolean {
  return gift.source === "regibee" && !gift.occasion && gift.list?.isRegistry === false && (gift.month === 11 || gift.month === 12);
}

/**
 * The entry a page's address names. An address can be older than the entry:
 * someone known only from a gift on Regibee gets a row of their own once a
 * gift is added for them, and people join and leave a couple.
 */
export function findEntry(entries: HistoryEntry[], key: string): HistoryEntry | null {
  const exact = entries.find((entry) => entry.key === key);
  if (exact) return exact;
  const giftId = key.match(/^[vh]-([0-9a-f-]{36})/i)?.[1];
  const publicId = key.match(/^f-(.+)$/)?.[1];
  return (
    entries.find((entry) => entry.people.some((person) => person.key === key || (publicId && person.publicId === publicId))) ??
    (giftId ? entries.find((entry) => entry.gifts.some((gift) => gift.id === giftId)) : undefined) ??
    null
  );
}

/** The entry with someone the viewer follows on it. */
export function entryOfProfile(entries: HistoryEntry[], publicId: string): HistoryEntry | null {
  return entries.find((entry) => entry.people.some((person) => person.publicId === publicId)) ?? null;
}

/**
 * The entry for a key, or an empty one for someone the viewer follows and has
 * no gifts with yet, so a gift can be added from their profile.
 */
export function entryFor(history: GiftHistory, key: string): HistoryEntry | null {
  const found = findEntry(historyEntries(history), key);
  if (found) return found;
  const followed = history.followed.find((person) => followedKey(person.publicId) === key);
  if (!followed) return null;
  return {
    key,
    name: followed.name,
    gifts: [],
    people: [
      {
        key,
        id: null,
        name: followed.name,
        household: null,
        position: null,
        publicId: followed.publicId,
        path: followed.path,
        photoUrl: followed.photoUrl,
        alsoNames: [],
        isPartner: false,
      },
    ],
  };
}

/** The key of someone the viewer follows who has no row of their own. */
export function followedKey(publicId: string): string {
  return `f-${publicId}`;
}

/** The gifts between the viewer and someone, for that person's profile. Only the viewer may see it. */
export interface GiftsBetween {
  /** Their page in the gift history. */
  href: string;
  /** Every gift, both ways. */
  count: number;
  /** The last two occasions. */
  latest: { key: string; title: string; in: GiftGlimpse | null; out: GiftGlimpse | null }[];
}

interface GiftGlimpse {
  title: string;
  imageUrl: string | null;
  giftArt: string | null;
  /** How many more there were that way for the same occasion. */
  more: number;
}

/** Null for someone the viewer neither follows nor has gifts with. */
export function giftsBetween(history: GiftHistory, publicId: string): GiftsBetween | null {
  const entry = entryOfProfile(historyEntries(history), publicId) ?? entryFor(history, followedKey(publicId));
  if (!entry) return null;
  const glimpse = (gifts: HistoryGift[]): GiftGlimpse | null =>
    gifts.length > 0
      ? { title: gifts[0].title, imageUrl: gifts[0].imageUrl, giftArt: gifts[0].giftArt, more: gifts.length - 1 }
      : null;
  return {
    href: entryPath(entry.key),
    count: entry.gifts.length,
    latest: byOccasion(entry.gifts)
      .slice(0, 2)
      .map((group) => ({ key: group.key, title: group.title, in: glimpse(group.in), out: glimpse(group.out) })),
  };
}

/**
 * What the viewer last gave someone for their birthday, for the line about the
 * next one: "Last year's gift: cast iron skillet". Null with none. `birthday`
 * is the next one, YYYY-MM-DD.
 */
export function lastBirthdayGift(entry: HistoryEntry | null, birthday: string): string | null {
  const year = Number(birthday.slice(0, 4));
  const gift = entry?.gifts.find((g) => g.way === "out" && g.occasion === "Birthday" && g.year < year);
  if (!gift) return null;
  const title = giftInSentence(gift.title);
  return gift.year === year - 1 ? `Last year's gift: ${title}` : `Your gift in ${gift.year}: ${title}`;
}

export interface OccasionGroup {
  key: string;
  title: string;
  in: HistoryGift[];
  out: HistoryGift[];
}

/** One entry's gifts by occasion, newest first, with each way apart. */
export function byOccasion(gifts: HistoryGift[]): OccasionGroup[] {
  const groups = new Map<string, OccasionGroup>();
  for (const gift of [...gifts].sort(byNewestGift)) {
    const key = [gift.occasion ?? "", gift.year, hasOwnMonth(gift.occasion) ? "" : (gift.month ?? "")].join("|");
    let group = groups.get(key);
    if (!group) {
      group = { key, title: occasionLine(gift), in: [], out: [] };
      groups.set(key, group);
    }
    group[gift.way].push(gift);
  }
  return [...groups.values()];
}

/**
 * Who a gift was with, on one entry's page: "From Glinda" when it was only one
 * of the couple, "With Oz" for someone else who was in on it. Null when it was
 * from or for everyone on the entry.
 */
export function giftPeopleLine(gift: HistoryGift, entry: Pick<HistoryEntry, "people">, everyone: HistoryPerson[]): string | null {
  const members = new Set(entry.people.map((person) => person.key));
  const inside = entry.people.filter((person) => gift.people.includes(person.key));
  const others = everyone.filter((person) => gift.people.includes(person.key) && !members.has(person.key));
  const parts: string[] = [];
  if (inside.length < entry.people.length) {
    parts.push(`${gift.way === "in" ? "From" : "For"} ${namesList(inside.map((person) => shortName(person.name)))}`);
  }
  if (others.length > 0) parts.push(`With ${namesList(others.map((person) => shortName(person.name)))}`);
  return parts.length > 0 ? parts.join(". ") : null;
}

/** The entries whose name, people or gifts have these words. */
export function searchEntries(entries: HistoryEntry[], query: string): HistoryEntry[] {
  const words = nameKey(query).split(" ").filter(Boolean);
  if (words.length === 0) return entries;
  return entries.filter((entry) => {
    const text = nameKey(
      [
        entry.name,
        ...entry.people.flatMap((person) => [person.name, ...person.alsoNames]),
        ...entry.gifts.flatMap((gift) => [gift.title, gift.occasion ?? "", String(gift.year)]),
      ].join(" "),
    );
    return words.every((word) => text.includes(word));
  });
}

/** The entries the Gifts view lists. A partner with no gift yet has nothing to show. */
export function shownEntries(entries: HistoryEntry[], query: string): HistoryEntry[] {
  return searchEntries(entries, query).filter((entry) => entry.gifts.length > 0 || !entry.people.some((person) => person.isPartner));
}

// ── Words ────────────────────────────────────────────────────

/** The two ways, as the viewer says them. With a partner it's "us", as they give and get together. */
export function wayLabels(withPartner: boolean): Record<GiftWay, string> {
  return withPartner ? { in: "They gave us", out: "We gave them" } : { in: "They gave me", out: "I gave them" };
}

/** Whose a gift was: "You & Max", "Just you" or "Just Max". */
export function oursLabel(ours: GiftOurs, partnerName: string): string {
  if (ours === "both") return `You & ${shortName(partnerName)}`;
  return ours === "me" ? "Just you" : `Just ${shortName(partnerName)}`;
}

/**
 * What a gift's card says under its name, on one entry's page: the note, who it
 * was with, whose it was when it wasn't from or for both, and its list.
 */
export function giftCardLines(gift: HistoryGift, entry: Pick<HistoryEntry, "people">, everyone: HistoryPerson[]): string[] {
  const partner = everyone.find((person) => person.isPartner);
  const isPartner = entry.people.some((person) => person.isPartner);
  return [
    gift.note,
    giftPeopleLine(gift, entry, everyone),
    partner && !isPartner && gift.source === "noted" && gift.ours !== "both" ? oursLabel(gift.ours, partner.name) : null,
    gift.list?.title,
  ].filter((line): line is string => Boolean(line));
}

/** What removing an entry from the history does, for the question before it. */
export function removeEntryText(entry: HistoryEntry): string {
  // A gift someone else was in on stays, for them.
  const written = entry.gifts.filter(
    (gift) => gift.source === "noted" && gift.people.every((key) => entry.people.some((person) => person.key === key)),
  ).length;
  const names = namesList(entry.people.map((person) => shortName(person.name)));
  const deletes =
    written > 0
      ? `This deletes ${written === 1 ? "the gift" : `the ${written} gifts`} you wrote down for ${names}. You can't undo this.`
      : "You haven't written down any gifts for them.";
  return entry.gifts.some((gift) => gift.source === "regibee") ? `${deletes} Gifts from Regibee lists stay.` : deletes;
}

/** "a cast iron skillet", "slippers": a gift's name inside a sentence. */
export function giftInSentence(title: string): string {
  // Leave names and acronyms alone: "LEGO set", "iPad", "Dutch oven". A capital
  // later on is a product's name: "Sound Machine".
  const [first = "", ...others] = title.split(" ");
  if (others.some((word) => /^[A-Z]/.test(word))) return title;
  const rest = title.slice(1);
  return /^[A-Z][a-z'’-]*$/.test(first) && !PROPER_WORDS.has(first.toLowerCase()) ? title[0].toLowerCase() + rest : title;
}

const PROPER_WORDS = new Set(["dutch", "french", "italian", "swiss", "japanese", "christmas", "lego", "kindle", "nintendo", "yeti"]);

// ── Reading a sentence ───────────────────────────────────────

export interface ReadGift {
  title: string;
  /** The people named, in order. */
  names: string[];
  way: GiftWay;
  occasion: string | null;
  /** Null when the sentence doesn't say. */
  year: number | null;
  month: number | null;
}

const OWNERS = "(?:(?:our|their|my|her|his)\\s+)?";
const FAMILY =
  /^(?:mom|mum|mama|dad|papa|grandma|grandpa|granny|nana|aunt|auntie|uncle|cousin|sister|brother|mother|father|the)\b/i;
const MONTH_WORDS = MONTH_NAMES.map((name) => (name === "May" ? "May" : `${name}|${name.slice(0, 3)}`)).join("|");

/**
 * Reads a gift typed in one line: "Dutch oven from Glinda & Fiyero for
 * Christmas", "We gave Aunt Rose a scented candle", "cookbook to Mom, June
 * 2025". `way` is the way picked on the form, and stays unless the words say
 * the other one.
 */
export function readGiftSentence(text: string, way: GiftWay, today: string): ReadGift {
  let rest = ` ${text.replace(/\s+/g, " ").trim().replace(/[.!,]+$/, "")} `;
  const thisYear = Number(today.slice(0, 4));
  let occasion: string | null = null;
  let year: number | null = null;
  let month: number | null = null;

  // "last Christmas" is the one before the closest one.
  let last = false;
  for (const option of GIFT_OCCASIONS) {
    // With a word before it, or at the end. "Christmas ornament" is a gift.
    const said = new RegExp(`[\\s,]+(for|at|on|last|this)\\s+${OWNERS}(?:last\\s+)?(?:${option.words})(?=[\\s,])`, "i");
    const ends = new RegExp(`[\\s,]+${OWNERS}(?:${option.words})(?=[\\s,]*(?:(?:19|20)\\d{2})?[\\s,]*$)`, "i");
    const found = rest.match(said) ?? rest.match(ends);
    if (!found) continue;
    occasion = option.label;
    last = /\blast\b/i.test(found[0]);
    rest = rest.replace(found[0], " ");
    break;
  }

  const inMonth = rest.match(new RegExp(`[\\s,]+(?:(?:in|on|from)\\s+)?(${MONTH_WORDS})\\.?,?\\s+((?:19|20)\\d{2})(?=[\\s,])`, "i"));
  const onlyMonth = rest.match(new RegExp(`[\\s,]+in\\s+(${MONTH_WORDS})(?=[\\s,]*$)`, "i"));
  const onlyYear = rest.match(/[\s,]+(?:in\s+)?((?:19|20)\d{2})(?=[\s,]*$)/);
  const lastYear = rest.match(/[\s,]+last year(?=[\s,]*$)/i);
  if (inMonth) {
    month = monthNumber(inMonth[1]);
    year = Number(inMonth[2]);
    rest = rest.replace(inMonth[0], " ");
  } else if (onlyMonth) {
    month = monthNumber(onlyMonth[1]);
    // The last one there was.
    year = month > Number(today.slice(5, 7)) ? thisYear - 1 : thisYear;
    rest = rest.replace(onlyMonth[0], " ");
  } else if (onlyYear) {
    year = Number(onlyYear[1]);
    rest = rest.replace(onlyYear[0], " ");
  } else if (lastYear) {
    year = thisYear - 1;
    rest = rest.replace(lastYear[0], " ");
  } else if (last) {
    year = startingDate(occasion, today).year - 1;
  }
  rest = rest.trim();

  let who = "";
  let title = rest;
  let read = way;
  let m: RegExpMatchArray | null;
  if ((m = rest.match(/^(?:we|i) (?:gave|got) (.+?) ((?:an?|the|some) .+)$/i)) && !/\bfrom\b/i.test(rest)) {
    [who, title, read] = [m[1], m[2], "out"];
  } else if ((m = rest.match(/^(.+?) (?:gave|got) (?:us|me) (.+)$/i))) {
    [who, title, read] = [m[1], m[2], "in"];
  } else if (!(way === "out" && /\bfrom\b.+\bto\b/i.test(rest)) && (m = rest.match(/^(.*)\bfrom (.+)$/i))) {
    [title, who, read] = [m[1].replace(/^(?:(?:we|i) )?(?:got|received) /i, ""), m[2], "in"];
  } else if ((m = rest.match(/^(.*)\b(?:to|for) (.+)$/i)) && (way === "out" || /^[A-Z]/.test(m[2]) || FAMILY.test(m[2]))) {
    [title, who, read] = [m[1].replace(/^(?:(?:we|i) )?gave /i, ""), m[2], "out"];
  }
  return { title: cleanTitle(title), names: whoNames(who), way: read, occasion, year, month };
}

/** When a gift was, as the form holds it. */
export interface GiftWhen {
  occasion: string | null;
  year: number;
  month: number | null;
}

/** When a typed gift was: what the words say, or `fallback` when they say nothing about it. */
export function whenRead(read: Pick<ReadGift, "occasion" | "year" | "month">, fallback: GiftWhen, today: string): GiftWhen {
  if (read.occasion === null && read.year === null) return fallback;
  const start = startingDate(read.occasion, today);
  if (hasOwnMonth(read.occasion)) return { occasion: read.occasion, year: read.year ?? start.year, month: null };
  // "in 2024" says a year and no month. With neither, it was just now.
  return { occasion: read.occasion, year: read.year ?? start.year, month: read.year === null ? start.month : read.month };
}

function monthNumber(word: string): number {
  return MONTHS.findIndex((month) => word.toLowerCase().startsWith(month.toLowerCase())) + 1;
}

/** "a dutch oven" → "Dutch oven". */
function cleanTitle(raw: string): string {
  const title = raw
    .replace(/^[\s,:-]+|[\s,:-]+$/g, "")
    .replace(/^(?:an?|the|some)\s+/i, "")
    .slice(0, GIFT_TITLE_MAX)
    .trim();
  return title ? title[0].toUpperCase() + title.slice(1) : "";
}

/** The people in "glinda & fiyero" or "my aunt rose". */
export function whoNames(raw: string): string[] {
  const who = raw.replace(/^[\s,]+|[\s,]+$/g, "").replace(/^(?:my|our)\s+/i, "");
  if (!who) return [];
  const several = parseHouseholdName(who);
  const names = (several.length > 0 ? several : [who])
    .map((name) => cleanPersonName(name.replace(/^(?:my|our)\s+/i, "")))
    .filter(Boolean)
    // Typed on a phone without capitals.
    .map((name) => (name === name.toLowerCase() ? name.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()) : name));
  const seen = new Set<string>();
  return names.filter((name) => !seen.has(nameKey(name)) && seen.add(nameKey(name))).slice(0, MAX_GIFT_PEOPLE);
}

// ── Choosing people ──────────────────────────────────────────

/** Someone picked for a gift, as the form holds them and sends them to the server. */
export interface PickedPerson {
  /** Their row's id, when they're in the history. */
  id?: string;
  /** Their profile, when the viewer follows them. */
  publicId?: string;
  name: string;
  photoUrl?: string | null;
}

/** Everyone a typed name can mean: the history's people, then people the viewer follows who aren't in it. */
export function knownPeople({ people, followed }: Pick<GiftHistory, "people" | "followed">): (PickedPerson & { alsoNames: string[] })[] {
  const inHistory = new Set(people.flatMap((person) => person.publicId ?? []));
  return [
    ...people.map(asPicked),
    ...followed.filter((person) => !inHistory.has(person.publicId)).map((person) => ({ ...person, alsoNames: [] })),
  ];
}

/** A person in the history as the form picks them. */
export function asPicked(person: HistoryPerson): PickedPerson & { alsoNames: string[] } {
  return {
    ...(person.id ? { id: person.id } : {}),
    ...(person.publicId ? { publicId: person.publicId } : {}),
    name: person.name,
    photoUrl: person.photoUrl,
    alsoNames: person.alsoNames,
  };
}

/**
 * Who a typed name is: someone with that name, or the only person with that
 * first name. With two Glindas it's neither, so nobody gets the wrong gift.
 */
export function matchName(name: string, known: (PickedPerson & { alsoNames: string[] })[]): PickedPerson {
  const key = nameKey(name);
  const exact = known.find((person) => nameKey(person.name) === key) ?? known.find((person) => person.alsoNames.includes(key));
  // "Rose" finds "Aunt Rose" too.
  const calls = (full: string) => [firstName(full), TITLES.test(firstName(full)) ? full.trim().split(/\s+/).slice(1).join(" ") : ""];
  const sameFirst = key.includes(" ") ? [] : known.filter((person) => calls(person.name).some((call) => nameKey(call) === key));
  const match = exact ?? (sameFirst.length === 1 ? sameFirst[0] : null);
  if (!match) return { name };
  const { alsoNames: _alsoNames, ...picked } = match;
  return picked;
}

/** Whether two picks are the same person. */
export function samePick(a: PickedPerson, b: PickedPerson): boolean {
  if (a.id && b.id) return a.id === b.id;
  if (a.publicId && b.publicId) return a.publicId === b.publicId;
  return nameKey(a.name) === nameKey(b.name);
}

/** The picked people with more added, each once, up to `max`. */
export function addPeople(picked: PickedPerson[], more: PickedPerson[], max: number = MAX_GIFT_PEOPLE): PickedPerson[] {
  const next = [...picked];
  for (const person of more) if (!next.some((other) => samePick(other, person))) next.push(person);
  return next.slice(0, max);
}

/** Who "Mom & Dad", typed in the people field, means. */
export function typedPeople(text: string, known: (PickedPerson & { alsoNames: string[] })[]): PickedPerson[] {
  return whoNames(text).map((name) => matchName(name, known));
}

/**
 * What the people field offers for what's typed so far: up to `max` people who
 * aren't picked yet, and the name to add when it's nobody's.
 */
export function suggestPeople(
  text: string,
  picked: PickedPerson[],
  known: (PickedPerson & { alsoNames: string[] })[],
  max: number,
): { people: PickedPerson[]; add: string | null } {
  const key = nameKey(text);
  const people = known
    .filter((person) => !picked.some((other) => samePick(other, person)))
    .filter((person) => !key || nameKey(person.name).includes(key) || person.alsoNames.some((name) => name.includes(key)))
    .slice(0, max)
    .map(({ alsoNames: _alsoNames, ...person }) => person);
  const isKnown = known.some((person) => nameKey(person.name) === key);
  return { people, add: key && !isKnown ? whoNames(text).join(" & ") || text.trim() : null };
}

/** Everyone "Same person as…" can put someone together with. */
export function otherPeople(history: Pick<GiftHistory, "people" | "followed">, person: PickedPerson): (PickedPerson & { alsoNames: string[] })[] {
  return knownPeople(history).filter((other) => (person.id ? other.id !== person.id : nameKey(other.name) !== nameKey(person.name)));
}

/** Whether both hold the same people, in any order. */
export function samePeople(a: PickedPerson[], b: PickedPerson[]): boolean {
  return a.length === b.length && a.every((person) => b.some((other) => samePick(person, other)));
}

/** People the form offers in one tap: a couple counts as one. */
export interface PeopleChoice {
  key: string;
  name: string;
  people: PickedPerson[];
}

/** Who a new gift is likely from or for: the entries with the newest gifts, then others the viewer follows. */
export function recentPeople(history: Pick<GiftHistory, "people" | "gifts" | "followed">, max: number): PeopleChoice[] {
  const choices: PeopleChoice[] = [
    ...historyEntries(history)
      // The partner alone is rarely who a gift is from. They can still be typed.
      .filter((entry) => entry.gifts.length > 0 && !(entry.people.length === 1 && entry.people[0].isPartner))
      .map((entry) => ({ key: entry.key, name: entry.name, people: entry.people.map(asPicked) })),
    ...knownPeople(history)
      .filter((person) => !person.id)
      .map(({ alsoNames: _alsoNames, ...person }) => ({ key: `f-${person.publicId ?? person.name}`, name: person.name, people: [person] })),
  ];
  return choices
    .filter((choice, i) => choices.findIndex((other) => other.people.some((a) => choice.people.some((b) => samePick(a, b)))) === i)
    .slice(0, max);
}

/** The date after picking another occasion on the form. A year they picked themselves stays. */
export function withOccasion(when: GiftWhen, occasion: string | null, today: string): GiftWhen {
  const own = hasOwnMonth(occasion);
  return {
    occasion,
    // Another occasion is closest at another time.
    year: own && when.year === Number(today.slice(0, 4)) ? startingDate(occasion, today).year : when.year,
    month: own ? null : when.month,
  };
}

/** The years to pick from, newest first, with the gift's own when it's older. */
export function giftYears(today: string, year: number): number[] {
  const thisYear = Number(today.slice(0, 4));
  const years = Array.from({ length: 60 }, (_, i) => thisYear - i);
  return years.includes(year) ? years : [...years, year].sort((a, b) => b - a);
}

/** One person on the "Edit people" form. */
export interface PersonFields {
  /** Their row, when they have one. */
  id?: string;
  /** The name they had, for someone known only from a gift on Regibee. */
  was?: string;
  name: string;
  /** The profile picked for them, or "" for none. */
  publicId: string;
}

/** What "Edit people" sends. A name added there can be someone who already has a page. */
export function peopleEdits(rows: PersonFields[], known: PickedPerson[]) {
  return rows
    .filter((row) => row.name.trim())
    .map((row) => {
      const isNew = !row.id && row.was === undefined;
      const same = isNew ? known.find((person) => nameKey(person.name) === nameKey(row.name)) : undefined;
      return {
        id: row.id ?? same?.id,
        ...(row.was ? { was: row.was } : {}),
        name: row.name,
        publicId: row.publicId || same?.publicId || null,
      };
    });
}

// ── Saving ───────────────────────────────────────────────────

/** What the form sends. */
export interface GiftInput {
  way: GiftWay;
  title: string;
  note?: string | null;
  occasion?: string | null;
  year: number;
  month?: number | null;
  ours?: GiftOurs;
  people: PickedPerson[];
}

export interface CleanGift {
  way: GiftWay;
  title: string;
  note: string | null;
  occasion: string | null;
  year: number;
  month: number | null;
  ours: GiftOurs;
}

function oneLine(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

/** Checks a gift from the browser. The words of an error go on the form. */
export function parseGift(input: unknown, today: string): { fields: CleanGift; error?: undefined } | { error: string } {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const title = oneLine(raw.title);
  if (!title) return { error: "Say what the gift was." };
  if (title.length > GIFT_TITLE_MAX) return { error: `Keep the gift's name under ${GIFT_TITLE_MAX} characters.` };
  const note = typeof raw.note === "string" ? raw.note.trim() : "";
  if (note.length > GIFT_NOTE_MAX) return { error: `Keep the note under ${GIFT_NOTE_MAX} characters.` };
  const year = Number(raw.year);
  // Next year too: in a time zone ahead of the server, it can already be January.
  if (!Number.isInteger(year) || year < 1900 || year > Number(today.slice(0, 4)) + 1) return { error: "Pick a year." };
  const month = raw.month == null || raw.month === "" ? null : Number(raw.month);
  if (month !== null && (!Number.isInteger(month) || month < 1 || month > 12)) return { error: "Pick a month." };
  const occasion = oneLine(raw.occasion).slice(0, OCCASION_MAX) || null;
  return {
    fields: {
      way: raw.way === "out" ? "out" : "in",
      title,
      note: note || null,
      occasion,
      year,
      month: hasOwnMonth(occasion) ? null : month,
      ours: raw.ours === "both" || raw.ours === "partner" ? raw.ours : "me",
    },
  };
}

/** The people a gift names, checked. */
export function parsePeople(input: unknown): PickedPerson[] {
  if (!Array.isArray(input)) return [];
  const people = input.slice(0, MAX_GIFT_PEOPLE).flatMap((raw): PickedPerson[] => {
    if (!raw || typeof raw !== "object") return [];
    const { id, publicId, name } = raw as Record<string, unknown>;
    const clean = cleanPersonName(name);
    if (!clean) return [];
    return [
      {
        name: clean,
        ...(typeof id === "string" && id ? { id } : {}),
        ...(typeof publicId === "string" && publicId ? { publicId } : {}),
      },
    ];
  });
  return people.filter((person, index) => people.findIndex((other) => samePick(other, person)) === index);
}
