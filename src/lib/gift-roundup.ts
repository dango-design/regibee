// The round-up: "Who gave you what this Christmas?" After Christmas, and after
// the viewer's own party, one page lists the people who likely gave them
// something, with a field for each. Gifts from Regibee are already filled in.
// Then it offers to say thanks.
//
// The gifts it saves are ordinary gifts in the gift history
// (src/lib/gift-history.ts). It only keeps the "Nothing" answers, the thanks
// said in person, and whether it's done or hidden
// (gift_history_roundups, src/lib/gift-roundup-server.ts).
//
// It imports only shared files, so the phone app can share it.

import {
  asPicked,
  byNewestGift,
  entryName,
  followedKey,
  giftInSentence,
  historyEntries,
  isWinterWishlistGift,
  hasOwnMonth,
  matchName,
  nameKey,
  shortName,
  samePick,
  type GiftHistory,
  type GiftInput,
  type GiftWay,
  type HistoryEntry,
  type HistoryGift,
  type HistoryPerson,
  type PickedPerson,
} from "./gift-history.ts";
import { namesList } from "./households.ts";

/** How many days after an event Home asks about it. */
export const EVENT_ROUNDUP_DAYS = 21;
/** The most people the viewer follows that a round-up adds to the ones with a past gift. */
const MAX_FOLLOWED = 12;

/** The occasion a round-up is about. */
export interface Roundup {
  /** "christmas-2026", or "event-" and the event's id. Names its page and its saved answers. */
  key: string;
  /** "Christmas 2026", or the event's title. */
  title: string;
  /** What gifts saved here are for. */
  occasion: string;
  year: number;
  month: number | null;
  /** People give both ways at Christmas. At the viewer's own party, they only get. */
  ways: GiftWay[];
  eventId: string | null;
}

/** An event the viewer's gifts were for, as the round-up needs it. */
export interface RoundupEvent {
  id: string;
  title: string;
  /** Its kind in words, "Baby shower", or null for one that says nothing, like "Other". */
  occasion: string | null;
  /** YYYY-MM-DD. */
  date: string;
}

