// What someone types into an add line on the Planning tab, read for the parts
// it names: "Order the cake friday @dorothy" is a to-do with a date and a
// person, "12 plates" a supply with a count, "3:30 Cake" a time. The add line
// shows what it read before anything is added, and can be told to leave the
// words as typed.
//
// Also the dates and the first few things the tab offers to add with one tap.
// Only shared files here, so tests can use it.

import { addMinutes, daysAfter, formatPlanDate, type PersonKey } from "./event-planning.ts";

/** The lines of a pasted list, without bullets, boxes or numbers. */
export function listLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•–]\s+(?:\[[ xX]?\]\s*)?|\[[ xX]?\]\s*|\d{1,3}[.)]\s+)/, "").trim())
    .filter(Boolean);
}

// ── To-dos ───────────────────────────────────────────────────

export interface TypedTodo {
  label: string;
  /** YYYY-MM-DD. */
  due: string | null;
  who: PersonKey[];
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** The next day of the week named, today included. */
const nextWeekday = (today: string, day: number) => daysAfter(today, (day - weekday(today) + 7) % 7);

/** A month and a day as the next such date, or null when there's no such day. */
function nextMonthDay(today: string, month: number, day: number): string | null {
  for (const year of [Number(today.slice(0, 4)), Number(today.slice(0, 4)) + 1]) {
    const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const real = new Date(`${date}T00:00:00Z`);
    if (Number.isNaN(real.getTime()) || real.getUTCMonth() + 1 !== month) continue;
    if (date >= today) return date;
  }
  return null;
}

/** The date some words name, such as "friday", "may 2", "5/2" or "the day before", or null. */
export function readDate(words: string, today: string, eventDate: string | null): string | null {
  const text = words.toLowerCase().trim().replace(/\s+/g, " ").replace(/\.$/, "");
  if (text === "today" || text === "tonight") return today;
  if (text === "tomorrow") return daysAfter(today, 1);
  if (text === "this weekend") return weekday(today) === 0 ? today : nextWeekday(today, 6);
  if (text === "next week") return daysAfter(today, weekday(today) === 1 ? 7 : (8 - weekday(today)) % 7);
  if (text === "the day before") return eventDate && daysAfter(eventDate, -1);
  if (text === "a week before" || text === "the week before") return eventDate && daysAfter(eventDate, -7);
  const day = WEEKDAYS.findIndex((name) => text === name || (text.length >= 3 && text === name.slice(0, text.length) && text.length <= 5));
  if (day >= 0) return nextWeekday(today, day);
  const named = text.match(/^([a-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?$/);
  if (named) {
    const month = MONTHS.findIndex((name) => name === named[1] || name.slice(0, 3) === named[1] || (name === "september" && named[1] === "sept"));
    return month < 0 ? null : nextMonthDay(today, month + 1, Number(named[2]));
  }
  const numbers = text.match(/^(\d{1,2})\/(\d{1,2})$/);
  return numbers ? nextMonthDay(today, Number(numbers[1]), Number(numbers[2])) : null;
}

/**
 * A to-do from one typed line. A date counts only at the end, so "Buy Friday
 * decorations" keeps its name. "@dorothy" gives it to whoever's first name,
 * or whole name without spaces, starts that way.
 */
export function readTodo(
  text: string,
  { today, eventDate, people }: { today: string; eventDate: string | null; people: { key: PersonKey; name: string }[] },
): TypedTodo {
  const who: PersonKey[] = [];
  const withoutPeople = text.replace(/(^|\s)@([\p{L}\p{N}'’-]+)/gu, (all, before: string, typed: string) => {
    const wanted = typed.toLowerCase();
    const person = people.find(({ name }) => name.toLowerCase().startsWith(wanted) || name.toLowerCase().replace(/\s+/g, "").startsWith(wanted));
    if (!person) return all;
    if (!who.includes(person.key)) who.push(person.key);
    return before;
  });
  const label = withoutPeople.replace(/\s+/g, " ").trim();
  const words = label.split(" ");
  // The longest ending that names a date, such as "the day before" over "before".
  for (let take = Math.min(3, words.length - 1); take >= 1; take -= 1) {
    const due = readDate(words.slice(-take).join(" "), today, eventDate);
    if (!due) continue;
    const rest = words.slice(0, -take).join(" ").replace(/[\s,–-]+(?:by|on|due)?$/i, "").replace(/\s+(?:by|on|due)$/i, "");
    // "Enjoy the sun" names no day.
    if (rest && !/(?:^|\s)(?:the|a|an|my|our|their)$/i.test(rest)) return { label: rest, due, who };
  }
  return { label, due: null, who };
}

/** The dates a to-do is offered with one tap, the party's own last. Each date once, and none after the party. */
export function dueChoices(today: string, eventDate: string | null): { label: string; date: string }[] {
  const before = eventDate && eventDate > today ? eventDate : null;
  const choices = [
    { label: "Today", date: today },
    { label: "Tomorrow", date: daysAfter(today, 1) },
    { label: "This weekend", date: readDate("this weekend", today, null)! },
    { label: "Next week", date: readDate("next week", today, null)! },
    ...(before
      ? [
          { label: "A week before", date: daysAfter(before, -7) },
          { label: "The day before", date: daysAfter(before, -1) },
        ]
      : []),
  ];
  return choices.filter(
    (choice, i) => choice.date >= today && (!before || choice.date <= before) && choices.findIndex((other) => other.date === choice.date) === i,
  );
}

/** "Today", "Tomorrow", "Friday" within the week, else "May 2". */
export function dueLabel(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === daysAfter(today, 1)) return "Tomorrow";
  if (date === daysAfter(today, -1)) return "Yesterday";
  if (date > today && date < daysAfter(today, 7)) return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  return formatPlanDate(date);
}

// ── Supplies ─────────────────────────────────────────────────

export interface TypedSupply {
  label: string;
  quantity: number | null;
  /** In dollars. */
  cost: number | null;
}

/** A supply from one typed line: "12 plates", "plates x 12", "Cake $85". */
export function readSupply(text: string): TypedSupply {
  let label = text.replace(/\s+/g, " ").trim();
  let quantity: number | null = null;
  let cost: number | null = null;
  const price = label.match(/(?:^|\s)\$(\d{1,6}(?:\.\d{1,2})?)(?=\s|$)/);
  if (price) {
    const rest = label.replace(price[0], " ").replace(/\s+/g, " ").trim();
    if (rest && Number(price[1]) > 0) {
      cost = Number(price[1]);
      label = rest;
    }
  }
  const counted = label.match(/^(\d{1,4})\s*[x×]?\s+(\S.*)$/i) ?? label.match(/^(\S.*?)\s*[x×]\s*(\d{1,4})$/i)?.map((part, i, all) => (i === 1 ? all[2] : i === 2 ? all[1] : part));
  if (counted && Number(counted[1]) > 0) {
    quantity = Number(counted[1]);
    label = counted[2].trim();
  }
  return { label: label.charAt(0).toUpperCase() + label.slice(1), quantity, cost };
}

// ── The schedule ─────────────────────────────────────────────

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** A clock time as HH:MM. With no AM or PM, whichever is nearer the party's start. */
export function readClock(words: string, startTime: string | null): string | null {
  const at = words.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*([ap])?\.?m?\.?$/i);
  if (!at) return null;
  const hour = Number(at[1]);
  const minute = Number(at[2] ?? 0);
  if (hour > 23 || minute > 59 || (at[3] && (hour < 1 || hour > 12))) return null;
  const write = (h: number) => `${String(h).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  if (at[3]) return write((hour % 12) + (at[3].toLowerCase() === "p" ? 12 : 0));
  if (hour > 12 || hour === 0) return write(hour);
  const start = minutesOf(startTime ?? "14:00");
  return [write(hour % 12), write((hour % 12) + 12)].sort((a, b) => Math.abs(minutesOf(a) - start) - Math.abs(minutesOf(b) - start))[0];
}

/**
 * A line of the schedule from what's typed: "3:30 Cake", "3pm cake" or "Cake
 * at 3". A bare number first isn't a time, so "3 games" keeps its name.
 */
export function readTime(text: string, startTime: string | null): { label: string; time: string | null } {
  const label = text.replace(/\s+/g, " ").trim();
  const first = label.match(/^(\d{1,2}(?::\d{2})(?:\s*[ap]\.?m?\.?)?|\d{1,2}\s*[ap]\.?m\.?)(?:\s*[-–,:]\s*|\s+)(\S.*)$/i);
  const last = label.match(/^(\S.*?)\s+(?:at|@)\s*(\d{1,2}(?::\d{2})?(?:\s*[ap]\.?m?\.?)?)$/i);
  const [words, rest] = first ? [first[1], first[2]] : last ? [last[2], last[1]] : [null, label];
  const time = words && readClock(words, startTime);
  const name = time ? rest : label;
  return { label: name.charAt(0).toUpperCase() + name.slice(1), time: time || null };
}

/** An activity from one typed line: "Trivia 20 min". Only "min" or "hours" at the end counts, so "2 truths and a lie" keeps its name. */
export function readActivity(text: string): { label: string; minutes: number | null } {
  const label = text.replace(/\s+/g, " ").trim();
  const last = label.match(/^(\S.*?)[\s,–-]+(\d{1,3})\s*(m|min|mins|minutes|h|hr|hrs|hour|hours)\.?$/i);
  const minutes = last ? Number(last[2]) * (/^h/i.test(last[3]) ? 60 : 1) : 0;
  const found = last !== null && minutes > 0 && minutes <= 24 * 60;
  const name = found ? last[1] : label;
  return { label: name.charAt(0).toUpperCase() + name.slice(1), minutes: found ? minutes : null };
}

/** The time a new line gets when none is typed: half an hour after the last one, or the party's start. */
export function nextTime(times: string[], startTime: string | null): string {
  const last = [...times].sort().at(-1);
  return last ? addMinutes(last, 30) : (startTime ?? "14:00");
}

// ── Things to add with one tap ───────────────────────────────

/** For an event with no to-dos yet. The date is counted back from the party's. */
export const TODO_SUGGESTIONS: { label: string; daysBefore: number }[] = [
  { label: "Decide where to have it", daysBefore: 42 },
  { label: "Send the invitations", daysBefore: 28 },
  { label: "Plan the food", daysBefore: 14 },
  { label: "Order the cake", daysBefore: 10 },
  { label: "Buy decorations", daysBefore: 7 },
  { label: "Make a playlist", daysBefore: 3 },
];

export const SUPPLY_SUGGESTIONS: { group: string; label: string; perGuest: boolean }[] = [
  { group: "Food and drinks", label: "Cake", perGuest: false },
  { group: "Food and drinks", label: "Drinks and ice", perGuest: false },
  { group: "Food and drinks", label: "Plates and cups", perGuest: true },
  { group: "Decorations", label: "Balloons", perGuest: false },
  { group: "Place", label: "Chairs", perGuest: true },
  { group: "Music", label: "Speaker", perGuest: false },
];

/** Minutes after the party starts. */
export const TIME_SUGGESTIONS: { label: string; fromStart: number }[] = [
  { label: "Set up", fromStart: -120 },
  { label: "Guests arrive", fromStart: 0 },
  { label: "Food", fromStart: 30 },
  { label: "Cake", fromStart: 90 },
  { label: "Clean up", fromStart: 180 },
];

/** 0 minutes runs all party. */
export const ACTIVITY_SUGGESTIONS: { label: string; minutes: number }[] = [
  { label: "Trivia", minutes: 20 },
  { label: "Bingo", minutes: 20 },
  { label: "Scavenger hunt", minutes: 30 },
  { label: "Photo corner", minutes: 0 },
  { label: "Lawn games", minutes: 0 },
  { label: "Music and dancing", minutes: 45 },
];

/** The ones a list doesn't have yet, by name. */
export function notYet<T extends { label: string }>(suggestions: T[], have: { label: string }[]): T[] {
  const names = new Set(have.map((row) => row.label.trim().toLowerCase()));
  return suggestions.filter((suggestion) => !names.has(suggestion.label.toLowerCase()));
}
