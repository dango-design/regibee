// What the pages of the gift history show: the Gifts view of the Friends tab
// and one person's or couple's page. Each reads only the signed-in account's
// own history, and answers null for a guest or someone signed out.

import type { BirthdayLine } from "@/components/gift-history/gifts-page";
import { listUpcomingBirthdays } from "@/lib/birthdays-server";
import {
  entryFor,
  entryOfProfile,
  entryPath,
  historyEntries,
  lastBirthdayGift,
  type GiftHistory,
  type GiftWhen,
  type HistoryEntry,
} from "@/lib/gift-history";
import { historyViewer, loadGiftHistory } from "@/lib/gift-history-server";
import { countIdeasFor } from "@/lib/gift-idea-people-server";
import { keepsChristmas, openChristmas } from "@/lib/gift-roundup";
import { openRoundups, type OpenRoundup } from "@/lib/gift-roundup-server";
import { daysUntil } from "@/lib/home-feed";
import { getViewer } from "@/lib/viewer";

export interface GiftsPageData {
  history: GiftHistory;
  birthday: BirthdayLine | null;
  roundups: OpenRoundup[];
  /** What a new gift is for until its line says something else: Christmas, around Christmas. */
  startWhen?: GiftWhen;
  today: string;
}

export async function loadGiftsPage(): Promise<GiftsPageData | null> {
  const user = await getViewer();
  if (!user) return null;
  const viewer = historyViewer(user);
  const today = new Date().toISOString().slice(0, 10);
  const [history, birthdays] = await Promise.all([
    loadGiftHistory(viewer.id, viewer.email),
    listUpcomingBirthdays(viewer.id, today).catch((error) => {
      console.error("[gift-history] Failed to read birthdays:", error);
      return [];
    }),
  ]);
  const roundups = await openRoundups(viewer, history, today);

  // A child's birthday has no profile of its own, so it isn't matched to anyone here.
  const next = birthdays.find((birthday) => birthday.publicId);
  const entry = next ? entryOfProfile(historyEntries(history), next.publicId!) : null;
  const christmas = openChristmas(today);
  return {
    history,
    roundups,
    birthday: next
      ? {
          name: next.name,
          when: daysUntil(next.date, today),
          lastGift: lastBirthdayGift(entry, next.date),
          photoUrl: next.photoUrl ?? null,
          href: entry ? entryPath(entry.key) : next.href,
        }
      : null,
    ...(christmas && keepsChristmas(history.gifts, christmas)
      ? { startWhen: { occasion: "Christmas", year: christmas, month: null } }
      : {}),
    today,
  };
}

export interface EntryPageData {
  history: GiftHistory;
  entry: HistoryEntry;
  ideas: number;
  today: string;
}

/** One entry's page, by its key or an older one. Null for a guest, and when there's no such person. */
export async function loadEntryPage(key: string): Promise<EntryPageData | null> {
  const user = await getViewer();
  if (!user) return null;
  const viewer = historyViewer(user);
  const history = await loadGiftHistory(viewer.id, viewer.email);
  const entry = entryFor(history, key);
  if (!entry) return null;
  const ideas = await countIdeasFor(viewer.id, {
    names: [entry.name, ...entry.people.flatMap((person) => [person.name, ...person.alsoNames])],
    publicIds: entry.people.flatMap((person) => person.publicId ?? []),
  });
  return { history, entry, ideas, today: new Date().toISOString().slice(0, 10) };
}