/** A guest who came, for the people an event's round-up starts with. */
export interface RoundupGuest {
  name: string;
  /** Their row in the history or their profile, when one of them is known to be this guest. */
  id?: string;
  publicId?: string;
  photoUrl?: string | null;
  /** Guests in one family get one field. */
  household: string;
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function christmasRoundup(year: number): Roundup {
  return {
    key: `christmas-${year}`,
    title: `Christmas ${year}`,
    occasion: "Christmas",
    year,
    month: null,
    ways: ["in", "out"],
    eventId: null,
  };
}

export function eventRoundup(event: RoundupEvent): Roundup {
  const occasion = (event.occasion ?? event.title).slice(0, 60).trim();
  return {
    key: `event-${event.id}`,
    title: event.title,
    occasion,
    year: Number(event.date.slice(0, 4)),
    month: hasOwnMonth(occasion) ? null : Number(event.date.slice(5, 7)),
    ways: ["in"],
    eventId: event.id,
  };
}

/** What a round-up's address names. Null for anything else. */
export function readRoundupKey(key: string): { christmas: number } | { eventId: string } | null {
  const christmas = key.match(/^christmas-(20\d\d)$/);
  if (christmas) return { christmas: Number(christmas[1]) };
  const event = key.match(/^event-([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i);
  return event ? { eventId: event[1].toLowerCase() } : null;
}

/**
 * The Christmas whose round-up is open, or null. The Gifts view offers it from
 * December 15 to January 31. Home asks later and for less time
 * (homeAsksAboutChristmas).
 */
export function openChristmas(today: string): number | null {
  const year = Number(today.slice(0, 4));
  const day = today.slice(5);
  if (day >= "12-15") return year;
  return day <= "01-31" ? year - 1 : null;
}

/**
 * Whether Home asks about Christmas: December 26 to January 20. The server's
 * day is UTC, and its 26th starts on Christmas afternoon in the US.
 */
export function homeAsksAboutChristmas(today: string): boolean {
  const day = today.slice(5);
  return day >= "12-26" || day <= "01-20";
}

/** Whether an event's round-up is open: from the day after it, for three weeks. */
export function eventRoundupIsOpen(date: string, today: string): boolean {
  return date < today && today <= addDays(date, EVENT_ROUNDUP_DAYS);
}

/** Whether a gift belongs in a round-up. */
export function isInRoundup(gift: HistoryGift, roundup: Roundup): boolean {
  if (!roundup.ways.includes(gift.way)) return false;
  if (roundup.eventId) {
    if (gift.eventId) return gift.eventId === roundup.eventId;
    return (
      gift.source === "noted" && gift.occasion === roundup.occasion && gift.year === roundup.year && gift.month === roundup.month
    );
  }
  if (gift.year !== roundup.year) return false;
  return gift.occasion === roundup.occasion || isWinterWishlistGift(gift);
}

/** One person or couple in a round-up, on one side of it. */
export interface RoundupRow {
  /** The entry's key, or one made for someone who isn't in the history yet. */
  key: string;
  name: string;
  /** Who a gift typed here is saved for. */
  people: PickedPerson[];
  gifts: HistoryGift[];
  /** What was last given this way at Christmas a year before: "board game". */
  lastTime: string | null;
  /** The viewer said there was nothing. */
  nothing: boolean;
}

/** The key a "Nothing" answer is saved by. */
export function nothingKey(way: GiftWay, rowKey: string): string {
  return `${way}:${rowKey}`;
}

/**
 * The rows for one side. First the people with a gift here or at the last
 * Christmas, then everyone else the viewer had a gift with in the year before,
 * then a few people they follow, or the guests who came to the event. The
 * order doesn't follow what's filled in, so a row stays put while its field is
 * being typed in.
 */
export function roundupRows({
  history,
  roundup,
  way,
  guests = [],
  nothing = [],
}: {
  history: GiftHistory;
  roundup: Roundup;
  way: GiftWay;
  guests?: RoundupGuest[];
  nothing?: string[];
}): RoundupRow[] {
  const said = new Set(nothing);
  const entries = historyEntries(history).filter((entry) => !(entry.people.length === 1 && entry.people[0].isPartner && way === "in" && entry.gifts.length === 0));
  const here = (entry: HistoryEntry) => entry.gifts.filter((gift) => gift.way === way && isInRoundup(gift, roundup));
  const yearBefore = (gift: HistoryGift) => gift.occasion === "Christmas" && gift.year === roundup.year - 1;

  const row = (entry: HistoryEntry): RoundupRow => {
    const last = roundup.eventId ? [] : entry.gifts.filter((gift) => gift.way === way && yearBefore(gift));
    return {
      key: entry.key,
      name: entry.name,
      people: entry.people.map((person) => pick(person)),
      gifts: here(entry),
      lastTime: last.length > 0 ? namesList(last.slice(0, 3).map((gift) => giftInSentence(gift.title))) : null,
      nothing: said.has(nothingKey(way, entry.key)),
    };
  };

  if (roundup.eventId) return eventRows({ history, entries, here, row, guests, said, way });

  const seen = new Set<string>();
  const take = (some: HistoryEntry[]) =>
    some.filter((entry) => !seen.has(entry.key) && seen.add(entry.key)).sort((a, b) => a.name.localeCompare(b.name));
  // Both ways count: someone the viewer gave something to likely gave one back.
  const regulars = take(entries.filter((entry) => entry.gifts.some(yearBefore)));
  const now = take(entries.filter((entry) => entry.gifts.some((gift) => isInRoundup(gift, roundup))));
  const lately = take(entries.filter((entry) => entry.gifts.some((gift) => gift.year >= roundup.year - 1)));
  const known = new Set(history.people.flatMap((person) => person.publicId ?? []));
  const followed = history.followed
    .filter((person) => !known.has(person.publicId))
    .slice(0, MAX_FOLLOWED)
    .map(
      (person): RoundupRow => ({
        key: followedKey(person.publicId),
        name: person.name,
        people: [person],
        gifts: [],
        lastTime: null,
        nothing: said.has(nothingKey(way, followedKey(person.publicId))),
      }),
    );
  return [...[...regulars, ...now, ...lately].map(row), ...followed];
}

function eventRows({
  history,
  entries,
  here,
  row,
  guests,
  said,
  way,
}: {
  history: GiftHistory;
  entries: HistoryEntry[];
  here: (entry: HistoryEntry) => HistoryGift[];
  row: (entry: HistoryEntry) => RoundupRow;
  guests: RoundupGuest[];
  said: Set<string>;
  way: GiftWay;
}): RoundupRow[] {
  const known = history.people.map(asPicked);
  const entryOf = (guest: RoundupGuest): HistoryEntry | undefined => {
    const match = guest.id || guest.publicId ? guest : matchFullName(guest.name, known);
    if (!match) return undefined;
    return entries.find((entry) =>
      entry.people.some((person) => (match.id ? person.id === match.id : Boolean(match.publicId) && person.publicId === match.publicId)),
    );
  };

  const rows: RoundupRow[] = [];
  const seen = new Set<string>();
  const families = new Map<string, RoundupGuest[]>();
  for (const guest of guests) families.set(guest.household, [...(families.get(guest.household) ?? []), guest]);
  for (const family of families.values()) {
    const entry = family.map(entryOf).find(Boolean);
    if (entry) {
      if (!seen.has(entry.key)) rows.push(row(entry));
      seen.add(entry.key);
      continue;
    }
    const key = `n-${nameKey(family.map((guest) => guest.name).join(" & "))}`.slice(0, 120);
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({
      key,
      name: family.length === 2 ? namesList(family.map((guest) => guest.name.split(/\s+/)[0])) : namesList(family.map((guest) => guest.name)),
      people: family.map(({ household: _household, ...person }) => person),
      gifts: [],
      lastTime: null,
      nothing: said.has(nothingKey(way, key)),
    });
  }
  // People who sent something but didn't come, or were added here.
  const senders = entries.filter((entry) => !seen.has(entry.key) && here(entry).length > 0);
  return [...rows, ...senders.map(row)].sort((a, b) => a.name.localeCompare(b.name));
}

/** A guest is someone in the history only by their whole name: two guests can share a first name. */
function matchFullName(name: string, known: ReturnType<typeof asPicked>[]): PickedPerson | null {
  const match = matchName(name, known.filter((person) => nameKey(person.name) === nameKey(name) || person.alsoNames.includes(nameKey(name))));
  return match.id || match.publicId ? match : null;
}

function pick(person: HistoryPerson): PickedPerson {
  const { alsoNames: _alsoNames, ...picked } = asPicked(person);
  return picked;
}

/** How many rows have an answer: a gift, or "Nothing". */
export function answeredRows(rows: RoundupRow[]): number {
  return rows.filter((row) => row.gifts.length > 0 || row.nothing).length;
}

/** The gifts in a round-up the viewer got and hasn't said thanks for, newest first. */
export function giftsToThank(gifts: HistoryGift[], roundup: Roundup, thanked: string[] = []): HistoryGift[] {
  const done = new Set(thanked);
  return gifts
    .filter((gift) => gift.way === "in" && isInRoundup(gift, roundup) && !gift.thanked && !done.has(gift.id))
    .sort(byNewestGift);
}

/**
 * Whether Home may ask about Christmas. Not everyone keeps it, so it asks only
 * someone who has a gift marked for this Christmas or the last one.
 */
export function keepsChristmas(gifts: HistoryGift[], year: number): boolean {
  return gifts.some((gift) => gift.occasion === "Christmas" && (gift.year === year || gift.year === year - 1));
}

/**
 * What a row is known by, so the page can keep it in its place. Its key
 * changes once a gift gives someone their own row in the history.
 */
export function rowTokens(row: Pick<RoundupRow, "key" | "people">): string[] {
  return [
    `k:${row.key}`,
    ...row.people.flatMap((person) => [
      ...(person.id ? [`i:${person.id}`] : []),
      ...(person.publicId ? [`p:${person.publicId}`] : []),
      `n:${nameKey(person.name)}`,
    ]),
  ];
}

/**
 * The rows in the places they had, by index into `places`, with new ones at
 * the end. `places` holds the tokens each place has had so far.
 */
export function placeRows(rows: RoundupRow[], places: string[][]): { places: string[][]; rows: { place: number; row: RoundupRow }[] } {
  const next = places.map((tokens) => [...tokens]);
  const taken = new Set<number>();
  const placed = rows.map((row) => {
    const tokens = rowTokens(row);
    // By key first: two people can share a name.
    let place = next.findIndex((had, i) => !taken.has(i) && had.includes(tokens[0]));
    if (place < 0) place = next.findIndex((had, i) => !taken.has(i) && tokens.some((token) => had.includes(token)));
    if (place < 0) place = next.push([]) - 1;
    taken.add(place);
    next[place] = [...new Set([...next[place], ...tokens])];
    return { place, row };
  });
  return { places: next, rows: placed.sort((a, b) => a.place - b.place) };
}

/** A row for people added with "Someone else". Once they have a gift, the server's row for them takes over. */
export function addedRow(people: PickedPerson[]): RoundupRow {
  return {
    key: `n-${nameKey(people.map((person) => person.name).join(" & "))}`.slice(0, 120),
    name: entryName(people),
    people,
    gifts: [],
    lastTime: null,
    nothing: false,
  };
}

/** The round-up's rows, then the added ones that aren't among them yet. */
export function withAddedRows(rows: RoundupRow[], added: RoundupRow[]): RoundupRow[] {
  const people = (row: RoundupRow) => rowTokens(row).filter((token) => !token.startsWith("k:"));
  const have = new Set(rows.flatMap(people));
  return [...rows, ...added.filter((row) => !rowTokens(row).some((token) => have.has(token)))];
}

/** "We got", or "I got" for someone with no partner. */
export function roundupWayLabels(withPartner: boolean): Record<GiftWay, string> {
  return withPartner ? { in: "We got", out: "We gave" } : { in: "I got", out: "I gave" };
}

/** What a row's empty field asks: "What did Oz give you?", or "What did you give them?" for a couple. */
export function rowQuestion(way: GiftWay, row: Pick<RoundupRow, "name" | "people">): string {
  const who = row.people.length === 1 ? shortName(row.people[0].name) : null;
  return way === "in" ? `What did ${who ?? "they"} give you?` : `What did you give ${who ?? "them"}?`;
}

/** The gift a row's field saves, for the round-up's occasion. With a partner it's from or for both. */
export function roundupGift({
  title,
  way,
  row,
  roundup,
  partner,
}: {
  title: string;
  way: GiftWay;
  row: Pick<RoundupRow, "people">;
  roundup: Pick<Roundup, "occasion" | "year" | "month">;
  partner: PickedPerson | null;
}): GiftInput {
  return {
    way,
    title,
    note: "",
    occasion: roundup.occasion,
    year: roundup.year,
    month: roundup.month,
    ours: partner && !row.people.some((person) => samePick(person, partner)) ? "both" : "me",
    people: row.people.map(({ id, publicId, name }) => ({ id, publicId, name })),
  };
}

/** The question on Home and at the top of the round-up. */
export function roundupQuestion(roundup: Pick<Roundup, "eventId" | "title">, withPartner: boolean): string {
  const who = withPartner ? "you both" : "you";
  return roundup.eventId ? `Who gave ${who} what for ${roundup.title}?` : `Who gave ${who} what this Christmas?`;
}

/** The line under it: "8 people are ready to fill in. Already there: wool blanket & coffee set." */
export function roundupLine(rows: RoundupRow[]): string {
  const left = rows.length - answeredRows(rows);
  const people = left === 1 ? "1 person is ready to fill in." : `${left} people are ready to fill in.`;
  const there = rows.flatMap((row) => row.gifts);
  if (there.length === 0) return people;
  if (there.length > 3) return `${people} ${there.length} gifts are already there.`;
  return `${people} Already there: ${namesList(there.map((gift) => giftInSentence(gift.title)))}.`;
}

/** The text message "Text" starts, for someone Regibee can't email. */
export function thanksText(gift: Pick<HistoryGift, "title">): string {
  return `Thank you so much for the ${giftInSentence(gift.title)}!`;
}
