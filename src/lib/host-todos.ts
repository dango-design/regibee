// What an event's Overview tab lists under "Needs you", most urgent first, and
// its latest replies. Each to-do opens the tab where the host does it: the
// Guests tab sends invitations, texts and reminders with the same rules as
// its own buttons (src/components/event-guest-manager.tsx), and the Planning
// tab has the to-dos the hosts gave each other (src/lib/event-planning.ts).
//
// Only relative imports of files the phone app shares too.

import type { EventTab } from "./event-tabs";
import { canAddGuests, canChangeGuest, canEditEvent, canManageGuests, type EventHostRole } from "./event-host-roles.ts";
import { canEmail } from "./guest-emails.ts";
import { daysAfter, hostKey, planOnDay, sortByDue, type EventPlan, type PersonKey, type Todo } from "./event-planning.ts";
import { dateIn, guestsToNudge, remindableGuests, type NudgeEvent } from "./event-updates.ts";
import { emailChangeRequests, emailChangeTodo } from "./guest-email-change.ts";
import { dueLabel } from "./plan-quick-add.ts";
import { isDoneAlready, type ReadyFacts } from "./ready-plan.ts";
import { readyPlanSetup } from "./ready-plans.ts";

export interface HostTodo {
  id: "add_guests" | "requests" | "email_changes" | "send" | "remind" | "planning" | "gifts" | "draw_again";
  text: string;
  /** The tab where the host does it. */
  tab: EventTab;
  /** The part of the Planning tab it opens. */
  planPart?: "todos";
}

interface TodoGuest {
  name: string;
  email: string | null;
  email_hidden?: boolean;
  phone?: string | null;
  rsvp_status: string;
  invited_at: string | null;
  reminded_at: string | null;
  /** A new email the guest asked for, waiting for a host (src/lib/guest-email-change.ts). */
  requested_email?: string | null;
  email_requested_at?: string | null;
  /** The viewer can change this guest (src/lib/event-host-roles.ts). Missing from older servers. */
  can_change?: boolean;
}

function guests(count: number): string {
  return count === 1 ? "1 guest" : `${count} guests`;
}

// ── To-dos on the Planning tab ──

/** What the viewer's own to-dos are worked out from (hostPlanning). */
export interface HostPlanning {
  plan: EventPlan;
  me: PersonKey;
  /** Nobody else hosts, so a to-do with no name on it is the viewer's. */
  onlyHost: boolean;
  /** What the event has already, for a ready-made plan's to-dos. Null for an event without one. */
  facts: ReadyFacts | null;
}

/**
 * That, from what the host's page has (EventPageData). Null when there's no
 * plan to show: a host hid the tab, the event is cancelled, or an older
 * server sent none.
 */
export function hostPlanning(data: {
  event: Parameters<typeof readyPlanSetup>[0] & { cancelled_at?: string | null };
  plan?: { plan: EventPlan } | null;
  guests: { invited_at: string | null }[];
  registries: Parameters<typeof readyPlanSetup>[2];
  hosts: { userId: string; name: string; isOwner: boolean }[];
  viewerId: string;
}): HostPlanning | null {
  if (!data.plan || data.event.cancelled_at) return null;
  return {
    plan: data.plan.plan,
    me: hostKey(data.viewerId),
    onlyHost: data.hosts.every((host) => host.userId === data.viewerId),
    facts: readyPlanSetup(data.event, data.guests, data.registries, data.hosts)?.facts ?? null,
  };
}

/** How far ahead a to-do counts as due soon. */
export const DUE_SOON_DAYS = 3;

/**
 * Everyone's open to-dos due by a date, past due ones included, the earliest
 * first. One the event has already done, such as sending the invitations,
 * isn't open. The weekly email uses it too (src/lib/plan-week.ts).
 */
export function openTodosDueBy({ plan, facts }: Pick<HostPlanning, "plan" | "facts">, eventDate: string | null, by: string): (Todo & { due: string })[] {
  return sortByDue(
    planOnDay(plan, eventDate, null).todos.filter(
      (todo): todo is Todo & { due: string } =>
        todo.status !== "done" && todo.due !== null && todo.due <= by && !(facts && isDoneAlready(todo.key, facts)),
    ),
  );
}

/**
 * The viewer's own open to-dos that are past due or due soon, the earliest
 * first. Once the party is over, only the ones for after it are left to do.
 */
export function planTodosDue({ plan, me, onlyHost, facts }: HostPlanning, eventDate: string | null, today: string): (Todo & { due: string })[] {
  const over = eventDate !== null && eventDate < today;
  return openTodosDueBy({ plan, facts }, eventDate, daysAfter(today, DUE_SOON_DAYS)).filter(
    (todo) =>
      (todo.who.includes(me) || (onlyHost && todo.who.length === 0 && !todo.askGuests)) && !(over && todo.due <= eventDate),
  );
}

