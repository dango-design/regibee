// The gift check-in. A list that hides what's been reserved from its owner
// (src/lib/gifts.ts) shows them its gifts the day after each event it's on
// (src/lib/reveal.ts). A list with no event coming would hide them forever,
// so every 6 months the owner is asked whether to see what's been reserved
// so far. Saying yes reveals the gifts reserved before that moment, then the
// list's page asks what they got, bought themselves or don't want anymore.
//
// The question never comes while an event the list is on hasn't revealed its
// gifts yet, and never from a month before the owner's birthday to a month
// after it: they may have a party then, and a question right after a
// birthday would point at gifts that may not have come.
//
// No imports, so the phone app can share this file.

/** How long after the last reveal, or the last "Not now", the owner is asked again. */
export const CHECK_IN_MONTHS = 6;

/** How long before and after the owner's birthday nobody asks. */
export const BIRTHDAY_QUIET_MONTHS = 1;

/** The settings key for when the owner last answered the check-in. */
export const CHECK_IN_SETTING = "gift_check_in_at";

/** A birthday with no year, as gift profiles keep it. */
export interface BirthdayMonthDay {
  month: number;
  day: number;
}

export interface CheckInState {
  /** The list hides what's been reserved from this owner. */
  hides: boolean;
  /** When the list started hiding, or was made. ISO time. */
  hiddenSince: string;
  /** The latest reveal that has passed: the day after an event, or a check-in. ISO time. */
  lastRevealAt: string | null;
  /** When the owner last answered the check-in, either way. ISO time. */
  answeredAt: string | null;
  /** An event the list is on hasn't revealed its gifts yet. */
  revealComing: boolean;
  /** The owner's birthday, when their gift profile has one. */
  birthday: BirthdayMonthDay | null;
}

/** The date a number of months later (or earlier), in UTC, kept to the month's last day. */
export function addMonths(date: Date, months: number): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(
    Date.UTC(
      year,
      month,
      Math.min(date.getUTCDate(), lastDay),
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds(),
      date.getUTCMilliseconds(),
    ),
  );
}

/** A birthday in a given year. February 29 is February 28 in other years. */
function birthdayIn(year: number, birthday: BirthdayMonthDay): Date {
  const lastDay = new Date(Date.UTC(year, birthday.month, 0)).getUTCDate();
  return new Date(Date.UTC(year, birthday.month - 1, Math.min(birthday.day, lastDay)));
}

/**
 * True from a month before the birthday to the end of the day a month after
 * it. Birthdays have no time zone, so this goes by UTC days, which is close
 * enough for a quiet period two months long.
 */
export function nearBirthday(birthday: BirthdayMonthDay | null | undefined, now: Date): boolean {
  if (!birthday || birthday.month < 1 || birthday.month > 12 || birthday.day < 1 || birthday.day > 31) return false;
  const year = now.getUTCFullYear();
  for (const y of [year - 1, year, year + 1]) {
    const day = birthdayIn(y, birthday);
    const start = addMonths(day, -BIRTHDAY_QUIET_MONTHS);
    const end = new Date(addMonths(day, BIRTHDAY_QUIET_MONTHS).getTime() + 24 * 60 * 60 * 1000);
    if (now.getTime() >= start.getTime() && now.getTime() < end.getTime()) return true;
  }
  return false;
}

/** The latest of some ISO times, ignoring missing and unreadable ones. */
function latest(times: (string | null | undefined)[]): number {
  let max = Number.NEGATIVE_INFINITY;
  for (const time of times) {
    const ms = time ? Date.parse(time) : NaN;
    if (Number.isFinite(ms) && ms > max) max = ms;
  }
  return max;
}

/** Whether to ask the owner now whether to see what's been reserved. */
export function checkInDue(state: CheckInState, now: Date = new Date()): boolean {
  if (!state.hides || state.revealComing) return false;
  const since = latest([state.hiddenSince, state.lastRevealAt, state.answeredAt]);
  if (!Number.isFinite(since)) return false;
  if (now.getTime() < addMonths(new Date(since), CHECK_IN_MONTHS).getTime()) return false;
  return !nearBirthday(state.birthday, now);
}

/** The words for the check-in, on the website and in the app. */
export const CHECK_IN_TEXT = {
  title: "See what's been reserved?",
  body: "Gifts reserved before today will show, so you can tidy up your list. You can't hide them again.",
  show: "Show gifts",
  later: "Not now",
} as const;

/** Home's line for a list whose check-in is due. */
export function checkInHomeText(listTitle: string): string {
  return `See what's been reserved on ${listTitle}`;
}

/** The words for tidying up, once the gifts show. */
export const TIDY_UP_TEXT = {
  title: "Tidy up your list",
  body: "Got any of these, or don't want them anymore?",
  empty: "Everything on your list is taken care of.",
  gifted: "Gifted",
  bought: "Bought",
  remove: "Remove",
  done: "Done",
} as const;

/** "2 gifts were reserved." Nothing when there were none. */
export function tidyUpRevealedText(count: number): string | null {
  if (count <= 0) return null;
  return count === 1 ? "1 gift was reserved." : `${count} gifts were reserved.`;
}

/** An item still open to give: not bought by its owner and not all given. */
export function isOpenToTidy(item: {
  is_parent_purchased?: boolean | null;
  quantity_needed: number;
  quantity_fulfilled: number;
}): boolean {
  return !item.is_parent_purchased && item.quantity_fulfilled < item.quantity_needed;
}
