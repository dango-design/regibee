// What an event's Overview tab lists under "Needs you", most urgent first, and
// its latest replies. Each to-do opens the tab where the host does it: the
// Guests tab sends invitations, texts and reminders with the same rules as
// its own buttons (src/components/event-guest-manager.tsx).
//
// Only relative imports of files with no imports, so the phone app can share it.

import type { EventTab } from "./event-tabs";
import { canAddGuests, canChangeGuest, canEditEvent, canManageGuests, type EventHostRole } from "./event-host-roles.ts";
import { canEmail } from "./guest-emails.ts";
import { guestsToNudge, remindableGuests, type NudgeEvent } from "./event-updates.ts";
import { emailChangeRequests, emailChangeTodo } from "./guest-email-change.ts";

export interface HostTodo {
  id: "add_guests" | "requests" | "email_changes" | "send" | "remind" | "gifts" | "draw_again";
  text: string;
  /** The tab where the host does it. */
  tab: EventTab;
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
 * add gifts or draw names.
 */
export function hostTodosFor(role: EventHostRole, input: Parameters<typeof hostTodos>[0]): HostTodo[] {
  if (!canAddGuests(role)) return [];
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
