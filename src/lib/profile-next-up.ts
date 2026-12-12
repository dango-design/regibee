// The next thing to give someone a gift for, at the top of their profile:
// their birthday, or the date of one of the lists the viewer can see. Pass
// only what the viewer may see (visibleGiftProfile, seesOnProfile).
//
// Only relative imports, so its test runs on plain Node.

import { birthdayCountdown, daysBetween, formatBirthday, nextAnnualDate, type MonthDay } from "./gift-profile.ts";
import { countdownLabel } from "./occasions.ts";

/** How far ahead the line looks. Past this, a countdown doesn't help anyone. */
export const NEXT_UP_DAYS = 90;

export type NextUp =
  | { kind: "birthday"; date: string; text: string }
  | { kind: "list"; date: string; text: string; slug: string };

export function nextUp(
  {
    birthday,
    lists,
  }: {
    birthday?: MonthDay | null;
    lists: { slug: string; title: string; event_date: string | null; registry_type: string | null }[];
  },
  today: string,
): NextUp | null {
  const options: NextUp[] = [];
  if (birthday) {
    const date = nextAnnualDate(birthday, today);
    const countdown = birthdayCountdown(date, today);
    options.push({
      kind: "birthday",
      date,
      // "Birthday in 12 days · March 3", "Birthday today".
      text:
        `Birthday ${countdown.charAt(0).toLowerCase()}${countdown.slice(1)}` +
        (date === today ? "" : ` · ${formatBirthday(birthday)}`),
    });
  }
  for (const list of lists) {
    if (!list.event_date || list.event_date < today) continue;
    const countdown = countdownLabel(list.event_date, today, list.registry_type === "baby" ? "baby" : "personal");
    options.push({ kind: "list", date: list.event_date, text: `${list.title} · ${countdown}`, slug: list.slug });
  }
  // Soonest first. On the same day, a list comes before the birthday, since
  // it has something to open.
  options.sort((a, b) => a.date.localeCompare(b.date) || (a.kind === "list" ? -1 : 1));
  const next = options[0];
  return next && daysBetween(today, next.date) <= NEXT_UP_DAYS ? next : null;
}
