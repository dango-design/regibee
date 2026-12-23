// What an event's weekly planning email says: everyone's open to-dos that are
// past due or due by Sunday, and whose each one is. It goes to the hosts on
// Mondays until the party, and only when there's something on it. The sending
// is in src/lib/plan-email-server.ts and the email is planWeekHtml in
// src/lib/event-email-templates.ts.
//
// Never add money to it: no cost, estimate or quote.
//
// Only shared files here, so tests can use it without a server.

import { daysAfter, daysBetween, formatPlanDate, hostKey, shortName, type PlanSignupRow, type Todo } from "./event-planning.ts";
import { dateIn } from "./event-updates.ts";
import { openTodosDueBy, type HostPlanning } from "./host-todos.ts";
import { dueLabel } from "./plan-quick-add.ts";

/** The Account page's switch for this email, on the website and in the app. */
export const PLAN_EMAILS_LABEL = "Email me what's due each week";
export const PLAN_EMAILS_HINT = "On Mondays before a party you're hosting, when something on its plan is due.";

/** The most to-dos one email lists. The rest are a line with their number. */
export const PLAN_WEEK_LIMIT = 15;

/**
 * Today's date where the event is, when it's a Monday before the party, or
 * null. The daily job runs at 15:00 UTC, so an event in Japan gets it as its
 * Monday starts.
 */
export function planMonday(event: { event_date: string | null; time_zone: string | null }, now: Date): string | null {
  const today = dateIn(event.time_zone, now);
  if (new Date(`${today}T00:00:00Z`).getUTCDay() !== 1) return null;
  return event.event_date && event.event_date > today ? today : null;
}

export interface PlanWeekGroup {
  /** "You", "You and Maria", "Maria", "Nobody yet". Null when everything is the reader's, so it needs no heading. */
  who: string | null;
  /** `when` is "Today", "Thursday" or "Past due, Mar 3". */
  todos: { id: string; label: string; when: string; late: boolean }[];
}

export interface PlanWeek {
  /** Every to-do that's due, the ones left off the list included. */
  count: number;
  groups: PlanWeekGroup[];
  /** How many are due and not listed. */
  more: number;
  daysToGo: number;
}

const NOBODY = "Nobody yet";
const NOBODY_SIGNED_UP = "Nobody has signed up yet";

/** "You", "You and Maria", "You, Maria and Sam". */
function listed(names: string[]): string {
  return names.length < 2 ? (names[0] ?? NOBODY) : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** One host's email for the week that starts on `monday`, or null when nothing is due. */
export function planWeek({
  plan,
  facts,
  people,
  hosts,
  me,
  signupRows,
  eventDate,
  monday,
}: Pick<HostPlanning, "plan" | "facts"> & {
  /** A name for each host and guest on the plan (EventPlanPage.people). */
  people: Record<string, string>;
  /** The account ids of the event's hosts. */
  hosts: string[];
  /** The account id of the host who gets it. */
  me: string;
  signupRows: Pick<PlanSignupRow, "id" | "names">[];
  eventDate: string;
  monday: string;
}): PlanWeek | null {
  const due = openTodosDueBy({ plan, facts }, eventDate, daysAfter(monday, 6));
  if (due.length === 0) return null;

  const mine = hostKey(me);
  // With one host, a to-do nobody has is theirs, as in "Needs you" (planTodosDue).
  const alone = hosts.every((id) => id === me);
  const whose = (todo: Todo): string => {
    if (todo.askGuests) {
      const names = signupRows.find((row) => row.id === todo.signupItemId)?.names ?? [];
      return names.length > 0 ? listed(names) : NOBODY_SIGNED_UP;
    }
    if (todo.who.length === 0) return alone ? "You" : NOBODY;
    const others = todo.who.filter((key) => key !== mine).map((key) => shortName(key, people[key] ?? key));
    return listed(todo.who.includes(mine) ? ["You", ...others] : others);
  };

  // The reader's own first, then other people's, then what nobody has.
  const rank = (who: string) => (who === "You" ? 0 : who.startsWith("You ") || who.startsWith("You,") ? 1 : who === NOBODY ? 3 : who === NOBODY_SIGNED_UP ? 4 : 2);
  const rows = due.map((todo) => ({ todo, who: whose(todo) }));
  const shown = rows.sort((a, b) => rank(a.who) - rank(b.who)).slice(0, PLAN_WEEK_LIMIT);

  const groups: PlanWeekGroup[] = [];
  for (const { todo, who } of shown) {
    const late = todo.due < monday;
    const row = { id: todo.id, label: todo.label, when: late ? `Past due, ${formatPlanDate(todo.due)}` : dueLabel(todo.due, monday), late };
    const group = groups.find((g) => g.who === who);
    if (group) group.todos.push(row);
    else groups.push({ who, todos: [row] });
  }
  if (alone && groups.length === 1 && groups[0].who === "You") groups[0].who = null;

  return { count: due.length, groups, more: due.length - shown.length, daysToGo: daysBetween(monday, eventDate) };
}

const todos = (count: number) => (count === 1 ? "1 to-do" : `${count} to-dos`);

export function planWeekSubject(title: string, week: Pick<PlanWeek, "count">): string {
  return `This week for ${title}: ${todos(week.count)}`;
}

/** "26 days to go", or "It's tomorrow". */
export function planCountdown(daysToGo: number): string {
  return daysToGo === 1 ? "It's tomorrow" : `${daysToGo} days to go`;
}