/** One line for all of them, or null for none. */
function planningTodo(planning: HostPlanning | null | undefined, event: NudgeEvent, now = Date.now()): HostTodo | null {
  if (!planning) return null;
  const today = dateIn(event.time_zone, new Date(now));
  const due = planTodosDue(planning, event.event_date, today);
  if (due.length === 0) return null;
  const line = (text: string): HostTodo => ({ id: "planning", text, tab: "planning", planPart: "todos" });
  if (due.length === 1) {
    const [{ label, due: date }] = due;
    const day = dueLabel(date, today);
    return line(`${date < today ? "Past due" : `Due ${date <= daysAfter(today, 1) ? day.toLowerCase() : day}`}: ${label}`);
  }
  const late = due.filter((todo) => todo.due < today).length;
  const when = late === due.length ? "past due" : late === 0 ? "due soon" : "past due or due soon";
  return line(`${due.length} of your to-dos are ${when}`);
}

export function hostTodos(input: {
  /** For when guests who haven't replied are due a nudge (guestsToNudge). */
  event: NudgeEvent;
  guests: TodoGuest[];
  /** Requests to join: rows with rsvp_status 'requested' count, declined ones don't. */
  requests: { name: string; rsvp_status: string }[];
  /** The occasion usually has gifts and the host hasn't added a list, a note or a gift exchange. */
  needsGifts: boolean;
  /** Someone joined or left the gift exchange after its draw (ExchangeStatus.stale). */
  drawStale: boolean;
  /** For the viewer's own to-dos on the Planning tab. Null or missing with no plan to show. */
  planning?: HostPlanning | null;
  now?: number;
}): HostTodo[] {
  const todos: HostTodo[] = [];
  const waiting = input.requests.filter((r) => r.rsvp_status === "requested");
  if (waiting.length > 0) {
    todos.push({
      id: "requests",
      text: waiting.length === 1 ? `${waiting[0].name} asked to join` : `${waiting.length} people asked to join`,
      tab: "guests",
    });
  }

  const emailChanges = emailChangeTodo(emailChangeRequests(input.guests));
  if (emailChanges) todos.push({ id: "email_changes", text: emailChanges, tab: "guests" });

  if (input.guests.length === 0) {
    todos.push({ id: "add_guests", text: "Add your guests", tab: "guests" });
  }

  // Everyone not sent the invitation yet, by email or by text. Guests who
  // replied from the event link don't need it.
  const notSent = input.guests.filter(
    (g) => !g.invited_at && g.rsvp_status === "pending" && (canEmail(g) || Boolean(g.phone)),
  );
  if (notSent.length > 0) {
    todos.push({
      id: "send",
      text:
        notSent.length === 1
          ? `${notSent[0].name} hasn't been sent the invitation`
          : `${guests(notSent.length)} haven't been sent the invitation`,
      tab: "guests",
    });
  }

  const toNudge = guestsToNudge(remindableGuests(input.guests, input.now, canEmail), input.event, input.now);
  if (toNudge.length > 0) {
    todos.push({
      id: "remind",
      text:
        toNudge.length === 1
          ? `${toNudge[0].name} hasn't replied`
          : `${guests(toNudge.length)} haven't replied`,
      tab: "guests",
    });
  }

  const planning = planningTodo(input.planning, input.event, input.now);
  if (planning) todos.push(planning);

  if (input.drawStale) {
    todos.push({ id: "draw_again", text: "Someone joined or left the gift exchange. Draw names again.", tab: "exchange" });
  }

  if (input.needsGifts) {
    todos.push({ id: "gifts", text: "Link a gift list or add a note about gifts", tab: "gifts" });
  }

  return todos;
}

/**
 * The to-dos this host can do something about, by their role
 * (src/lib/event-host-roles.ts): a co-host who can only add guests hears
 * about the ones they added, and one who can't edit the event isn't asked to
 * add gifts or draw names. Every host sees the Planning tab, so anyone can
 * have a to-do of their own there.
 */
export function hostTodosFor(role: EventHostRole, input: Parameters<typeof hostTodos>[0]): HostTodo[] {
  if (!canAddGuests(role)) {
    const planning = planningTodo(input.planning, input.event, input.now);
    return planning ? [planning] : [];
  }
  const editor = canEditEvent(role);
  return hostTodos({
    ...input,
    guests: input.guests.filter((g) => canChangeGuest(role, g)),
    requests: canManageGuests(role) ? input.requests : [],
    needsGifts: editor && input.needsGifts,
    drawStale: editor && input.drawStale,
  });
}

/** The guests who replied most recently, newest first. */
export function latestReplies<G extends { responded_at: string | null; rsvp_status: string }>(
  list: G[],
  count = 5,
): G[] {
  return list
    .filter((g) => g.responded_at && ["yes", "maybe", "no", "waitlist"].includes(g.rsvp_status))
    .sort((a, b) => Date.parse(b.responded_at as string) - Date.parse(a.responded_at as string))
    .slice(0, count);
}
