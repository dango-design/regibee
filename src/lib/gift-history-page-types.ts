// What the gift history's pages show: the Gifts view of the Friends tab, one
// person's or couple's page, and a round-up. The website's pages and the phone
// app load the same thing (src/lib/gift-history-page.ts). Only types, and only
// relative imports, so the app can share it through its @shared/* path.

import type { GiftHistory, GiftWhen, HistoryEntry } from "./gift-history";
import type { Roundup, RoundupGuest } from "./gift-roundup";

/** The next birthday, with what the viewer gave last time. */
export interface BirthdayLine {
  name: string;
  /** "In 9 days" */
  when: string;
  /** "Last year's gift: puzzle", or null when there was none. */
  lastGift: string | null;
  photoUrl: string | null;
  /** The person's page in the gift history, or their profile when they aren't in it. */
  href: string;
}

/** A round-up the Gifts view offers. */
export interface OpenRoundup {
  key: string;
  question: string;
  line: string;
  /** It's filled in, and some gifts have no thanks yet. It opens on those. */
  thanks: boolean;
}

export interface GiftsPageData {
  history: GiftHistory;
  birthday: BirthdayLine | null;
  roundups: OpenRoundup[];
  /** What a new gift is for until its line says something else: Christmas, around Christmas. */
  startWhen?: GiftWhen;
  /** YYYY-MM-DD. */
  today: string;
}

export interface EntryPageData {
  history: GiftHistory;
  entry: HistoryEntry;
  /** How many gift ideas the viewer saved for the people on the page. */
  ideas: number;
  today: string;
}

/** Everything a round-up's page shows. */
export interface RoundupPageData {
  roundup: Roundup;
  history: GiftHistory;
  guests: RoundupGuest[];
  /** The rows the viewer said "Nothing" for (nothingKey). */
  nothing: string[];
  /** Gifts on Regibee the viewer thanked someone for in person, by id. */
  thanked: string[];
  today: string;
}
